#!/usr/bin/env bash
set -euo pipefail

# One-Command Safe Monad Release Pipeline
# Alur otomatis:
#   1. Pre-flight security gates (Forge + Medusa + Slither + Gitleaks + OSV + Vite build)
#   2. Deploy EIP-1559 ke Monad memakai Foundry Encrypted Keystore (--account) atau --interactive
#   3. Auto-extract 3 alamat baru dari Foundry broadcast JSON -> sync minimal ABI -> update web/src/abi/config.ts
#   4. Post-deploy read-only verification langsung ke RPC Monad (bytecode + 2-way wiring)
#   5. Rebuild frontend bundle terhadap alamat kontrak baru (+ opsional --deploy-web ke Vercel)
#
# Penggunaan:
#   cast wallet import monad-deployer --interactive          # cukup 1x untuk buat keystore terenkripsi
#   FOUNDRY_ACCOUNT=monad-deployer ./scripts/release-monad.sh testnet
#   FOUNDRY_ACCOUNT=monad-deployer ./scripts/release-monad.sh testnet --deploy-web

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
NETWORK="testnet"
DEPLOY_WEB=false
SKIP_CHECKS=false
VERIFY_CONTRACTS=false

for arg in "$@"; do
  case "$arg" in
    testnet|mainnet) NETWORK="$arg" ;;
    --deploy-web) DEPLOY_WEB=true ;;
    --skip-checks) SKIP_CHECKS=true ;;
    --verify) VERIFY_CONTRACTS=true ;;
    -h|--help)
      echo "Usage: [FOUNDRY_ACCOUNT=<name>] ./scripts/release-monad.sh [testnet|mainnet] [--verify] [--deploy-web] [--skip-checks]"
      exit 0
      ;;
    *)
      echo "Unknown argument: $arg"
      exit 1
      ;;
  esac
done

if [ "$NETWORK" = "mainnet" ]; then
  RPC_URL="${MONAD_MAINNET_RPC_URL:-https://rpc.monad.xyz}"
  CHAIN_ID="143"
else
  RPC_URL="${MONAD_TESTNET_RPC_URL:-https://testnet-rpc.monad.xyz}"
  CHAIN_ID="10143"
fi

echo "============================================================"
echo "🚀 Monadian Safe Release Pipeline -> Monad ${NETWORK^^} (Chain ${CHAIN_ID})"
echo "============================================================"

if [ "$SKIP_CHECKS" = false ]; then
  echo "[1/5] Running pre-flight security & build checks..."
  "$ROOT_DIR/scripts/security-check.sh"
else
  echo "[1/5] Pre-flight checks skipped (--skip-checks)"
fi

echo "[2/5] Deploying hardened contracts to ${RPC_URL} (EIP-1559)..."
(
  cd "$ROOT_DIR/contracts"
  if [ -n "${FOUNDRY_ACCOUNT:-}" ]; then
    forge script script/DeployMonadian.s.sol:DeployMonadian \
      --rpc-url "$RPC_URL" \
      --broadcast \
      --slow \
      --account "$FOUNDRY_ACCOUNT"
  else
    echo "  (Tip: buat keystore permanen dengan 'cast wallet import monad-deployer --interactive')"
    forge script script/DeployMonadian.s.sol:DeployMonadian \
      --rpc-url "$RPC_URL" \
      --broadcast \
      --slow \
      --interactive
  fi
)

BROADCAST_REL="contracts/broadcast/DeployMonadian.s.sol/${CHAIN_ID}/run-latest.json"
BROADCAST_ABS="$ROOT_DIR/$BROADCAST_REL"
if [ ! -f "$BROADCAST_ABS" ]; then
  echo "[ERROR] Broadcast receipt tidak ditemukan di $BROADCAST_ABS"
  exit 1
fi

echo "[3/5] Auto-syncing minimal ABIs & updating web/src/abi/config.ts..."
node "$ROOT_DIR/scripts/sync-contracts.mjs" --broadcast "$BROADCAST_REL"

echo "[4/5] Running post-deploy on-chain wiring verification on ${RPC_URL}..."
read -r COMBAT VAULT GAME < <(
  node -e '
    const fs = require("fs");
    const j = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const m = {};
    for (const tx of j.transactions) {
      if (tx.transactionType === "CREATE") m[tx.contractName] = tx.contractAddress;
    }
    console.log(m.MonadianCombat, m.MonadianVault, m.MonadianGame);
  ' "$BROADCAST_ABS"
)

for pair in "Combat:$COMBAT" "Vault:$VAULT" "Game:$GAME"; do
  name="${pair%%:*}"; addr="${pair#*:}"
  code="$(cast code "$addr" --rpc-url "$RPC_URL")"
  if [ "$code" = "0x" ] || [ "${#code}" -lt 10 ]; then
    echo "  [FAIL] $name ($addr) tidak memiliki bytecode on-chain!"
    exit 1
  fi
  echo "  [OK] $name bytecode verified ($addr)"
done

verify_eq() {
  local label="$1" actual="$2" expected="$3"
  if [ "${actual,,}" != "${expected,,}" ]; then
    echo "  [FAIL] $label mismatch: actual=$actual expected=$expected"
    exit 1
  fi
  echo "  [OK] $label == $actual"
}

verify_eq "Combat.gameContract()" "$(cast call "$COMBAT" "gameContract()(address)" --rpc-url "$RPC_URL")" "$GAME"
verify_eq "Vault.gameContract()" "$(cast call "$VAULT" "gameContract()(address)" --rpc-url "$RPC_URL")" "$GAME"
verify_eq "Game.COMBAT_MODULE()" "$(cast call "$GAME" "COMBAT_MODULE()(address)" --rpc-url "$RPC_URL")" "$COMBAT"
verify_eq "Game.VAULT_MODULE()" "$(cast call "$GAME" "VAULT_MODULE()(address)" --rpc-url "$RPC_URL")" "$VAULT"

if [ "$VERIFY_CONTRACTS" = true ]; then
  echo "==> Verifying contract source code on Sourcify / MonadVision..."
  bash "$ROOT_DIR/scripts/verify-monad.sh" "$NETWORK"
fi

echo "[5/5] Rebuilding frontend production bundle against newly deployed contracts..."
npm --prefix "$ROOT_DIR/web" run build

if [ "$DEPLOY_WEB" = true ]; then
  echo "==> Deploying updated frontend to Vercel (--prod)..."
  (cd "$ROOT_DIR" && vercel --prod)
fi

echo "============================================================"
echo "✅ Release selesai! Kontrak & frontend sinkron 100%."
echo "   Combat: $COMBAT"
echo "   Vault:  $VAULT"
echo "   Game:   $GAME"
echo "============================================================"

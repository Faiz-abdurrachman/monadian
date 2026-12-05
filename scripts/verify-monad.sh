#!/usr/bin/env bash
set -euo pipefail

# Verify Monadian contracts on MonadVision via Sourcify (no API key required)
# Usage:
#   ./scripts/verify-monad.sh [testnet|mainnet]

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
NETWORK="${1:-testnet}"

if [ "$NETWORK" = "mainnet" ]; then
  CHAIN_ID="143"
  EXPLORER="https://monadvision.com"
else
  CHAIN_ID="10143"
  EXPLORER="https://testnet.monadvision.com"
fi

VERIFIER_URL="https://sourcify-api-monad.blockvision.org/"
BROADCAST_JSON="$ROOT_DIR/contracts/broadcast/DeployMonadian.s.sol/${CHAIN_ID}/run-latest.json"

if [ ! -f "$BROADCAST_JSON" ]; then
  echo "[ERROR] Broadcast file not found: $BROADCAST_JSON"
  exit 1
fi

read -r COMBAT VAULT GAME < <(
  node -e '
    const fs = require("fs");
    const j = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const m = {};
    for (const tx of j.transactions) {
      if (tx.transactionType === "CREATE") m[tx.contractName] = tx.contractAddress;
    }
    console.log(m.MonadianCombat, m.MonadianVault, m.MonadianGame);
  ' "$BROADCAST_JSON"
)

echo "============================================================"
echo "🔍 Verifying Monadian Contracts on Sourcify / MonadVision (${CHAIN_ID})"
echo "============================================================"

(
  cd "$ROOT_DIR/contracts"
  echo "[1/3] MonadianCombat ($COMBAT)"
  forge verify-contract "$COMBAT" src/MonadianCombat.sol:MonadianCombat \
    --chain "$CHAIN_ID" \
    --verifier sourcify \
    --verifier-url "$VERIFIER_URL"

  echo "[2/3] MonadianVault ($VAULT)"
  forge verify-contract "$VAULT" src/MonadianVault.sol:MonadianVault \
    --chain "$CHAIN_ID" \
    --verifier sourcify \
    --verifier-url "$VERIFIER_URL"

  echo "[3/3] MonadianGame ($GAME)"
  GAME_ARGS="$(cast abi-encode "constructor(address,address)" "$COMBAT" "$VAULT")"
  forge verify-contract "$GAME" src/MonadianGame.sol:MonadianGame \
    --chain "$CHAIN_ID" \
    --verifier sourcify \
    --verifier-url "$VERIFIER_URL" \
    --constructor-args "$GAME_ARGS"
)

echo "============================================================"
echo "✅ Verification submitted on MonadVision:"
echo "   Combat: ${EXPLORER}/address/${COMBAT}"
echo "   Vault:  ${EXPLORER}/address/${VAULT}"
echo "   Game:   ${EXPLORER}/address/${GAME}"
echo "============================================================"

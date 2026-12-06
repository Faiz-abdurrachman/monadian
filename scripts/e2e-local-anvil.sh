#!/usr/bin/env bash
set -euo pipefail

# End-to-End Local Anvil (Monad Prague EVM) Deployment & Full Match Lifecycle Verification
# Menggunakan akun unlocked bawaan Anvil lokal (127.0.0.1 ephemeral) — ZERO private key hardcoded!

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ANVIL_PORT="${ANVIL_PORT:-18545}"
RPC_URL="http://127.0.0.1:${ANVIL_PORT}"
ANVIL_LOG="$(mktemp)"
ANVIL_PID=""

cleanup() {
  if [ -n "$ANVIL_PID" ] && kill -0 "$ANVIL_PID" 2>/dev/null; then
    kill "$ANVIL_PID" 2>/dev/null || true
    wait "$ANVIL_PID" 2>/dev/null || true
  fi
  rm -f "$ANVIL_LOG"
  rm -rf "$ROOT_DIR/contracts/broadcast/DeployMonadian.s.sol/31337"
}
trap cleanup EXIT

echo "============================================================"
echo "⚡ Monadian E2E Local Anvil Verification (EVM: prague)"
echo "============================================================"

# Default Anvil local unlocked addresses (no private keys stored anywhere in repo)
DEPLOYER_ADDR="0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
P1_ADDR="0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
P2_ADDR="0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"
SESSION_ADDR="0x90F79bf6EB2c4f870365E785982E1f101E93b906"
SESSION_P2_ADDR="0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc"
ATTACKER_ADDR="0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65"

echo "[1/7] Starting ephemeral local Anvil on ${RPC_URL}..."
anvil --hardfork prague --port "$ANVIL_PORT" --silent >"$ANVIL_LOG" 2>&1 &
ANVIL_PID=$!

for _ in $(seq 1 30); do
  if cast block-number --rpc-url "$RPC_URL" >/dev/null 2>&1; then
    break
  fi
  sleep 0.2
done
cast block-number --rpc-url "$RPC_URL" >/dev/null

echo "[2/7] Deploying hardened Monadian contracts via DeployMonadian.s.sol..."
(
  cd "$ROOT_DIR/contracts"
  forge script script/DeployMonadian.s.sol:DeployMonadian \
    --rpc-url "$RPC_URL" \
    --broadcast \
    --unlocked \
    --sender "$DEPLOYER_ADDR" >/dev/null
)

BROADCAST_JSON="$ROOT_DIR/contracts/broadcast/DeployMonadian.s.sol/31337/run-latest.json"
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
echo "  Combat: $COMBAT"
echo "  Vault:  $VAULT"
echo "  Game:   $GAME"

echo "[3/7] Verifying 2-way on-chain contract wiring & DEPLOYER ownership..."
assert_eq() {
  local label="$1" actual="$2" expected="$3"
  if [ "${actual,,}" != "${expected,,}" ]; then
    echo "  [FAIL] $label: actual=$actual expected=$expected"
    exit 1
  fi
  echo "  [OK] $label = $actual"
}

assert_eq "Combat.gameContract()" "$(cast call "$COMBAT" "gameContract()(address)" --rpc-url "$RPC_URL")" "$GAME"
assert_eq "Vault.gameContract()" "$(cast call "$VAULT" "gameContract()(address)" --rpc-url "$RPC_URL")" "$GAME"
assert_eq "Game.COMBAT_MODULE()" "$(cast call "$GAME" "COMBAT_MODULE()(address)" --rpc-url "$RPC_URL")" "$COMBAT"
assert_eq "Game.VAULT_MODULE()" "$(cast call "$GAME" "VAULT_MODULE()(address)" --rpc-url "$RPC_URL")" "$VAULT"
assert_eq "Vault.DEPLOYER()" "$(cast call "$VAULT" "DEPLOYER()(address)" --rpc-url "$RPC_URL")" "$DEPLOYER_ADDR"

echo "[4/7] Creating Winner-Takes-All 1v1 round (0.1 MON) & joining BOTH players with Scoped Session Keys..."
cast send "$GAME" \
  "createRound((uint256,uint16,uint16,bool,bool,address))" \
  "(100000000000000000,2,120,true,true,0x0000000000000000000000000000000000000000)" \
  --from "$P1_ADDR" --unlocked --rpc-url "$RPC_URL" >/dev/null

NOW_TS="$(cast block latest --field timestamp --rpc-url "$RPC_URL")"
EXPIRY_TS="$((NOW_TS + 3600))"

cast send "$GAME" \
  "joinRoundWithSession(uint256,address,uint64)" 1 "$SESSION_ADDR" "$EXPIRY_TS" \
  --value 0.1ether --from "$P1_ADDR" --unlocked --rpc-url "$RPC_URL" >/dev/null

cast send "$GAME" \
  "joinRoundWithSession(uint256,address,uint64)" 1 "$SESSION_P2_ADDR" "$EXPIRY_TS" \
  --value 0.1ether --from "$P2_ADDR" --unlocked --rpc-url "$RPC_URL" >/dev/null

assert_eq "Round 1 status (ACTIVE=2)" "$(cast call "$GAME" "roundStatuses(uint256)(uint8)" 1 --rpc-url "$RPC_URL")" "2"

# [S-2] Verify same-block seed grinding guard blocks getHandPieces before seedBlock + 1, then mine 2 blocks
if cast call "$GAME" "getHandPieces(uint256,address)(uint8[3],bool[3])" 1 "$P1_ADDR" --rpc-url "$RPC_URL" >/dev/null 2>&1; then
  echo "  [FAIL] getHandPieces must revert before future seed block is sealed [S-2]!"
  exit 1
fi
echo "  [OK] Same-block seed grinding blocked (Seed not ready before future block) [S-2]"
cast rpc evm_mine --rpc-url "$RPC_URL" >/dev/null
cast rpc evm_mine --rpc-url "$RPC_URL" >/dev/null

echo "[5/7] Simulating FULL 1v1 Mutual Crossfire (P1 <-> P2 fireSabotage) & anti-griefing guard [C-SC-1]..."
node "$ROOT_DIR/scripts/e2e-pvp-combat-anvil.mjs" \
  "$RPC_URL" "$GAME" "$COMBAT" 1 "$P1_ADDR" "$P2_ADDR" "$SESSION_ADDR" "$SESSION_P2_ADDR"

if cast send "$COMBAT" "fireWeapon(uint256,address,address,uint8,uint8)" 1 "$P2_ADDR" "$P1_ADDR" 0 0 \
  --from "$ATTACKER_ADDR" --unlocked --rpc-url "$RPC_URL" >/dev/null 2>&1; then
  echo "  [FAIL] Direct fireWeapon by external attacker should have reverted!"
  exit 1
fi
echo "  [OK] External attacker fireWeapon blocked by onlyGame"

echo "[6/7] Advancing time & finalizing via claimTimeout..."
cast rpc evm_increaseTime 10 --rpc-url "$RPC_URL" >/dev/null
cast rpc evm_mine --rpc-url "$RPC_URL" >/dev/null

cast send "$GAME" "claimTimeout(uint256,address)" 1 "$P2_ADDR" \
  --from "$P1_ADDR" --unlocked --rpc-url "$RPC_URL" >/dev/null

assert_eq "Round 1 status (COMPLETED=3)" "$(cast call "$GAME" "roundStatuses(uint256)(uint8)" 1 --rpc-url "$RPC_URL")" "3"
assert_eq "Round 1 champion" "$(cast call "$GAME" "champions(uint256)(address)" 1 --rpc-url "$RPC_URL")" "$P1_ADDR"

echo "[7/7] Verifying Pull-Over-Push claimPrize & Session Key fund isolation [C-SC-3, C-FE-3]..."
if cast send "$VAULT" "claimPrize()" --from "$SESSION_ADDR" --unlocked --rpc-url "$RPC_URL" >/dev/null 2>&1; then
  echo "  [FAIL] Session key must NEVER be able to claim player prizes!"
  exit 1
fi
echo "  [OK] Session key blocked from claiming prize"

CLAIMABLE_P1="$(cast call "$VAULT" "claimable(address)(uint256)" "$P1_ADDR" --rpc-url "$RPC_URL" | awk '{print $1}')"
assert_eq "Vault.claimable(P1) (95% = 0.19 MON)" "$CLAIMABLE_P1" "190000000000000000"

cast send "$VAULT" "claimPrize()" --from "$P1_ADDR" --unlocked --rpc-url "$RPC_URL" >/dev/null

assert_eq "Vault.claimable(P1) after claim" "$(cast call "$VAULT" "claimable(address)(uint256)" "$P1_ADDR" --rpc-url "$RPC_URL" | awk '{print $1}')" "0"
assert_eq "Vault.totalBurned() (3% = 0.006 MON)" "$(cast call "$VAULT" "totalBurned()(uint256)" --rpc-url "$RPC_URL" | awk '{print $1}')" "6000000000000000"
assert_eq "Vault.communityTreasury() (2% = 0.004 MON)" "$(cast call "$VAULT" "communityTreasury()(uint256)" --rpc-url "$RPC_URL" | awk '{print $1}')" "4000000000000000"
assert_eq "Vault live balance == communityTreasury" "$(cast balance "$VAULT" --rpc-url "$RPC_URL")" "4000000000000000"
assert_eq "Game live balance == 0" "$(cast balance "$GAME" --rpc-url "$RPC_URL")" "0"

echo "============================================================"
echo "✅ E2E LOCAL ANVIL VERIFICATION 100% PASSED"
echo "============================================================"

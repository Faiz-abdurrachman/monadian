#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

RPC_URL="${MONAD_RPC_URL:-https://testnet-rpc.monad.xyz}"

echo "=========================================="
echo "⚡ Deploying Monadian to Monad (EIP-1559)"
echo "=========================================="

if [ -n "${FOUNDRY_ACCOUNT:-}" ]; then
  # Mode paling aman: Foundry encrypted keystore (buat via: cast wallet import <name> --interactive)
  forge script script/DeployMonadian.s.sol:DeployMonadian \
    --rpc-url "$RPC_URL" \
    --broadcast \
    --account "$FOUNDRY_ACCOUNT"
else
  # Mode interaktif aman (tidak pernah melewati private key lewat argumen CLI / shell history)
  forge script script/DeployMonadian.s.sol:DeployMonadian \
    --rpc-url "$RPC_URL" \
    --broadcast \
    --interactive
fi

#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
chmod +x "$ROOT_DIR/.githooks/pre-push" \
  "$ROOT_DIR/scripts/security-check.sh" \
  "$ROOT_DIR/scripts/e2e-local-anvil.sh" \
  "$ROOT_DIR/scripts/release-monad.sh" \
  "$ROOT_DIR/scripts/verify-monad.sh" \
  "$ROOT_DIR/scripts/sync-contracts.mjs" \
  "$ROOT_DIR/contracts/deploy.sh"

git -C "$ROOT_DIR" config core.hooksPath .githooks
echo "✅ Git hooks installed (core.hooksPath = .githooks)"

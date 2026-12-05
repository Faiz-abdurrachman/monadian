#!/usr/bin/env bash
set -euo pipefail

# Unified Local Security & Quality Gate Runner
# Menjalankan seluruh lapisan audit & build dalam 1 perintah:
#   1. Foundry unit + security regression + fuzz + stateful invariant tests
#   2. Crytic Medusa stateful property fuzzing (jika terpasang)
#   3. Slither static analysis (jika terpasang)
#   4. Gitleaks secret scan (working tree + git history)
#   5. OSV-Scanner dependency CVE check
#   6. Frontend TypeScript + Vite production build
#   7. Optional: E2E Local Anvil full-lifecycle smoke test (--with-e2e)

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WITH_E2E=false
SKIP_MEDUSA=false

for arg in "$@"; do
  case "$arg" in
    --with-e2e) WITH_E2E=true ;;
    --fast) SKIP_MEDUSA=true ;;
  esac
done

echo "============================================================"
echo "🛡️  Monadian Full Security & Quality Gate"
echo "============================================================"

echo "[1/6] Running Foundry tests (unit + security + fuzz + invariant)..."
forge test --root "$ROOT_DIR/contracts" --summary

if [ "$SKIP_MEDUSA" = false ] && command -v medusa >/dev/null 2>&1; then
  if ! command -v crytic-compile >/dev/null 2>&1 && command -v slither >/dev/null 2>&1; then
    SLITHER_BIN_DIR="$(dirname "$(readlink -f "$(command -v slither)")")"
    export PATH="${SLITHER_BIN_DIR}:${PATH}"
  fi
  if command -v crytic-compile >/dev/null 2>&1; then
    echo "[2/6] Running Crytic Medusa property fuzzing (12s campaign)..."
    (cd "$ROOT_DIR/contracts" && medusa fuzz --config medusa.json --no-color)
  else
    echo "[2/6] Medusa skipped (crytic-compile not found)"
  fi
else
  echo "[2/6] Medusa skipped (fast mode or binary not installed)"
fi

if command -v slither >/dev/null 2>&1; then
  echo "[3/6] Running Slither static analysis..."
  (
    cd "$ROOT_DIR/contracts"
    slither . \
      --exclude-dependencies \
      --exclude-informational \
      --exclude-optimization \
      --exclude-low \
      --exclude incorrect-equality,reentrancy-no-eth \
      --fail-medium
  )
else
  echo "[3/6] Slither not installed locally (enforced in CI)"
fi

if command -v gitleaks >/dev/null 2>&1; then
  echo "[4/6] Running Gitleaks secret scan..."
  gitleaks detect --source "$ROOT_DIR" --config "$ROOT_DIR/.gitleaks.toml" --redact
else
  echo "[4/6] Gitleaks not installed locally (enforced in CI)"
fi

if command -v osv-scanner >/dev/null 2>&1; then
  echo "[5/6] Running OSV-Scanner on web/package-lock.json..."
  osv-scanner scan --lockfile="$ROOT_DIR/web/package-lock.json"
else
  echo "[5/6] OSV-Scanner not installed locally (enforced in CI)"
fi

echo "[6/6] Running Frontend typecheck & production build..."
npm --prefix "$ROOT_DIR/web" run build

if [ "$WITH_E2E" = true ]; then
  echo "[BONUS] Running E2E Local Anvil full-match verification..."
  "$ROOT_DIR/scripts/e2e-local-anvil.sh"
fi

echo "============================================================"
echo "✅ ALL SECURITY & QUALITY GATES PASSED"
echo "============================================================"

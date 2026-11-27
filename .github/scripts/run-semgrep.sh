#!/usr/bin/env bash
# Run Moca Studio custom Semgrep rules (config/semgrep/). Installs the pinned CLI
# via .github/scripts/install-semgrep.sh (uv-managed env — no system venv).
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"

if [ -z "${RUNNER_TEMP:-}" ]; then
  RUNNER_TEMP=$(mktemp -d)
  export RUNNER_TEMP
fi

# Always install the pinned CLI so CI and local runs use the same Semgrep.
bin=$(bash "$root/.github/scripts/install-semgrep.sh" "$RUNNER_TEMP/semgrep")
export PATH="$bin:$PATH"

semgrep --version
# --metrics=off: no network phone-home. --error: non-zero when findings exist.
# Custom rules only (no registry packs).
semgrep scan --config config/semgrep --metrics=off --error

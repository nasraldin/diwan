#!/usr/bin/env bash
# Run Diwan custom Semgrep rules (config/semgrep/). Installs a pinned Semgrep
# into $RUNNER_TEMP when `semgrep` is not already on PATH.
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"

if ! command -v semgrep >/dev/null; then
  if [ -z "${RUNNER_TEMP:-}" ]; then
    export RUNNER_TEMP
    RUNNER_TEMP=$(mktemp -d)
  fi
  bin=$(bash "$root/.github/scripts/install-semgrep.sh" | tail -n 1)
  export PATH="$bin:$PATH"
fi

semgrep --version
# --error: non-zero exit when findings exist. Custom rules only (no registry packs).
semgrep scan --config config/semgrep --error

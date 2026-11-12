#!/usr/bin/env bash
# Run Diwan custom Semgrep rules (config/semgrep/). Installs a pinned Semgrep
# into $RUNNER_TEMP (CI) or a temp dir (local) when needed. Needs python3.
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"

log() { printf '%s\n' "$*" >&2; }

# Always install the pinned CLI in GitHub Actions so a leftover `semgrep` on a
# self-hosted runner cannot skip the pin. Locally, reuse PATH when present.
if [ -n "${GITHUB_ACTIONS:-}" ] || ! command -v semgrep >/dev/null; then
  if [ -z "${RUNNER_TEMP:-}" ]; then
    RUNNER_TEMP=$(mktemp -d)
    export RUNNER_TEMP
  fi
  if ! command -v python3 >/dev/null; then
    log "error: python3 is required for Semgrep (install python3 + venv on this runner)"
    exit 1
  fi
  log "python3: $(command -v python3) ($(python3 --version 2>&1))"
  venv=$RUNNER_TEMP/semgrep-venv
  bash "$root/.github/scripts/install-semgrep.sh" "$venv"
  export PATH="$venv/bin:$PATH"
fi

log "semgrep: $(command -v semgrep)"
semgrep --version
# --metrics=off: no network phone-home from CI. --error: non-zero on findings.
# Custom rules only (no registry packs).
semgrep scan --config config/semgrep --metrics=off --error

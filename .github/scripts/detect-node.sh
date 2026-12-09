#!/usr/bin/env bash
# Report whether the runner already has the exact Node.js version requested by this checkout (or $1).
set -euo pipefail
expected="${1:-$(tr -d '[:space:]' < .nvmrc)}"
expected="${expected#v}"
installed=$(node -v 2>/dev/null || true)
installed="${installed#v}"
if [[ -n "$expected" && "$installed" == "$expected" ]]; then
  printf 'ready=true\n'
fi

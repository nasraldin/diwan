#!/usr/bin/env bash
# Report whether the runner already has the exact Go version requested by this checkout.
set -euo pipefail
expected=$(tr -d '[:space:]' < .go-version)
installed=$(go env GOVERSION 2>/dev/null || true)
installed="${installed#go}"
if [[ -n "$expected" && "$installed" == "$expected" ]]; then
  printf 'ready=true\n'
fi

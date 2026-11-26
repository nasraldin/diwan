#!/usr/bin/env bash
# Report whether the runner already has the exact pnpm version requested by this checkout.
set -euo pipefail
expected=$(node -p "require('./package.json').packageManager.split('@')[1].split('+')[0]")
installed=$(pnpm --version 2>/dev/null || true)
if [[ "$installed" == "$expected" ]]; then
  printf 'ready=true\n'
fi

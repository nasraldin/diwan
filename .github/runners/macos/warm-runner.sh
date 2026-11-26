#!/usr/bin/env bash
# Keep an existing Tart macOS VM and its interactive, persistent runner online.
set -euo pipefail
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"

vm=ci-macos
tart run --no-graphics --net-softnet "$vm" &
vm_pid=$!
trap 'tart stop "$vm" --timeout 30 >/dev/null 2>&1 || true; wait "$vm_pid" 2>/dev/null || true' EXIT
trap 'exit 0' INT TERM

for _ in $(seq 1 60); do
  if tart exec "$vm" true >/dev/null 2>&1; then
    tart exec "$vm" bash -c "exec \"\$HOME/actions-runner/start-warm.sh\""
    exit
  fi
  sleep 3
done
echo "$vm did not become ready" >&2
exit 1

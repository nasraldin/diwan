#!/usr/bin/env bash
# Run in a disposable Linux VM with an active user systemd manager. The binaries and counters
# belong to this test. The install uses a unique diwan-node unit and its own data directory.
set -euo pipefail

builds="$(realpath "$1")"
coverage="$(realpath "$2")"
bundle="$(realpath "$3")"
test -x "$builds/diwan-1.0.0"
test -x "$builds/diwan-2.0.0"
test -x "$builds/diwan-3.0.0"
test -d "$coverage"

work="$(mktemp -d)"
export DIWAN_NODE_ROOT="$work/install"
export GOCOVERDIR="$coverage"
unit_id="$(printf '%s' "$DIWAN_NODE_ROOT" | sha256sum | cut -c1-8)"
unit="diwan-node-isolated-$unit_id.service"
dropin="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/$unit.d"
installed="$DIWAN_NODE_ROOT/program/diwan"
initial="$builds/diwan-1.0.0"
cleanup() {
  if [[ -x "$installed" ]]; then
    "$initial" uninstall --purge >/dev/null 2>&1 || systemctl --user stop "$unit" || true
  fi
  rm -rf "$dropin" "$work"
  systemctl --user daemon-reload
}
trap cleanup EXIT
systemctl --user show-environment >/dev/null
mkdir -p "$dropin"
printf '[Service]\nEnvironment="GOCOVERDIR=%s"\n' "$GOCOVERDIR" > "$dropin/coverage.conf"

check_node() {
  python3 - "$1" "$2" <<'PYCODE'
import json
import sys
with open(sys.argv[1], encoding="utf-8") as stream:
    health = json.load(stream)
assert health["answers"] is True, health
assert health["version"] == sys.argv[2], health
assert health["nodeId"], health
print(health["nodeId"])
PYCODE
}

"$initial" install --bundle "$bundle" > "$work/health.json"
id="$(check_node "$work/health.json" 1.0.0)"
"$installed" stop
"$installed" start > "$work/health.json"
test "$(check_node "$work/health.json" 1.0.0)" = "$id"
"$installed" upgrade "$builds/diwan-2.0.0" > "$work/health.json"
test "$(check_node "$work/health.json" 2.0.0)" = "$id"
if "$installed" upgrade "$builds/diwan-3.0.0" > "$work/health.json" 2> "$work/upgrade.err"; then
  echo "The upgrade unexpectedly accepted a build that never became ready." >&2
  exit 1
fi
grep -q 'returned to the previous program' "$work/upgrade.err"
"$installed" status > "$work/health.json"
test "$(check_node "$work/health.json" 2.0.0)" = "$id"
"$installed" doctor > "$work/doctor.json"
"$initial" uninstall --purge
test ! -e "$DIWAN_NODE_ROOT/data"

#!/usr/bin/env bash
# Run from the macOS GUI session or the elevated Windows runner session. The test uses
# a unique service and data folder under the runner's temporary directory.
set -euo pipefail

builds="$(realpath "$1")"
coverage="$(realpath "$2")"
bundle="$(realpath "$3")"
work="$(mktemp -d "${TMPDIR:-/tmp}/diwan-node.XXXXXX")"
extension=
DIWAN_NODE_ROOT="$work/install"
GOCOVERDIR="$coverage"
case "$(uname -s)" in
  Darwin) ;;
  MINGW*|MSYS*|CYGWIN*|CLANGARM64*)
    extension=.exe
    bundle="$(cygpath -aw "$bundle")"
    DIWAN_NODE_ROOT="$(cygpath -aw "$DIWAN_NODE_ROOT")"
    GOCOVERDIR="$(cygpath -aw "$GOCOVERDIR")"
    ;;
  *)
    printf 'The native lifecycle test requires macOS or Git Bash on Windows\n' >&2
    exit 1
    ;;
esac
export DIWAN_NODE_ROOT GOCOVERDIR
installed="$work/install/program/diwan$extension"
initial="$builds/diwan-1.0.0$extension"
second="$builds/diwan-2.0.0$extension"
broken="$builds/diwan-3.0.0$extension"
if [[ -n "$extension" ]]; then
  second="$(cygpath -aw "$second")"
  broken="$(cygpath -aw "$broken")"
fi
cleanup() {
  if [[ -e "$work/install/program" || -e "$work/install/data" ]]; then
    "$initial" uninstall --purge >/dev/null
  fi
}
trap cleanup EXIT

read_health() {
  node --input-type=module - "$1" "$2" <<'JS'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const health = JSON.parse(readFileSync(process.argv[2], 'utf8'));
assert.equal(health.answers, true);
assert.equal(health.version, process.argv[3]);
assert.ok(health.nodeId);
process.stdout.write(health.nodeId);
JS
}

"$initial" install --bundle "$bundle" > "$work/health.json"
node_id="$(read_health "$work/health.json" 1.0.0)"
"$installed" stop
"$installed" start > "$work/health.json"
test "$(read_health "$work/health.json" 1.0.0)" = "$node_id"
printf 'The installed node service restarted with its original data\n'

"$installed" upgrade "$second" > "$work/health.json"
test "$(read_health "$work/health.json" 2.0.0)" = "$node_id"
previous="$work/install/program/diwan.previous$extension"
mv "$previous" "$work/previous-build$extension"
mkdir "$previous"
if "$installed" upgrade "$second" > "$work/health.json" 2> "$work/upgrade.err"; then
  printf 'The upgrade accepted an unusable backup path\n' >&2
  exit 1
fi
grep -q 'could not save the current program' "$work/upgrade.err"
"$installed" status > "$work/health.json"
test "$(read_health "$work/health.json" 2.0.0)" = "$node_id"
rmdir "$previous"
mv "$work/previous-build$extension" "$previous"
printf 'An unavailable backup path left the current service answering\n'

if "$installed" upgrade "$broken" > "$work/health.json" 2> "$work/upgrade.err"; then
  printf 'The upgrade accepted a build that never answered\n' >&2
  exit 1
fi
grep -q 'returned to the previous program' "$work/upgrade.err"
"$installed" status > "$work/health.json"
test "$(read_health "$work/health.json" 2.0.0)" = "$node_id"
printf 'The failed upgrade restored the working version and its original data\n'

"$initial" uninstall
test ! -e "$installed"
test -d "$work/install/data"
"$initial" install --bundle "$bundle" > "$work/health.json"
test "$(read_health "$work/health.json" 1.0.0)" = "$node_id"
printf 'Reinstalling after a regular uninstall kept the original node and its data\n'

"$initial" uninstall --purge
test ! -e "$work/install/data"
printf 'The isolated database was removed by the installer\n'

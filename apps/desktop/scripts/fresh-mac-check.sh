#!/bin/bash
# Fresh-Mac check for the packaged desktop app (DIW-107b, docs/03 §2.7b).
#
# Usage: fresh-mac-check.sh /Applications/Moca Studio.app
#
# Run it on a Mac that has never run Moca Studio (a fresh VM). It proves there is no Homebrew, Node.js
# or Docker, then opens the app on its real data folder and checks that Postgres, Temporal and
# the API all become ready; quits it and checks nothing is left running; opens it again and
# checks the same ports, the same database and secret key; force-quits it (SIGKILL) and checks
# the guards stopped everything; and opens it once more. Only macOS's own tools are used.
set -euo pipefail

APP="${1:?usage: fresh-mac-check.sh /path/to/Moca Studio.app}"
DATA="$HOME/Library/Application Support/Moca Studio"
LOG="$DATA/logs/control-plane.log"
STATE="$DATA/control-plane/state.json"
KEY="$DATA/control-plane/secret-key.bin"

step() { printf '\n== %s\n' "$*"; }
fail() {
  printf 'FAIL: %s\n' "$*"
  exit 1
}

# Every process of ours names the data folder in its arguments (postgres -D, temporal
# --db-filename, the API's --app-data-dir, the guards, Electron's helpers' --user-data-dir).
leftovers() { pgrep -fl -- "$DATA" || true; }
# The control plane's processes alone (no Electron helpers).
control_plane() { leftovers | grep -v ' Helper' || true; }
app_pids() { pgrep -x Moca Studio || true; }

ready_count() {
  local n
  n=$(grep -c '"phase":"ready"' "$LOG" 2>/dev/null || true)
  echo "${n:-0}"
}

# Waits until the log shows one more `ready` than before; stops on `failed`.
wait_ready() {
  local before=$1 deadline=$((SECONDS + 180))
  while ((SECONDS < deadline)); do
    if (($(ready_count) > before)); then return 0; fi
    if tail -n 5 "$LOG" 2>/dev/null | grep -q '"phase":"failed"'; then
      tail -n 20 "$LOG"
      fail "the control plane failed"
    fi
    sleep 1
  done
  tail -n 20 "$LOG" 2>/dev/null || true
  fail "not ready after 180 s"
}

# Waits until no app process and none of its children is left.
wait_gone() {
  local deadline=$((SECONDS + 60))
  while ((SECONDS < deadline)); do
    if [[ -z "$(app_pids)" && -z "$(leftovers)" ]]; then return 0; fi
    sleep 1
  done
  leftovers
  fail "processes left running"
}

open_app() {
  local before
  before=$(ready_count)
  open -n "$APP"
  wait_ready "$before"
  grep '"msg":"\(control plane phase\|postgres ready\|temporal ready\|API ready\)"' "$LOG" |
    tail -n 5
}

port() { plutil -extract "ports.$1" raw -o - "$STATE"; }
port_line() {
  printf 'ports: postgres %s, temporal %s, server %s\n' "$(port postgres)" "$(port temporal)" "$(port server)"
}

health() {
  local body
  body=$(curl -fsS "http://127.0.0.1:$(port server)/v1/health")
  printf 'GET /v1/health → %s\n' "$body"
  [[ "$body" == *'"status":"ok"'* && "$body" == *'"database":"up"'* ]] || fail "unhealthy"
}

step "macOS $(sw_vers -productVersion) ($(sw_vers -buildVersion)), $(uname -m)"

step "no Homebrew, Node.js or Docker"
echo "PATH=$PATH"
for tool in brew node npm docker; do
  if command -v "$tool" >/dev/null 2>&1; then fail "$tool is installed: $(command -v "$tool")"; fi
  echo "$tool: not found"
done
for path in /opt/homebrew /usr/local/Homebrew /usr/local/bin/node /Applications/Docker.app; do
  if [[ -e "$path" ]]; then fail "$path exists"; fi
done
echo "/opt/homebrew, /usr/local/Homebrew, /usr/local/bin/node, /Applications/Docker.app: absent"
if [[ -e "$DATA" ]]; then fail "the data folder already exists: $DATA"; fi
echo "no data folder yet"

step "signature"
codesign --verify --deep --strict "$APP" || fail "the signature does not verify"
echo "codesign --verify --deep --strict: valid"
codesign -dv "$APP" 2>&1 | grep -E '^(Identifier|Signature|TeamIdentifier|Runtime Version)'
team=$(codesign -dv "$APP" 2>&1 | sed -n 's/^TeamIdentifier=//p')
echo "quarantine: $(xattr -p com.apple.quarantine "$APP" 2>/dev/null || echo none)"

step "entitlements per program (docs/14 §5)"
entitlements() {
  codesign -d --entitlements - --xml "$1" 2>/dev/null |
    plutil -convert json -o - - 2>/dev/null | sed 's/com\.apple\.security\.cs\.//g' || true
}
RES="$APP/Contents/Resources"
arch=$(uname -m)
if [[ "$arch" == x86_64 ]]; then arch=x64; fi
PG="$RES/app.asar.unpacked/node_modules/@embedded-postgres/darwin-$arch/native"
for file in "$APP" "$APP/Contents/Frameworks/"*.app \
  "$APP/Contents/Frameworks/Electron Framework.framework/Versions/A/Helpers/chrome_crashpad_handler" \
  "$RES"/vendor/node/*/*/node "$RES"/vendor/temporal/*/*/temporal \
  "$PG/bin/postgres" "$PG/bin/initdb" "$PG/lib/libpq.5.dylib"; do
  printf '%s: %s\n' "${file#"$APP"/}" "$(entitlements "$file")"
done
[[ "$(entitlements "$(echo "$RES"/vendor/node/*/*/node)")" == '{"allow-jit":true}' ]] ||
  fail "the vendored Node.js must have exactly allow-jit"
[[ "$(entitlements "$(echo "$RES"/vendor/temporal/*/*/temporal)")" == '{}' ]] ||
  fail "the Temporal CLI must have no entitlements"

# Every Mach-O in the bundle: who may lift library validation (docs/14 §5).
lifted=0 machos=0
while IFS= read -r -d '' file; do
  file -b "$file" | grep -q 'Mach-O' || continue
  machos=$((machos + 1))
  codesign -d --entitlements - --xml "$file" 2>/dev/null | grep -q disable-library-validation || continue
  lifted=$((lifted + 1))
  relative="${file#"$APP"/}"
  if [[ "$team" != "not set" ]]; then fail "a Developer ID build lifts library validation: $relative"; fi
  [[ "$relative" =~ ^Contents/MacOS/Moca Studio$ ||
    "$relative" =~ ^Contents/Frameworks/Moca Studio\ Helper[^/]*\.app/Contents/MacOS/ ||
    "$relative" =~ /@embedded-postgres/darwin-[^/]+/native/bin/ ]] ||
    fail "library validation lifted for an unexpected program: $relative"
done < <(find "$APP" -type f \( -perm +111 -o -name '*.dylib' -o -name '*.so' \) -print0)
echo "Mach-O files: $machos; library validation lifted for $lifted (TeamIdentifier=$team)"

step "first start"
open_app
port_line
first_ports=$(port_line)
first_key=$(shasum -a 256 "$KEY" | cut -d' ' -f1)
health
echo "running:"
control_plane

step "quit (SIGTERM, the same ordered stop as Quit)"
pkill -TERM -x Moca Studio
wait_gone
grep '"msg":"\(control plane phase\|app quitting\)"' "$LOG" | tail -n 3
echo "nothing left running"

step "second start: same data, same ports"
open_app
[[ "$(port_line)" == "$first_ports" ]] || fail "ports changed: $(port_line)"
port_line
[[ "$(shasum -a 256 "$KEY" | cut -d' ' -f1)" == "$first_key" ]] || fail "secret key changed"
echo "secret key unchanged"
inits=$(grep -c '"msg":"initialising the database folder"' "$LOG" || true)
((inits == 1)) || fail "the database folder was initialised $inits times"
echo "database folder initialised once, reused"
health

step "force quit (SIGKILL): the guards stop everything"
pkill -KILL -x Moca Studio
wait_gone
echo "nothing left running"

step "third start after the force quit: same data, ports, and no stale records"
open_app
[[ "$(port_line)" == "$first_ports" ]] || fail "ports changed: $(port_line)"
port_line
[[ "$(shasum -a 256 "$KEY" | cut -d' ' -f1)" == "$first_key" ]] || fail "secret key changed"
echo "secret key unchanged"
inits=$(grep -c '"msg":"initialising the database folder"' "$LOG" || true)
((inits == 1)) || fail "the database folder was initialised $inits times"
echo "database folder initialised once, reused"
# The killed guards' records were cleared by recovery: one per running part, each alive.
RUN="$DATA/control-plane/run"
if compgen -G "$RUN/*.tmp" >/dev/null; then fail "temporary records left in run/"; fi
records=0
for record in "$RUN"/*.json; do
  [[ -e "$record" ]] || continue
  records=$((records + 1))
  pid=$(plutil -extract pid raw -o - "$record")
  kill -0 "$pid" 2>/dev/null || fail "stale record: ${record#"$DATA"/} (pid $pid is gone)"
done
((records == 2)) || fail "expected 2 records (postgres, temporal) in run/, found $records"
echo "run/: $records records, each for a running program"
health
pkill -TERM -x Moca Studio
wait_gone

step "PASS"

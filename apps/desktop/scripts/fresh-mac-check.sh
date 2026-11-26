#!/bin/bash
# Fresh-Mac check for the packaged desktop app (DIW-107b, docs/03 §2.7b).
#
# Usage: fresh-mac-check.sh /Applications/Diwan.app
#
# Run in a fresh macOS VM. Choose “On this Mac” in the first window. The Go
# node must keep the same identity and answer after normal and forced exits.
set -euo pipefail

APP="${1:?usage: fresh-mac-check.sh /path/to/Diwan.app}"
DATA="$HOME/Library/Application Support/Diwan"
RES="$APP/Contents/Resources"
NODE="$RES/appnode"

step() { printf '\n== %s\n' "$*"; }
fail() {
  printf 'FAIL: %s\n' "$*"
  exit 1
}

open_app() {
  "$APP/Contents/MacOS/Diwan" >/dev/null 2>&1 &
  desktop_pid=$!
  local deadline=$((SECONDS + 180))
  while ((SECONDS < deadline)); do
    kill -0 "$desktop_pid" || fail "the desktop exited during startup"
    if "$NODE" status | plutil -extract answers raw -o - - | grep -qx true; then return; fi
    sleep 1
  done
  fail "the node did not answer within 180 seconds"
}

health() {
  local current socket
  current=$("$NODE" status)
  socket=$(plutil -extract local raw -o - - <<<"$current")
  [[ $(plutil -extract nodeId raw -o - - <<<"$current") == "$node_id" ]] || fail "node identity changed"
  curl --fail --silent --show-error --unix-socket "$socket" http://localhost/v1/health |
    plutil -extract database raw -o - - | grep -qx up || fail "database health check failed"
}

close_app() {
  local signal=$1 deadline=$((SECONDS + 60))
  kill "-$signal" "$desktop_pid"
  while kill -0 "$desktop_pid" 2>/dev/null; do
    ((SECONDS < deadline)) || fail "desktop did not exit"
    sleep 1
  done
  wait "$desktop_pid" || true
  health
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
[[ $("$NODE" status | plutil -extract service raw -o - -) == not_installed ]] ||
  fail "a node is already installed"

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
[[ -x "$NODE" ]] || fail "missing appnode"
[[ -z "$(find "$RES" -type f \( -name postgres -o -name initdb -o -name temporal -o -name node \) -print -quit)" ]] ||
  fail "unexpected standalone runtime in Resources"
[[ "$(entitlements "$NODE")" == '{}' || -z "$(entitlements "$NODE")" ]] || fail "unexpected appnode entitlements"

# Every Mach-O in the bundle: who may lift library validation (docs/14 §5).
lifted=0 machos=0
while IFS= read -r -d '' file; do
  file -b "$file" | grep -q 'Mach-O' || continue
  machos=$((machos + 1))
  codesign -d --entitlements - --xml "$file" 2>/dev/null | grep -q disable-library-validation || continue
  lifted=$((lifted + 1))
  relative="${file#"$APP"/}"
  if [[ "$team" != "not set" ]]; then fail "a Developer ID build lifts library validation: $relative"; fi
  [[ "$relative" =~ ^Contents/MacOS/Diwan$ ||
    "$relative" =~ ^Contents/Frameworks/Diwan\ Helper[^/]*\.app/Contents/MacOS/ ||
    "$relative" =~ /@embedded-postgres/darwin-[^/]+/native/bin/ ]] ||
    fail "library validation lifted for an unexpected program: $relative"
done < <(find "$APP" -type f \( -perm +111 -o -name '*.dylib' -o -name '*.so' \) -print0)
echo "Mach-O files: $machos; library validation lifted for $lifted (TeamIdentifier=$team)"

step "first start — choose On this Mac in the window"
open_app
node_id=$("$NODE" status | plutil -extract nodeId raw -o - -)
[[ -n "$node_id" ]] || fail "missing node identity"
health
close_app TERM
step "second start and forced quit"
open_app
health
close_app KILL
step "third start"
open_app
health
close_app TERM
step "PASS"

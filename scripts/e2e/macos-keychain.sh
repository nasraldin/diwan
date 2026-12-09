#!/usr/bin/env bash
# Run on a dedicated macOS E2E guest. Electron uses its real Keychain backend,
# with a new item owned by this run's copy of Electron.
set -euo pipefail

original_default=$(security default-keychain -d user | sed -E 's/^[[:space:]]*"(.*)"$/\1/')
original_list=$(security list-keychains -d user | sed -E 's/^[[:space:]]*"(.*)"$/\1/')
directory=$(mktemp -d "${TMPDIR:-/tmp}/diwan-e2e-keychain.XXXXXXXX")
keychain="$directory/desktop.keychain-db"

restore_search_list() {
  set --
  while IFS= read -r entry; do
    if [[ -n "$entry" ]]; then set -- "$@" "$entry"; fi
  done <<< "$original_list"
  security list-keychains -d user -s "$@"
}

cleanup() {
  local status=$?
  trap - EXIT
  restore_search_list || status=1
  if [[ -n "$original_default" ]]; then
    security default-keychain -d user -s "$original_default" || status=1
  else
    security default-keychain -d user -s || status=1
  fi
  if [[ -e "$keychain" ]]; then security delete-keychain "$keychain" || status=1; fi
  rmdir "$directory" || status=1
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

password=$(openssl rand -hex 32)
security create-keychain -p "$password" "$keychain"
security unlock-keychain -p "$password" "$keychain"
unset password
security set-keychain-settings "$keychain"
security list-keychains -d user -s "$keychain"
security default-keychain -d user -s "$keychain"

"$@"

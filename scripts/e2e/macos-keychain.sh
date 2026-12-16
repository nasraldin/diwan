#!/usr/bin/env bash
# Run on a dedicated macOS E2E guest. Electron uses its real Keychain backend,
# with a new item owned by this run's copy of Electron.
set -euo pipefail

# A cancelled job can leave the guest pointing at a deleted test keychain.
saved_paths() {
  local entry
  sed -E 's/^[[:space:]]*"(.*)"$/\1/' | while IFS= read -r entry; do
    if [[ "$entry" == */diwan-e2e-keychain.*/desktop.keychain-db && ! -e "$entry" ]]; then
      continue
    fi
    printf '%s\n' "$entry"
  done
}

if ! previous=$(security default-keychain -d user 2>&1); then
  if [[ "$previous" != "security: SecKeychainCopyDomainDefault user: A default keychain could not be found." ]]; then
    printf '%s\n' "$previous" >&2
    exit 1
  fi
  previous=""
fi
original_default=$(saved_paths <<< "$previous")
original_list=$(security list-keychains -d user | saved_paths)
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

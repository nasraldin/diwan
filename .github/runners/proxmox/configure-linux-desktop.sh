#!/usr/bin/env bash
# Use only in dedicated CI guests. The auto-login test session must stay visible
# and have a Secret Service keyring that Electron can open without a prompt.
set -euo pipefail

install -d /etc/dconf/profile /etc/dconf/db/local.d
if [[ ! -e /etc/dconf/profile/user ]]; then
  printf 'user-db:user\nsystem-db:local\n' > /etc/dconf/profile/user
fi
cat > /etc/dconf/db/local.d/00-ci-desktop <<'DCONF'
[org/gnome/desktop/session]
idle-delay=uint32 0
[org/gnome/desktop/screensaver]
lock-enabled=false
DCONF
dconf update
# Avoid indexing the CI checkout and dependency store.
systemctl --global mask localsearch-3.service

sudo -H -u ci bash -e <<'SETUP_KEYRING'
umask 077
store="$HOME/.local/share/keyrings"
mkdir -p "$store"
if [[ ! -e "$store/default" && ! -e "$store/Default_keyring.keyring" ]]; then
  printf 'Default_keyring\n' > "$store/default"
  cat > "$store/Default_keyring.keyring" <<'KEYRING'
[keyring]
display-name=Default keyring
ctime=0
mtime=0
lock-on-idle=false
lock-after=false
KEYRING
fi
SETUP_KEYRING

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
# Fedora starts oo7 for GNOME sessions. It cannot open the GNOME Keyring
# collection provisioned below. Select its owner only for the CI desktop.
if [[ -f /usr/lib/systemd/user/oo7-daemon.service ]]; then
  # Provisioning runs before the first login, so there is no user bus yet.
  units="$HOME/.config/systemd/user"
  mkdir -p "$units/default.target.wants"
  ln -sfn /dev/null "$units/oo7-daemon.service"
  ln -sfn /usr/lib/systemd/user/gnome-keyring-daemon.service \
    "$units/default.target.wants/gnome-keyring-daemon.service"
fi
umask 077
store="$HOME/.local/share/keyrings"
mkdir -p "$store"
# A guest can retain the default alias after losing its provisioned collection.
# Repair that pair without replacing a different default or an existing collection.
if [[ -e "$store/default" && $(< "$store/default") != Default_keyring ]]; then
  exit 0
fi
if [[ ! -e "$store/Default_keyring.keyring" ]]; then
  cat > "$store/Default_keyring.keyring" <<'KEYRING'
[keyring]
display-name=Default keyring
ctime=0
mtime=0
lock-on-idle=false
lock-after=false
KEYRING
fi
if [[ ! -e "$store/default" ]]; then
  printf 'Default_keyring\n' > "$store/default"
fi
SETUP_KEYRING

# Enable auto-login only after the default collection exists. GNOME opens the
# keyring at sign-in and keeps it open for the lifetime of the desktop session.
gdm_config=/etc/gdm/custom.conf
if [[ -d /etc/gdm3 ]]; then
  gdm_config=/etc/gdm3/custom.conf
fi
printf '[daemon]\nAutomaticLoginEnable=true\nAutomaticLogin=ci\n' > "$gdm_config"
systemctl set-default graphical.target

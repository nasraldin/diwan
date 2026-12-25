#!/usr/bin/env bash
# GitHub's Ubuntu images start without a graphical login.
set -euo pipefail
sudo apt-get update -qq
sudo apt-get install -y --no-install-recommends dbus-user-session gnome-keyring libsecret-tools \
  libgtk-3-0t64 libnss3 libasound2t64 libgbm1 libfuse2t64 xvfb openbox x11-utils
sudo loginctl enable-linger "$(id -un)"
sudo systemctl start "user@$(id -u).service"
export XDG_RUNTIME_DIR
XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
export DISPLAY=:99
Xvfb "$DISPLAY" -screen 0 1920x1080x24 -nolisten tcp >"$RUNNER_TEMP/xvfb.log" 2>&1 &
for _ in {1..50}; do
  if xdpyinfo >/dev/null 2>&1; then break; fi
  sleep 0.2
done
xdpyinfo >/dev/null
openbox >"$RUNNER_TEMP/openbox.log" 2>&1 &
systemctl --user import-environment DISPLAY
printf '%s' "$(openssl rand -hex 24)" | gnome-keyring-daemon --unlock --components=secrets
printf 'ready' | secret-tool store --label='CI keyring test' diwan session
secret-tool clear diwan session
# Electron and AppImage need namespace sandboxing on the disposable runner.
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
printf 'XDG_RUNTIME_DIR=%s\nDBUS_SESSION_BUS_ADDRESS=%s\nDISPLAY=%s\n' \
  "$XDG_RUNTIME_DIR" "$DBUS_SESSION_BUS_ADDRESS" "$DISPLAY" >> "$GITHUB_ENV"

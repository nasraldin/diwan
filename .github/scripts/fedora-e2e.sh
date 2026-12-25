#!/usr/bin/env bash
# Exercise the AppImage against Fedora libraries, with the hosted VM's X server,
# Secret Service and user service manager. Keep paths identical for appnode units.
set -euo pipefail
docker build -t diwan-fedora - <<'DOCKER'
FROM registry.fedoraproject.org/fedora:45@sha256:d6fed9d867dfa666f09fb8b1a2447b8e80bc63fefd59c6b2e1860232f19605e3
RUN dnf install -y gtk3 nss alsa-lib mesa-libgbm /usr/bin/secret-tool git-core gcc systemd procps-ng which libXScrnSaver xdg-utils && dnf clean all
DOCKER
goroot=$(go env GOROOT)
mkdir -p "$HOME/.config/systemd" "$HOME/.cache"
fedora_home=$(mktemp -d "$RUNNER_TEMP/fedora-home.XXXXXX")
# The user manager runs appnode on the VM. Electron needs the same loopback,
# process IDs and unit directory. Keep the container home out of the test data.
node apps/desktop/scripts/build-appnode.mjs
APP_E2E_POSTGRES_ARCHIVE=$(go -C node run ./_tools/preparepostgres)
export APP_E2E_POSTGRES_ARCHIVE
# Docker has no FUSE mount. Use the AppImage runtime to extract once so both
# launches use the same executable and share Electron's single-instance lock.
(cd "$TMPDIR" && "$APP_E2E_APPIMAGE" --appimage-extract >/dev/null)
export APP_E2E_APPIMAGE="$TMPDIR/squashfs-root/AppRun"
# The default Docker AppArmor profile blocks calls to the host Secret Service.
docker run --rm --security-opt apparmor=unconfined --network host --pid host --user "$(id -u):$(id -g)" \
  -v "$fedora_home:$HOME" -v "$HOME/.cache:$HOME/.cache" \
  -v /etc/machine-id:/etc/machine-id:ro -v /run/systemd/system:/run/systemd/system:ro \
  -v "$APP_E2E_POSTGRES_ARCHIVE:$APP_E2E_POSTGRES_ARCHIVE:ro" -e APP_E2E_POSTGRES_ARCHIVE \
  -v "$GITHUB_WORKSPACE:$GITHUB_WORKSPACE" -v "$TMPDIR:$TMPDIR" \
  -v "$XDG_RUNTIME_DIR:$XDG_RUNTIME_DIR" -v /tmp/.X11-unix:/tmp/.X11-unix:ro \
  -v "$(command -v node):/usr/local/bin/node:ro" -v "$goroot:/usr/local/go:ro" \
  -v /etc/passwd:/etc/passwd:ro -v "$HOME/.config/systemd:$HOME/.config/systemd" \
  -w "$GITHUB_WORKSPACE/apps/desktop" -e HOME -e TMPDIR -e DISPLAY -e CI \
  -e DBUS_SESSION_BUS_ADDRESS -e XDG_RUNTIME_DIR -e APP_E2E_APPIMAGE -e E2E_KEEP_DATA \
  -e PATH=/usr/local/go/bin:/usr/local/bin:/usr/bin \
  diwan-fedora bash -ec '
    printf ready | secret-tool store --label="Fedora test" diwan fedora
    secret-tool clear diwan fedora
    exec node scripts/test-e2e.mjs
  '

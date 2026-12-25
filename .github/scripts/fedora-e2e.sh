#!/usr/bin/env bash
# Exercise the AppImage against Fedora libraries, with the hosted VM's X server,
# Secret Service and user service manager. Keep paths identical for appnode units.
set -euo pipefail
docker build -t diwan-fedora - <<'DOCKER'
FROM registry.fedoraproject.org/fedora:45@sha256:d6fed9d867dfa666f09fb8b1a2447b8e80bc63fefd59c6b2e1860232f19605e3
RUN dnf install -y gtk3 nss alsa-lib mesa-libgbm libsecret git-core gcc systemd procps-ng which libXScrnSaver xdg-utils && dnf clean all
DOCKER
goroot=$(go env GOROOT)
mkdir -p "$HOME/.config/systemd" "$TMPDIR/home"
docker run --rm -v "$TMPDIR/home:$HOME" --user "$(id -u):$(id -g)" \
  -v "$GITHUB_WORKSPACE:$GITHUB_WORKSPACE" -v "$TMPDIR:$TMPDIR" \
  -v "$XDG_RUNTIME_DIR:$XDG_RUNTIME_DIR" -v /tmp/.X11-unix:/tmp/.X11-unix:ro \
  -v "$(command -v node):/usr/local/bin/node:ro" -v "$goroot:/usr/local/go:ro" \
  -v /etc/passwd:/etc/passwd:ro -v "$HOME/.config/systemd:$HOME/.config/systemd" \
  -w "$GITHUB_WORKSPACE/apps/desktop" -e HOME -e TMPDIR -e DISPLAY -e CI \
  -e DBUS_SESSION_BUS_ADDRESS -e XDG_RUNTIME_DIR -e APP_E2E_APPIMAGE -e E2E_KEEP_DATA \
  -e APPIMAGE_EXTRACT_AND_RUN=1 -e PATH=/usr/local/go/bin:/usr/local/bin:/usr/bin \
  diwan-fedora bash -ec 'node scripts/build-appnode.mjs && node scripts/test-e2e.mjs'

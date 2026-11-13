#!/usr/bin/env bash
# Builds the Tart VM every macOS CI job starts from: Cirrus Labs' macOS + Xcode image with a pinned
# GitHub Actions runner, its SHA-256 checked. Run once on the host, and again to move to a new
# image or runner version. The VM holds no credentials: each job gets a one-job runner config.
set -euo pipefail

# macos-tahoe-xcode:27.1, pinned by digest: a new image is a deliberate change here.
IMAGE="${DIWAN_RUNNER_IMAGE:-ghcr.io/cirruslabs/macos-tahoe-xcode@sha256:2e0dce09b0e0f18a1666c399a9bd333dbab38fad3fd40dd280aaad4be925c9d7}"
BASE="${DIWAN_RUNNER_BASE:-diwan-macos-runner-base}"
RUNNER_VERSION="2.338.2"
RUNNER_SHA256="25a065af409ffa317ab4d5a3b614dd15fc9c40f2172bc1b35a1b1258e919a388"

if tart list --quiet | grep -qx "$BASE"; then
  echo "$BASE exists; delete it first (tart delete $BASE) to rebuild" >&2
  exit 1
fi

tart clone "$IMAGE" "$BASE"
# The desktop e2e opens a 1440 × 900 window: the display must be larger. 6 CPUs and 12 GB for it.
tart set "$BASE" --display 1920x1200 --cpu 6 --memory 12288
tart run --no-graphics "$BASE" &
run_pid=$!
trap 'tart stop "$BASE" --timeout 60 >/dev/null 2>&1 || true; wait "$run_pid" 2>/dev/null || true' EXIT

for _ in $(seq 1 60); do
  tart exec "$BASE" true >/dev/null 2>&1 && break
  sleep 3
done

tart exec "$BASE" bash -c "
  set -euo pipefail
  cd /tmp
  curl -fsSLo runner.tgz 'https://github.com/actions/runner/releases/download/v$RUNNER_VERSION/actions-runner-osx-arm64-$RUNNER_VERSION.tar.gz'
  echo '$RUNNER_SHA256  runner.tgz' | shasum -a 256 -c -
  rm -rf ~/actions-runner
  mkdir ~/actions-runner
  tar -xzf runner.tgz -C ~/actions-runner
  rm runner.tgz
  ~/actions-runner/config.sh --version
  xcodebuild -version
  swift --version
  # Forget the image's saved display mode, so clones start at the size set above.
  sudo rm -f /Library/Preferences/com.apple.windowserver.displays.plist
"
echo "$BASE is ready"

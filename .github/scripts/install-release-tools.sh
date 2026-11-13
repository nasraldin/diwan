#!/usr/bin/env bash
# Downloads pinned Syft and Cosign into $1 (or $RUNNER_TEMP/release-bin) and prints
# that directory. Used by sbom-and-sign.sh for the first distributed build.
# Arch: linux x86_64 / aarch64 only (docs/16 §8).
set -euo pipefail

bin=${1:-${RUNNER_TEMP:?RUNNER_TEMP unset}/release-bin}
mkdir -p "$bin"

SYFT_VERSION=${SYFT_VERSION:-1.57.1}
COSIGN_VERSION=${COSIGN_VERSION:-3.1.4}

arch=$(uname -m)
case "$arch" in
  x86_64)
    syft_asset="syft_${SYFT_VERSION}_linux_amd64.tar.gz"
    syft_sha="bf52519eb57f675d47c07d43213cb6dff6449f3d6d1147ff6701ed91f44eef0c"
    cosign_asset="cosign-linux-amd64"
    cosign_sha="424e2c97d0b45fd7a6b608a87f090f35633f4c23ece5f092d48bba11aaf4bbfa"
    ;;
  aarch64 | arm64)
    syft_asset="syft_${SYFT_VERSION}_linux_arm64.tar.gz"
    syft_sha="aa3d3e07344f590bcce8d31043b752daa76c8a56c2aa34ceeee63c6168152582"
    cosign_asset="cosign-linux-arm64"
    cosign_sha="ade83b7aac62e131cacfe96d958948b2150cc9efec46a570a2649b8e27dedad2"
    ;;
  *)
    echo "unsupported runner arch: $arch" >&2
    exit 1
    ;;
esac

tmp=${RUNNER_TEMP:-$(mktemp -d)}
download() {
  local url=$1 out=$2 sha=$3
  curl -fsSL "$url" -o "$out"
  echo "${sha}  ${out}" | sha256sum -c -
}

download \
  "https://github.com/anchore/syft/releases/download/v${SYFT_VERSION}/${syft_asset}" \
  "$tmp/$syft_asset" "$syft_sha"
tar -xzf "$tmp/$syft_asset" -C "$bin" syft

download \
  "https://github.com/sigstore/cosign/releases/download/v${COSIGN_VERSION}/${cosign_asset}" \
  "$bin/cosign" "$cosign_sha"
chmod +x "$bin/cosign"

echo "$bin"

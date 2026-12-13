#!/usr/bin/env bash
# Downloads pinned Syft, Cosign and GitHub CLI into $1 (or $RUNNER_TEMP/release-bin) and prints
# only that directory on stdout for callers using command substitution.
# Arch: linux x86_64 / aarch64 only (docs/16 §8).
set -euo pipefail

bin=${1:-${RUNNER_TEMP:?RUNNER_TEMP unset}/release-bin}
mkdir -p "$bin"

SYFT_VERSION=${SYFT_VERSION:-1.57.1}
COSIGN_VERSION=${COSIGN_VERSION:-3.1.4}

GH_VERSION=2.107.0
arch=$(uname -m)
case "$arch" in
  x86_64)
    syft_asset="syft_${SYFT_VERSION}_linux_amd64.tar.gz"
    syft_sha="bf52519eb57f675d47c07d43213cb6dff6449f3d6d1147ff6701ed91f44eef0c"
    gh_dir="gh_${GH_VERSION}_linux_amd64"
    gh_sha="3ff57ee1d323cf8ccb836f8fa4e59b9490aec0ebf596478e90f2ddd796bbb270"
    cosign_asset="cosign-linux-amd64"
    cosign_sha="424e2c97d0b45fd7a6b608a87f090f35633f4c23ece5f092d48bba11aaf4bbfa"
    ;;
  aarch64 | arm64)
    syft_asset="syft_${SYFT_VERSION}_linux_arm64.tar.gz"
    syft_sha="aa3d3e07344f590bcce8d31043b752daa76c8a56c2aa34ceeee63c6168152582"
    gh_dir="gh_${GH_VERSION}_linux_arm64"
    gh_sha="2aa49071b5cc4665ae6f3af7d513f874fa9a648daf0aa4107f0630444ffbca1f"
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
  echo "${sha}  ${out}" | sha256sum -c - >&2
}

download \
  "https://github.com/anchore/syft/releases/download/v${SYFT_VERSION}/${syft_asset}" \
  "$tmp/$syft_asset" "$syft_sha"
tar -xzf "$tmp/$syft_asset" -C "$bin" syft

download \
  "https://github.com/sigstore/cosign/releases/download/v${COSIGN_VERSION}/${cosign_asset}" \
  "$bin/cosign" "$cosign_sha"
chmod +x "$bin/cosign"

download \
  "https://github.com/cli/cli/releases/download/v${GH_VERSION}/$gh_dir.tar.gz" \
  "$tmp/$gh_dir.tar.gz" "$gh_sha"
tar -xzf "$tmp/$gh_dir.tar.gz" -C "$bin" --strip-components=2 "$gh_dir/bin/gh"

echo "$bin"

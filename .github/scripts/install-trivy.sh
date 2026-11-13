#!/usr/bin/env bash
# Downloads pinned Trivy into $1 (or $RUNNER_TEMP/trivy-bin) and prints that
# directory. Used by trivy-scan-image.sh when Compose/desktop images are release
# artifacts (lockfile vulns stay with osv-scanner + pnpm audit).
# Arch: linux x86_64 / aarch64 only (docs/16 §8).
set -euo pipefail

bin=${1:-${RUNNER_TEMP:?RUNNER_TEMP unset}/trivy-bin}
mkdir -p "$bin"

TRIVY_VERSION=${TRIVY_VERSION:-0.76.2}

arch=$(uname -m)
case "$arch" in
  x86_64)
    asset="trivy_${TRIVY_VERSION}_Linux-64bit.tar.gz"
    sha="bc0fc726e017b8927a62b2d3531d7a84ee01769daf5c99ed866dced54089fdbf"
    ;;
  aarch64 | arm64)
    asset="trivy_${TRIVY_VERSION}_Linux-ARM64.tar.gz"
    sha="ab9d51f86e6a5fb936f605faff6b593ac51bc378fff4d3e8b9d58358b9c367c3"
    ;;
  *)
    echo "unsupported runner arch: $arch" >&2
    exit 1
    ;;
esac

tmp=${RUNNER_TEMP:-$(mktemp -d)}
curl -fsSL "https://github.com/aquasecurity/trivy/releases/download/v${TRIVY_VERSION}/${asset}" -o "$tmp/$asset"
echo "${sha}  ${tmp}/${asset}" | sha256sum -c -
tar -xzf "$tmp/$asset" -C "$bin" trivy
chmod +x "$bin/trivy"

echo "$bin"

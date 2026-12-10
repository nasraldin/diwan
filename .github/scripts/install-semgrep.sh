#!/usr/bin/env bash
# Installs pinned Semgrep (OSS CLI) and prints the directory with `semgrep` on
# PATH ($1/venv/bin, or $RUNNER_TEMP/semgrep/venv/bin).
#
# Uses a pinned uv static binary (download + SHA-256, same pattern as gitleaks)
# to create a managed CPython venv and install Semgrep and every transitive
# dependency with `--require-hashes` from semgrep-requirements.txt. The resolver
# checks the full dependency set, with two security overrides listed separately. Does not
# use the runner's system python3-venv / ensurepip.
#
# Platforms: linux x86_64 / aarch64 (CI), macOS arm64 (local).
set -euo pipefail

script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
prefix=${1:-${RUNNER_TEMP:?RUNNER_TEMP unset}/semgrep}
SEMGREP_VERSION=${SEMGREP_VERSION:-1.189.0}
UV_VERSION=${UV_VERSION:-0.13.7}

os=$(uname -s)
arch=$(uname -m)
case "$os/$arch" in
  Linux/x86_64)
    uv_asset="uv-x86_64-unknown-linux-gnu.tar.gz"
    uv_sha="c5221ff41b7892bfc223543883600125f6a47fe845093e0f5bdff4f359196d83"
    ;;
  Linux/aarch64 | Linux/arm64)
    uv_asset="uv-aarch64-unknown-linux-gnu.tar.gz"
    uv_sha="71279f8d3c67241e807b9d8db872d1bf541579fb9f08b7d1eb1682196d1e57dc"
    ;;
  Darwin/arm64)
    uv_asset="uv-aarch64-apple-darwin.tar.gz"
    uv_sha="81b811b57e4624df7ed3aac148e0359100d9962f3d9dce00aec533dc2e086731"
    ;;
  *)
    echo "unsupported platform for pinned Semgrep: $os/$arch" >&2
    exit 1
    ;;
esac

tmp=${RUNNER_TEMP:-$(mktemp -d)}
mkdir -p "$prefix" "$tmp"

checksum() {
  local file=$1 want=$2
  if command -v sha256sum >/dev/null; then
    echo "${want}  ${file}" | sha256sum -c - >&2
  else
    echo "${want}  ${file}" | shasum -a 256 -c - >&2
  fi
}

curl -fsSL "https://github.com/astral-sh/uv/releases/download/${UV_VERSION}/${uv_asset}" -o "$tmp/$uv_asset"
checksum "$tmp/$uv_asset" "$uv_sha"
# Archive layout: uv-<triple>/uv (and uvx).
tar -xzf "$tmp/$uv_asset" -C "$tmp"
uv=$tmp/${uv_asset%.tar.gz}/uv
if [ ! -x "$uv" ]; then
  echo "uv binary missing from ${uv_asset}" >&2
  exit 1
fi

venv=$prefix/venv
echo "creating uv-managed CPython 3.12 venv at $venv" >&2
# RUNNER_TEMP and uv's cache often sit on different filesystems on self-hosted
# runners, so hardlinks fail; copy is the supported mode there.
export UV_LINK_MODE=copy
UV_PYTHON_DOWNLOADS=automatic "$uv" venv "$venv" --python 3.12 >&2

echo "installing hash-verified Semgrep ${SEMGREP_VERSION}" >&2
"$uv" pip install --python "$venv/bin/python" --no-cache --require-hashes \
  --overrides "$script_dir/semgrep-overrides.txt" -r "$script_dir/semgrep-requirements.txt" >&2
"$venv/bin/semgrep" --version >&2
echo "$venv/bin"

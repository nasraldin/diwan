#!/usr/bin/env bash
# Installs pinned Semgrep (OSS CLI) and prints the directory with `semgrep` on
# PATH ($1/venv/bin, or $RUNNER_TEMP/semgrep/venv/bin).
#
# Uses a pinned uv static binary (download + SHA-256, same pattern as gitleaks)
# to create a managed CPython venv and install a pinned Semgrep wheel. Does not
# use the runner's system python3-venv / ensurepip.
#
# Platforms: linux x86_64 / aarch64 (CI), macOS arm64 (local).
set -euo pipefail

prefix=${1:-${RUNNER_TEMP:?RUNNER_TEMP unset}/semgrep}
SEMGREP_VERSION=${SEMGREP_VERSION:-1.185.0}
UV_VERSION=${UV_VERSION:-0.13.7}

os=$(uname -s)
arch=$(uname -m)
case "$os/$arch" in
  Linux/x86_64)
    uv_asset="uv-x86_64-unknown-linux-gnu.tar.gz"
    uv_sha="c5221ff41b7892bfc223543883600125f6a47fe845093e0f5bdff4f359196d83"
    wheel="semgrep-${SEMGREP_VERSION}-cp310.cp311.cp312.cp313.cp314.py310.py311.py312.py313.py314-none-manylinux_2_34_x86_64.whl"
    wheel_sha="0eb6aaadad5b957af96d1300487e10af1dc8016e8ef53072effb48cd4906c02b"
    ;;
  Linux/aarch64 | Linux/arm64)
    uv_asset="uv-aarch64-unknown-linux-gnu.tar.gz"
    uv_sha="71279f8d3c67241e807b9d8db872d1bf541579fb9f08b7d1eb1682196d1e57dc"
    wheel="semgrep-${SEMGREP_VERSION}-cp310.cp311.cp312.cp313.cp314.py310.py311.py312.py313.py314-none-manylinux_2_34_aarch64.whl"
    wheel_sha="8cffbaf80abb8e39abc6d7a86588dcf94b7ddc1f40e8e16e555a1116347be3ef"
    ;;
  Darwin/arm64)
    uv_asset="uv-aarch64-apple-darwin.tar.gz"
    uv_sha="81b811b57e4624df7ed3aac148e0359100d9962f3d9dce00aec533dc2e086731"
    wheel="semgrep-${SEMGREP_VERSION}-cp310.cp311.cp312.cp313.cp314.py310.py311.py312.py313.py314-none-macosx_11_0_arm64.whl"
    wheel_sha="d54c7dc22f6f360e0f9f850b1ecdfe00ec755600f9cf2ec6be3928b42818f1b4"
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

api="https://pypi.org/pypi/semgrep/${SEMGREP_VERSION}/json"
resolved=$(
  "$venv/bin/python" - "$api" "$wheel" <<'PY'
import json, sys, urllib.request
api, want = sys.argv[1], sys.argv[2]
data = json.load(urllib.request.urlopen(api, timeout=30))
for item in data["urls"]:
    if item["filename"] == want:
        print(item["url"])
        print(item["digests"]["sha256"])
        break
else:
    raise SystemExit(f"wheel not found on PyPI: {want}")
PY
)
url=$(printf '%s\n' "$resolved" | sed -n '1p')
expected=$(printf '%s\n' "$resolved" | sed -n '2p')
if [ "$expected" != "$wheel_sha" ]; then
  echo "PyPI sha256 for ${wheel} is ${expected}, expected ${wheel_sha}" >&2
  exit 1
fi

# Resume partial transfers on a slow connection. Verify the entire wheel afterwards.
for attempt in 1 2 3 4 5; do
  if curl -fsSL --continue-at - --connect-timeout 15 --max-time 300 \
    --speed-limit 1024 --speed-time 30 "$url" -o "$tmp/$wheel"; then
    break
  fi
  if [ "$attempt" -eq 5 ]; then
    echo "could not download the pinned Semgrep wheel" >&2
    exit 1
  fi
  sleep "$attempt"
done
checksum "$tmp/$wheel" "$wheel_sha"

echo "installing verified Semgrep ${SEMGREP_VERSION}" >&2
"$uv" pip install --python "$venv/bin/python" --no-cache "$tmp/$wheel" >&2
"$venv/bin/semgrep" --version >&2
echo "$venv/bin"

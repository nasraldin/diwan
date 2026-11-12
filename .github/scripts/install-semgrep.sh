#!/usr/bin/env bash
# Installs pinned Semgrep (OSS CLI) into a venv under $1 (or
# $RUNNER_TEMP/semgrep-venv) and prints the directory that holds `semgrep` on
# PATH. Verifies the platform wheel SHA-256 from PyPI before pip installs it.
# Platforms: linux x86_64 / aarch64 (CI), macOS arm64 (local). Needs python3.
set -euo pipefail

venv=${1:-${RUNNER_TEMP:?RUNNER_TEMP unset}/semgrep-venv}
SEMGREP_VERSION=${SEMGREP_VERSION:-1.185.0}

os=$(uname -s)
arch=$(uname -m)
case "$os/$arch" in
  Linux/x86_64)
    wheel="semgrep-${SEMGREP_VERSION}-cp310.cp311.cp312.cp313.cp314.py310.py311.py312.py313.py314-none-manylinux_2_34_x86_64.whl"
    sha="0eb6aaadad5b957af96d1300487e10af1dc8016e8ef53072effb48cd4906c02b"
    ;;
  Linux/aarch64 | Linux/arm64)
    wheel="semgrep-${SEMGREP_VERSION}-cp310.cp311.cp312.cp313.cp314.py310.py311.py312.py313.py314-none-manylinux_2_34_aarch64.whl"
    sha="8cffbaf80abb8e39abc6d7a86588dcf94b7ddc1f40e8e16e555a1116347be3ef"
    ;;
  Darwin/arm64)
    wheel="semgrep-${SEMGREP_VERSION}-cp310.cp311.cp312.cp313.cp314.py310.py311.py312.py313.py314-none-macosx_11_0_arm64.whl"
    sha="d54c7dc22f6f360e0f9f850b1ecdfe00ec755600f9cf2ec6be3928b42818f1b4"
    ;;
  *)
    echo "unsupported platform for pinned Semgrep: $os/$arch" >&2
    exit 1
    ;;
esac

if ! command -v python3 >/dev/null; then
  echo "python3 is required to install Semgrep" >&2
  exit 1
fi

tmp=${RUNNER_TEMP:-$(mktemp -d)}
api="https://pypi.org/pypi/semgrep/${SEMGREP_VERSION}/json"
resolved=$(python3 - "$api" "$wheel" <<'PY'
import json, sys, urllib.request
api, want = sys.argv[1], sys.argv[2]
data = json.load(urllib.request.urlopen(api))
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
if [ "$expected" != "$sha" ]; then
  echo "PyPI sha256 for ${wheel} is ${expected}, expected ${sha}" >&2
  exit 1
fi

curl -fsSL "$url" -o "$tmp/$wheel"
# Status on stderr so callers are not forced to capture stdout. macOS: shasum.
if command -v sha256sum >/dev/null; then
  echo "${sha}  ${tmp}/${wheel}" | sha256sum -c - >&2
else
  echo "${sha}  ${tmp}/${wheel}" | shasum -a 256 -c - >&2
fi

echo "creating venv at $venv" >&2
if ! python3 -m venv "$venv"; then
  echo "error: python3 -m venv failed (is the python3-venv package installed?)" >&2
  exit 1
fi
# Install the verified wheel; pip resolves runtime deps from PyPI (not individually
# checksummed here — Semgrep has no single static binary release like gitleaks).
"$venv/bin/pip" install --disable-pip-version-check --no-cache-dir "$tmp/$wheel" >&2
"$venv/bin/semgrep" --version >&2
# Optional: last line remains the bin dir for scripts that still capture stdout.
echo "$venv/bin"

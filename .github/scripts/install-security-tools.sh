#!/usr/bin/env bash
# Downloads pinned security CLIs into $1 (or $RUNNER_TEMP/security-bin) and prints
# that directory. Versions and SHA-256 digests match the security job in ci.yml.
# Arch: linux x86_64 / aarch64 only (self-hosted runners, docs/16 §8).
set -euo pipefail

bin=${1:-${RUNNER_TEMP:?RUNNER_TEMP unset}/security-bin}
mkdir -p "$bin"

GITLEAKS_VERSION=${GITLEAKS_VERSION:-8.30.1}
OSV_SCANNER_VERSION=${OSV_SCANNER_VERSION:-2.7.1}
ACTIONLINT_VERSION=${ACTIONLINT_VERSION:-1.7.12}
ZIZMOR_VERSION=${ZIZMOR_VERSION:-1.32.0}
SHELLCHECK_VERSION=${SHELLCHECK_VERSION:-0.11.0}
HADOLINT_VERSION=${HADOLINT_VERSION:-2.15.1}

arch=$(uname -m)
case "$arch" in
  x86_64)
    gitleaks_asset="gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz"
    gitleaks_sha="551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb"
    osv_asset="osv-scanner_linux_amd64"
    osv_sha="fb7dab19a8bd9bbe5c3189f09d4b7ee1820c9553a23bac202648a56efd2f6ee8"
    actionlint_asset="actionlint_${ACTIONLINT_VERSION}_linux_amd64.tar.gz"
    actionlint_sha="8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8"
    zizmor_asset="zizmor-x86_64-unknown-linux-gnu.tar.gz"
    zizmor_sha="bb110cc765eca9cd7efb2e284a956be5974c60027b0970f16397d86208a9957b"
    shellcheck_asset="shellcheck-v${SHELLCHECK_VERSION}.linux.x86_64.tar.gz"
    shellcheck_sha="b7af85e41cc99489dcc21d66c6d5f3685138f06d34651e6d34b42ec6d54fe6f6"
    hadolint_asset="hadolint-linux-x86_64"
    hadolint_sha="c7187db94eeeeca956519a6af171adc31453941a1e777961f6e680f697c8c507"
    ;;
  aarch64 | arm64)
    gitleaks_asset="gitleaks_${GITLEAKS_VERSION}_linux_arm64.tar.gz"
    gitleaks_sha="e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080"
    osv_asset="osv-scanner_linux_arm64"
    osv_sha="983d22fbad9724514e3fcc6acc83b5fa64c5ffa6b0d9f510028f22c1b223ff81"
    actionlint_asset="actionlint_${ACTIONLINT_VERSION}_linux_arm64.tar.gz"
    actionlint_sha="325e971b6ba9bfa504672e29be93c24981eeb1c07576d730e9f7c8805afff0c6"
    zizmor_asset="zizmor-aarch64-unknown-linux-gnu.tar.gz"
    zizmor_sha="cb152b207f815116d7fa1c1ee4614f61578803351395052908095e79adfd9fd0"
    shellcheck_asset="shellcheck-v${SHELLCHECK_VERSION}.linux.aarch64.tar.gz"
    shellcheck_sha="68a8133197a50beb8803f8d42f9908d1af1c5540d4bb05fdfca8c1fa47decefc"
    hadolint_asset="hadolint-linux-arm64"
    hadolint_sha="f6198ef8090f404dbb771abfee086eb8c48ac177f30da7fd3510aca35b344b5d"
    ;;
  *)
    echo "unsupported runner arch: $arch" >&2
    exit 1
    ;;
esac

tmp=${RUNNER_TEMP:-$(mktemp -d)}
download() {
  local url=$1 out=$2 sha=$3
  # Release assets are immutable. Retry interrupted downloads before checking their digest.
  curl -fsSL --retry 3 --retry-all-errors --retry-max-time 180 \
    --connect-timeout 15 --max-time 120 "$url" -o "$out"
  # Status goes to stderr so command substitution captures only the final bin path.
  echo "${sha}  ${out}" | sha256sum -c - >&2
}

download \
  "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/${gitleaks_asset}" \
  "$tmp/$gitleaks_asset" "$gitleaks_sha"
tar -xzf "$tmp/$gitleaks_asset" -C "$bin" gitleaks

download \
  "https://github.com/google/osv-scanner/releases/download/v${OSV_SCANNER_VERSION}/${osv_asset}" \
  "$bin/osv-scanner" "$osv_sha"
chmod +x "$bin/osv-scanner"

download \
  "https://github.com/rhysd/actionlint/releases/download/v${ACTIONLINT_VERSION}/${actionlint_asset}" \
  "$tmp/$actionlint_asset" "$actionlint_sha"
tar -xzf "$tmp/$actionlint_asset" -C "$bin" actionlint

download \
  "https://github.com/zizmorcore/zizmor/releases/download/v${ZIZMOR_VERSION}/${zizmor_asset}" \
  "$tmp/$zizmor_asset" "$zizmor_sha"
tar -xzf "$tmp/$zizmor_asset" -C "$bin" zizmor

download \
  "https://github.com/koalaman/shellcheck/releases/download/v${SHELLCHECK_VERSION}/${shellcheck_asset}" \
  "$tmp/$shellcheck_asset" "$shellcheck_sha"
tar -xzf "$tmp/$shellcheck_asset" -C "$tmp"
cp "$tmp/shellcheck-v${SHELLCHECK_VERSION}/shellcheck" "$bin/shellcheck"
chmod +x "$bin/shellcheck"

download \
  "https://github.com/hadolint/hadolint/releases/download/v${HADOLINT_VERSION}/${hadolint_asset}" \
  "$bin/hadolint" "$hadolint_sha"
chmod +x "$bin/hadolint"

echo "$bin"

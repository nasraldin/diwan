#!/usr/bin/env bash
# Run as root in the Ubuntu or Fedora CI guest. Binaries match the repository's toolchain pins.
set -euo pipefail

node_version=26.13.0
node_sha=d28a96af6c38596f6d9d97c0ee531c13d238d757742387d1928de822d959e997
go_version=1.27.4
go_sha=7226736c2339719cda28fbf3a54d71aa63bcefe376e98cef00034268dab24840
pnpm_version=12.21.0
runner_version=2.338.2
runner_sha=baebf204307bac6193480852732f0aba2ae97b6c5597c244f4d5558390147c40

cache=/opt/hostedtoolcache
runner_home=/home/ci/actions-runner
work=$(mktemp -d)
archive="$work/archive"
fetch() {
  curl --fail --location --silent --show-error --retry 3 "$1" --output "$archive"
  printf '%s  %s\n' "$2" "$archive" | sha256sum --check
}

install -d -o ci -g ci "$cache/node/$node_version/x64" "$cache/go/$go_version/x64" "$runner_home"
fetch "https://nodejs.org/dist/v$node_version/node-v$node_version-linux-x64.tar.xz" "$node_sha"
tar -xJf "$archive" --strip-components=1 -C "$cache/node/$node_version/x64"
touch "$cache/node/$node_version/x64.complete"

fetch "https://go.dev/dl/go$go_version.linux-amd64.tar.gz" "$go_sha"
tar -xzf "$archive" --strip-components=1 -C "$cache/go/$go_version/x64"
touch "$cache/go/$go_version/x64.complete"

if [[ ! -x "$runner_home/config.sh" ]]; then
  fetch "https://github.com/actions/runner/releases/download/v$runner_version/actions-runner-linux-x64-$runner_version.tar.gz" "$runner_sha"
  tar -xzf "$archive" -C "$runner_home"
  chown -R ci:ci "$runner_home"
fi

node_bin="$cache/node/$node_version/x64/bin"
"$node_bin/node" --version
"$cache/go/$go_version/x64/bin/go" version
PATH="$node_bin:$PATH" "$node_bin/npm" install --prefix /opt/ci-tools "pnpm@$pnpm_version" --no-audit --no-fund
ln -sfn "$node_bin/node" /usr/local/bin/node
ln -sfn /opt/ci-tools/node_modules/.bin/pnpm /usr/local/bin/pnpm
ln -sfn "$cache/go/$go_version/x64/bin/go" /usr/local/bin/go
pnpm --version
chown -R ci:ci "$cache"
unlink "$archive"
rmdir "$work"

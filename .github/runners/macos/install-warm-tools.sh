#!/usr/bin/env bash
# Run in the dedicated macOS ARM64 runner guest as its desktop user.
set -euo pipefail

node_version=26.14.0
go_version=1.27.5
pnpm_version=12.28.0
cache="$HOME/ci-toolcache"
work=$(mktemp -d)
archive="$work/archive"

fetch() {
  curl --fail --location --silent --show-error --retry 3 "$1" --output "$archive"
  printf '%s  %s\n' "$2" "$archive" | shasum -a 256 -c
}

mkdir -p "$cache/node/$node_version/arm64" "$cache/go/$go_version/arm64" "$HOME/ci-tools/bin"
fetch "https://nodejs.org/dist/v$node_version/node-v$node_version-darwin-arm64.tar.xz" \
  57b68150e469154b550b3c7cc37311c53daeeb8517641d601e40c53e4c8ce26a
tar -xJf "$archive" --strip-components=1 -C "$cache/node/$node_version/arm64"
touch "$cache/node/$node_version/arm64.complete"
fetch "https://go.dev/dl/go$go_version.darwin-arm64.tar.gz" \
  fc3e42ad253316ca380b8c79650e5949a2070035240bcba14020400eef19d2b0
tar -xzf "$archive" --strip-components=1 -C "$cache/go/$go_version/arm64"
touch "$cache/go/$go_version/arm64.complete"
fetch "https://github.com/pnpm/pnpm/releases/download/v$pnpm_version/pnpm-darwin-arm64.tar.gz" \
  225ea13d30ad851f9a73ef71afb5b99e23516d6ec53ba53f1766d370ef0f3e1c
tar -xzf "$archive" -C "$HOME/ci-tools/bin" pnpm

export PATH="$cache/node/$node_version/arm64/bin:$cache/go/$go_version/arm64/bin:$HOME/ci-tools/bin:$PATH"
cat > "$HOME/actions-runner/start-warm.sh" <<START
#!/usr/bin/env bash
set -euo pipefail
export RUNNER_TOOL_CACHE="\$HOME/ci-toolcache"
export PATH="\$RUNNER_TOOL_CACHE/node/$node_version/arm64/bin:\$RUNNER_TOOL_CACHE/go/$go_version/arm64/bin:\$HOME/ci-tools/bin:/opt/homebrew/bin:\$PATH"
cd "\$HOME/actions-runner"
exec ./run.sh
START
chmod 0755 "$HOME/actions-runner/start-warm.sh"

sw_vers
xcodebuild -version
node --version
go version
"$HOME/ci-tools/bin/pnpm" --version
HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_UPGRADE=1 HOMEBREW_NO_INSTALL_CLEANUP=1 \
  /opt/homebrew/bin/brew install wimlib mtools
unlink "$archive"
rmdir "$work"

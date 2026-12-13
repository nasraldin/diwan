#!/usr/bin/env bash
# Linux integration test. Exercise the same command substitution as the release job.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export RUNNER_TEMP="$work/runner temp"
installer="$(dirname "$0")/install-release-tools.sh"
bin=$(bash "$installer")
if [[ "$bin" != "$RUNNER_TEMP/release-bin" ]]; then
  echo "Expected the installer to print only the release directory" >&2
  exit 1
fi
"$bin/gh" --version
"$bin/cosign" version
"$bin/syft" scan "file:$installer" -o "cyclonedx-json=$work/tools.cdx.json" -q
jq -e '.bomFormat == "CycloneDX" and .metadata.component.type == "file"' "$work/tools.cdx.json"

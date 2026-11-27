#!/usr/bin/env bash
# Regenerates the Moca Studio Swift client (packages/contracts/swift, product StudioAPI).
#
# 1. Emits packages/contracts/openapi/openapi.json from the Zod schemas.
# 2. Builds and tests the Swift package; swift-openapi-generator's build plugin turns
#    the OpenAPI document into Swift types and a client, and the tests decode sample
#    server JSON (with nulls) through them.
#
# Needs Node (see .nvmrc), pnpm and a Swift 6 toolchain (Xcode on macOS).
# Usage: pnpm --filter @repo/contracts swift
set -euo pipefail

contracts_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
swift_dir="${contracts_dir}/swift"

if ! command -v swift >/dev/null 2>&1; then
  echo "error: Swift toolchain not found. Install Xcode or a Swift 6 toolchain." >&2
  exit 1
fi

echo "==> Emitting OpenAPI document"
(cd "${contracts_dir}" && pnpm run openapi)

# The Swift target reads the document through a symlink, so there is one source file.
spec="${swift_dir}/Sources/StudioAPI/openapi.json"
if [[ ! -L "${spec}" ]] || ! cmp -s "${spec}" "${contracts_dir}/openapi/openapi.json"; then
  echo "error: ${spec} must be a symlink to ../../../openapi/openapi.json." >&2
  echo "       If git checked it out as a text file, enable symlinks (git config core.symlinks true) and check out again." >&2
  exit 1
fi

echo "==> Building StudioAPI with swift-openapi-generator and running its tests"
swift test --package-path "${swift_dir}"

echo "==> StudioAPI is up to date"

#!/usr/bin/env bash
# Regenerates the Diwan Swift client (packages/contracts/swift, product DiwanAPI).
#
# 1. Emits packages/contracts/openapi/openapi.json from the Zod schemas.
# 2. Builds and tests the Swift package; swift-openapi-generator's build plugin turns
#    the OpenAPI document into Swift types and a client, and the tests decode sample
#    server JSON (with nulls) through them.
#
# Needs Node (see .nvmrc), pnpm and a Swift 6 toolchain (Xcode on macOS).
# Usage: pnpm --filter @diwan/contracts swift
set -euo pipefail

contracts_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
swift_dir="${contracts_dir}/swift"

if ! command -v swift >/dev/null 2>&1; then
  echo "error: Swift toolchain not found. Install Xcode or a Swift 6 toolchain." >&2
  exit 1
fi

echo "==> Emitting OpenAPI document"
(cd "${contracts_dir}" && pnpm run openapi)

spec="${swift_dir}/Sources/DiwanAPI/openapi.json"
if [[ ! -s "${spec}" ]]; then
  echo "error: ${spec} is missing or empty; it should link to ../../../openapi/openapi.json." >&2
  exit 1
fi

echo "==> Building DiwanAPI with swift-openapi-generator and running its tests"
swift test --package-path "${swift_dir}"

echo "==> DiwanAPI is up to date"

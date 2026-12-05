#!/usr/bin/env bash
# Regenerates gen/go, ts/src/gen and swift/Sources/EventClient/Generated from proto/ with every
# plugin at a pinned version, and records the breaking-change baseline when asked (--baseline).
# `./generate.sh --check` fails if the committed code differs from what the schema generates.
set -euo pipefail
cd "$(dirname "$0")"

# Swift plugins: built from source at a pinned tag, checked against the tag's commit.
SWIFT_PROTOBUF_TAG=1.42.1
SWIFT_PROTOBUF_COMMIT=e4042831ebb4b6774a88d8c7fa75df6e1b25cd1b
CONNECT_SWIFT_TAG=1.2.3
CONNECT_SWIFT_COMMIT=ed56816fe90ab872566f09ed73e28ae078057e3d
TOOLS="$PWD/.tools"
BIN="$TOOLS/bin"
mkdir -p "$BIN"

swift_plugin() { # url tag commit product
  local name dir
  name=$(basename "$1" .git)
  dir="$TOOLS/src/$name-$2"
  if [ ! -x "$BIN/$4" ]; then
    rm -rf "$dir"
    git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$2" "$1" "$dir"
    if [ "$(git -C "$dir" rev-parse HEAD)" != "$3" ]; then
      echo "generate: $1 tag $2 is not commit $3" >&2
      exit 1
    fi
    swift build --quiet -c release --package-path "$dir" --product "$4"
    cp "$(swift build -c release --package-path "$dir" --show-bin-path)/$4" "$BIN/$4"
  fi
}
swift_plugin https://github.com/apple/swift-protobuf.git "$SWIFT_PROTOBUF_TAG" "$SWIFT_PROTOBUF_COMMIT" protoc-gen-swift
swift_plugin https://github.com/connectrpc/connect-swift.git "$CONNECT_SWIFT_TAG" "$CONNECT_SWIFT_COMMIT" protoc-gen-connect-swift

# Go plugins: the tool versions in go.mod. TypeScript plugin: ts/package.json.
GOBIN="$BIN" go install google.golang.org/protobuf/cmd/protoc-gen-go connectrpc.com/connect/v2/cmd/protoc-gen-connect-go
(cd ts && pnpm install --frozen-lockfile --silent)
export PATH="$BIN:$PWD/ts/node_modules/.bin:$PATH"

go tool buf lint
go tool buf generate
if [ "${1:-}" = "--check" ]; then
  # The committed generated code must be exactly what the schema generates.
  if [ -n "$(git status --porcelain -- gen ts/src/gen swift/Sources/EventClient/Generated)" ]; then
    git status --short -- gen ts/src/gen swift/Sources/EventClient/Generated >&2
    echo "generate: the generated code is stale; run ./generate.sh and commit it" >&2
    exit 1
  fi
  echo "generate: generated code is current"
  exit 0
fi
if [ "${1:-}" = "--baseline" ]; then
  mkdir -p baseline
  go tool buf build -o baseline/events.binpb
fi
echo "generate: done"

# node/ — the Go node

The rules for every agent are in the root [`AGENTS.md`](../AGENTS.md); read it first. This file only adds what is particular to this folder.

- [ADR-0062](../docs/adr/0062-clean-cutover.md) limits this Go node to current production roles and retirement. No new engine, second backend, permissive decoders or dependency replacements. Run channel, outbox, permission and activation tests when changing a boundary.
- Go is pinned in [`.go-version`](../.go-version). `pnpm check:go` builds for macOS, Linux and Windows on x64 and arm64, lints with [`.golangci.yml`](.golangci.yml), runs the tests with the race detector and checks known vulnerabilities; `pnpm verify` runs it.
- The Go rules are in [docs/16 §3, §5 and §6](../docs/16-conventions.md#3-code).
- No name in this folder contains the product name ([ADR-0022](../docs/adr/0022-product-name-in-one-place.md)).

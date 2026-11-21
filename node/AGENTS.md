# node/ — the Go node

The rules for every agent are in the root [`AGENTS.md`](../AGENTS.md); read it first. This file only adds what is particular to this folder.

- This is the node of [ADR-0023](../docs/adr/0023-headless-node.md) and [ADR-0024](../docs/adr/0024-go-for-the-node.md): one Go program with the server, runner and command-line roles. Work here only in a task of the [migration plan](../docs/superpowers/plans/2026-11-21-go-node-migration.md); its *Repository layout* says which package holds what.
- Go is pinned in [`.go-version`](../.go-version). `pnpm check:go` builds for macOS, Linux and Windows on x64 and arm64, lints with [`.golangci.yml`](.golangci.yml), runs the tests with the race detector and checks known vulnerabilities; `pnpm verify` runs it.
- The Go rules are in [docs/16 §3, §5 and §6](../docs/16-conventions.md#3-code).
- No name in this folder contains the product name ([ADR-0022](../docs/adr/0022-product-name-in-one-place.md)).

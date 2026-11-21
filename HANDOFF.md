# HANDOFF — DIW-952: Go toolchain, layout and checks

Branch `node/DIW-952-go-toolchain`. Plan: [migration plan, DIW-952](docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-952-go-toolchain-layout-and-checks). Approved by the owner on 22 November 2026, with DIW-949 to DIW-951.

## Done

- Go 1.27.4 pinned in `.go-version`; `node/go.mod` (module `node`, language `go 1.27`).
- The layout: `node/cmd/appnode` (prints its version; anything else prints the usage and exits 2), one package comment per `node/internal/<area>`, `proto/`, and an `AGENTS.md` in `node/` and `proto/` that links the root rules.
- `pnpm check:go` (`scripts/go/check.mjs`): the pinned Go (`GOTOOLCHAIN=local`), build, a build of every program for darwin, linux and windows on amd64 and arm64, golangci-lint 2.15.0 with `node/.golangci.yml`, `go test -race`, govulncheck 1.10.0. The tools run with `go run module@version`, so the checksum database checks them and nothing else pins them.
- `scripts/go/check.test.mjs` in `pnpm test:tools`: a stand-in Go fails at *Go version*; the lint fixture fails at *lint*; the failing-test fixture fails at *tests*; a module written at run time that calls `golang.org/x/text/language.Parse` at v0.3.5 fails at *known vulnerabilities* (GO-2021-0113).
- `pnpm verify` runs `pnpm check:go`; CI's verify job sets up Go from `.go-version` (`actions/setup-go` v7.1.0, pinned by commit) before the tool tests and runs `pnpm check:go`.
- SonarQube scope includes `node/` and `_test.go`; the fixtures are excluded.
- Docs: docs/13 (stack row, layout, versions), docs/16 (Go code, tests, naming, CI), README, AGENTS.md §5 and §7, the plan's layout (program folder decided), docs/15 statuses.

## Decisions

- The program folder is `node/cmd/appnode`, not `node/cmd/node`: `go install` of a program named `node` would shadow Node.js. The command people type comes from the brand configuration at packaging (ADR-0022).
- The tools run through `go run module@version` rather than downloaded binaries with checksum lists: one mechanism on every system, verified by the Go checksum database.
- No Turborepo task for Go: the Go check is quick and runs on every change, because a dependency can gain a vulnerability without any change here.
- `packages/api-client` is left to DIW-953, which generates the first client.

## Evidence so far (this session)

- With Go 1.27.4 built from source: `go build`, `go vet`, `gofmt -l` (clean), `go test -race` (2 tests pass) and the six cross-builds pass in `node/`.
- `node --test scripts/go/check.test.mjs`: the offline cases pass (version message, targets, the stand-in Go).
- Not run here: the lint and vulnerability steps, and the three fixture cases that need them. This session cannot reach the Go module proxy (`proxy.golang.org` is not allowed by its network policy). CI runs them.
- Not run here: `pnpm verify` as a whole (Node 26.13 is not available in this session).

## Next

1. Push, read the CI verify job, fix anything at its cause.
2. SonarQube on the branch.
3. Remove this file in a final commit before merge.

## Open questions

- None.

# HANDOFF — dependency sweep to latest (23 November 2026)

Branch: `chore/deps-latest-2026-11-23`, cut from `main` at `1bd0b6a`.

## What this PR does

Raises every dependency that can move today to its latest release, in one sweep, and aligns the code with the toolchain changes that arrive with them.

## Upgraded

JavaScript (pnpm catalog, all exact versions):

| Package | From | To |
| --- | --- | --- |
| embedded-postgres | 18.6.0-beta.19 | 18.7.0-beta.19 |
| eslint | 10.14.0 | 10.15.0 |
| intl-messageformat | 12.1.5 | 12.2.0 |
| prettier | 3.9.10 | 3.10.1 |
| typescript-eslint | 8.72.1 | 8.73.0 |
| pnpm (packageManager) | 12.18.0 | 12.21.0 |

Go (`node/go.mod`):

| Module | From | To |
| --- | --- | --- |
| github.com/fxamacker/cbor/v2 | v2.9.4 | v2.10.0 |
| google.golang.org/grpc | v1.83.2 | v1.85.0 |

Prettier 3.10 reformats two files (`apps/desktop/e2e/first-run.e2e.test.ts`, `packages/i18n/src/validate.test.ts`); the reformat is included.

## Deliberately not upgraded

- `typescript` in the `lint` catalog stays 6.0.3: typescript-eslint loads the classic compiler API, which TypeScript 7 no longer ships (see `renovate.json` and the catalog comment). Build and typecheck already run TypeScript 7.0.2.
- `go.temporal.io/sdk`/`api` stay at v1.50.0/v1.63.5: the next SDK needs api v1.64.3, but `go.temporal.io/server` v1.32.2 (the latest stable release) is built against api v1.63.x and fails to compile against v1.64.3 (`missing method DescribeNamespaceRestore`). Rechecked against the newest server RC (`v1.33.0-169.0-rc.20261121112244`) — still on api v1.63.x. Bump server, sdk and api together when server v1.33.0 ships.
- The otel module family stays at v1.45.0 and `otelgrpc` at v0.68.0: otel v1.47.0 forces `otel/log` v1.47.0, whose stable log API removes `log.KeyValue`/`log.String` that `go.temporal.io/server@v1.32.2` `common/wideevents` uses (PRs #95 and #96 document this in detail). Same blocker as the security PRs.

## Code alignment

- `@typescript-eslint/no-unsafe-class-instance-assignment` (new in strictTypeChecked with typescript-eslint 8.73.0, no options) flags 16 sites: every drizzle `drizzle(pool, { schema })` database and transaction — the only construction path drizzle-orm offers — and the `WebSocket` parameter `@fastify/websocket` hands handlers. All findings are false positives against official library patterns; the rule is switched off in the shared config with a comment (`packages/eslint-config/index.js`), to re-enable when it learns to accept values whose declared type is the class.

## Evidence (what ran and passed, locally)

- `pnpm install` with frozen lockfile resolution; `pnpm check:governance`; `pnpm check:mermaid` (89 diagrams); `pnpm build` (13/13); `pnpm lint` (21/21); `pnpm typecheck` (20/20); `pnpm test` (21/21, desktop included).
- `pnpm check:go` — see the PR description for the run it cites (six cross builds, golangci-lint, race tests, govulncheck).
- Not run: `pnpm e2e` (needs the VM harness; CI runs it on macOS for this PR). `pnpm check:proto` — no schema or generation change in this PR, but it is part of `pnpm verify` in CI.

## CI note: the reconnect-test flake is not this PR

The first `verify` run failed in `TestSurvivesTheRunnerRestartingWhileTheServerIsDownEventsReplayFromDisk` (409 "Runner is not connected" at `reconnect_test.go:64`). Investigated: 5/5 local macOS runs and 2/2 clean Linux container runs of the full package pass with this PR's dependencies (`-race`), and the test passed in #124's own `verify` when it merged. It is a client-side-online vs server-side-registered race under runner load, filed as #133 with the diagnosis and the suggested fix; it belongs to the runner-role work (DIW-961), not to this dependency sweep.

## Next

- Merge with squash; remove this file first per docs/16 §2.
- When Temporal server v1.33.0 lands: bump server+sdk+api together, then re-land #95/#96 for the GHSA-q7gw-24fr-5p69 fix.

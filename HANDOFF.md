# HANDOFF: DIW-962 Runner: worktrees, hardened Git, scan and redaction

Branch `feat/DIW-962-git-scan` (PR #125), stacked on `feat/DIW-961-runner-role` (PR #124, open when this was written). Remove this file in the final pre-merge commit.

## Done

- `program.Run` takes `Dir` and `Env`.
- `redact`: `Redactor`, `SecretRegistry`, shared `redact.Value` (the connection uses it).
- `scan`: twelve probes, parallel, with timeouts; `appnode runner start` passes `scan.Scanner` as `daemon.Options.Scan`; the end-to-end test checks the tools in the runner row.
- `git`: `HardenedGit`, `RequireVersion`, `ReadOwnerDefaults`, `gittest` helpers.
- `home`: `PrepareWorktree`, `AssertSandbox`, `GitHome`, `MainClone`, `WorktreePath`.
- Semgrep Go rules `diwan.node-runner-no-raw-git` and `diwan.node-no-log-secret-field`.
- docs/15 row, plan outcome (with the TypeScript to Go map), CHANGELOG.

## Checks that ran

- `go test -race ./internal/runner/...` and `./cmd/...` (including the end-to-end tests against a real node and PostgreSQL).
- `node scripts/go/check.mjs`: Go version, build for every system, golangci-lint (0 issues), tests, govulncheck.
- `bash .github/scripts/run-semgrep.sh`: 0 findings; the two Go rules fire on a throwaway file (6 findings).
- `node scripts/governance/check.mjs`.

## Checks that did not run

- `pnpm verify` as a whole, `pnpm format:check`, `pnpm check:mermaid`: no `node_modules` in this worktree, and the session's package-resolution policy (JFrog routing not set up) says not to install packages directly. The change touches no TypeScript. Run `pnpm install && pnpm verify` before merge.
- SonarQube: not known to be configured for this repository; the code was written to the same bar (lint clean, no suppressions).
- Windows: the new tests use shell scripts and links, and skip there.

## Decisions

- `home.PrepareWorktree` takes its own `WorktreeSpec` so `home` does not import the hub.
- The version cache keys on path, real path, size and modification time; a pass is never kept for a shim, a refusal is never kept.
- Probes run with `TERM=dumb` and `CI=1` (the UK-spelling lint rejects `NO_COLOR` in a literal).
- `--show-scope -z` is parsed as NUL-separated pieces (Git 2.56). The TypeScript `parseSettings` splits scope on a tab; left alone, it is retired in DIW-977.

## Next

- DIW-963 and after: `runs.ts`, the checkpoint commit and the adapters. They are what call `Settings`, `RefuseFiltered` and `ReadOwnerDefaults` in production.
- DIW-961 gaps remain: Windows keychain, outbox size caps.
- If #124 merges first: `git rebase --onto main origin/feat/DIW-961-runner-role feat/DIW-962-git-scan`, then change the PR base to `main`.

## Open questions and known issues

- One full `go test -race ./...` through `scripts/go/check.mjs` failed once in `node/internal/auth` (`TestPeople/a_second_user_can_be_invited...`, "connection reset by peer" to the test PostgreSQL) with the host load average at 11 to 20 from other agents. The package passed alone and in a separate full run. This change does not touch it; it is not dismissed, so watch it in CI.
- The Semgrep Go rules cover literal `"git"` programs and literal slog keys only.

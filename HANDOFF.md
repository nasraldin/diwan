# HANDOFF — DIW-975

Branch `feat/DIW-975-desktop-node`. Pull request: https://github.com/nasraldin/diwan/pull/131. Keep this file until the final pre-merge commit (`chore(DIW-975): remove HANDOFF.md before merge`).

## Done

The desktop app installs or finds `appnode` on this machine and talks to it over the local socket. Quitting the app does not stop the node. `apps/desktop/src/control-plane` is removed. `appnode serve` mounts the HTTP routes the current desktop client already calls (auth, owner, workspaces, usage, events and the event stream, devices, runs) beside Connect. The package config compiles `appnode` into `Contents/Resources` and excludes PostgreSQL, Temporal, Node.js, `@diwan/server`, `embedded-postgres` and `pg`.

## Decisions

- The desktop keeps its session and stream code (DIW-976 moves them onto the generated client). No `@connectrpc/connect` in the desktop.
- This machine does not type a setup code. The local socket and loopback do not need one. "On my server" is unchanged.
- `DIWAN_DATA_DIR` (tests and e2e) sets `APPNODE_ROOT` to `<data>/node` so the install does not replace a person's own service. A packaged app uses the standard install paths.
- The published URL stays `http://127.0.0.1:<port>` so the e2e and the TypeScript runner can use `fetch`. The main process dials the socket.
- Dependencies `@diwan/server`, `embedded-postgres`, `pg` and `@types/pg` stay in `apps/desktop/package.json` so `pnpm-lock.yaml` still matches. The builder excludes them. Dropping them needs a lockfile update, which needs `pnpm install`.

## Tests

- Pass: `go test -count=1 -timeout 240s -run 'TestLocalSocket|TestCodeNeeded|TestCreateOwnerOverHTTP|TestFirstRun' ./internal/api/`
- Pass: `go test -count=1 -timeout 180s ./internal/supervisor/service/ ./internal/auth/nodekey/`
- Pass: `go test -c -o /dev/null ./cmd/appnode`
- Pass: `apps/desktop` vitest, 418 passed, 12 skipped, 1 file skipped (9.2s). Includes `src/node/local-node.test.ts`, `socket.test.ts`, `connection.test.ts`.
- Pass: `node --test scripts/e2e/*.test.mjs`, 41 passed.
- `tsc -p apps/desktop/tsconfig.json`: the desktop sources report no errors. The only errors are `apps/runner/test/fake-adapter.ts` missing `@diwan/adapters` and `@diwan/contracts`, because this worktree has no `pnpm install`. Renderer `tsc` passed.
- Not run: `pnpm verify`, `pnpm install`, the full `go test ./internal/api`, desktop e2e on macOS, Linux and Windows, a packaged build, Sonar (not confirmed configured).

## Not done / out of scope

- DIW-976: generated client; session and stream stay in the main process.
- DIW-1014 and the control-plane cases in DIW-1011: the embedded control plane they describe is gone. Not reworked here.
- `serve` does not start the runner daemon. The desktop e2e still enrols the TypeScript runner on the loopback port.
- The event stream does not send WebSocket close codes 4401 or 4423. The desktop stops its own stream on sign-out.
- An existing `appnode` install without `rpId` will not do passkeys until it is installed again. This change does not stop a running node to rewrite its config.
- The first `appnode serve` downloads PostgreSQL. e2e waits are 300s for ready and 900s for the vitest e2e timeout.
- Guest Go tarballs are not checked against a pinned checksum. CI `setup-go` verifies `.go-version`.
- JFrog: `jf` is not installed, so this branch did not run `pnpm install` or edit the lockfile.

## Next

CI on the PR: desktop e2e (macOS and Linux) and the Linux and Windows package builds, now with Go installed. If the first `serve` is slower than the new waits, raise them from the log, not by skipping the test.

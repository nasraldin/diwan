# HANDOFF — DIW-974

Branch: `feat/DIW-974-compose` in `/Users/nasr/Sources/diwan-974-compose`. Base: `origin/main` at `698868c`. Do not remove this file until the final pre-merge commit.

## Done

- Compose still has the DIW-115 topology (Postgres, Temporal, backup, restore, secrets). The `server` service builds `diwan-server` from `deploy/server/Dockerfile`, which compiles `node/cmd/appnode` (Go 1.27.4, `CGO_ENABLED=0`) onto `debian:trixie-slim` and runs as uid 10001.
- The entrypoint still builds `DATABASE_URL` from the password file (`sslmode=disable` on the internal network) and execs `appnode serve --external`. That mode does not start embedded Postgres and does not set `TEMPORAL_ADDRESS`.
- While there is no owner, stderr gets `diwan-server: setup code XXXX-XXXX-XXXX (valid until …)` after the port is open. A database error that repeats the URL, the password or the secret key is replaced before it reaches stderr.
- Compose turns on the desktop JSON routes (`GET /v1/auth/status`, `POST /v1/owner`, `POST /v1/auth/sign-in/recovery-code`). They call `auth.Service`. The installed `serve` path does not set `ContractRoutes`. DIW-976 removes them.
- Publish refusal in `deploy/secrets/secrets.sh` is unchanged. The API is still published as `${DIWAN_PUBLISH_ADDRESS:-127.0.0.1}:${DIWAN_PUBLISH_PORT:-4310}:4310`.
- Image health check is `appnode healthcheck`: it dials `127.0.0.1` and `DIWAN_PORT` (default 4310) and accepts only HTTP 200 from `GET /v1/health`. The request URL is fixed; the port is not copied into a URL string.

## Evidence already run

- `go test -race -count=1 -timeout 10m -run 'TestContractRoutesMatchTheDesktopClient|TestALoopbackOnlyServerDoesNotAskLoopbackForTheSetupCode' ./internal/api/` — passed.
- `go test -race -count=1 -timeout 180s -run 'TestExternalServe|TestHealthcheck' ./cmd/appnode/` — passed.
- `pnpm --filter @diwan/desktop exec vitest run src/server-connection/compose.static.test.ts` — 13 passed.
- `DIWAN_COMPOSE_TEST=1 pnpm --filter @diwan/desktop exec vitest run src/server-connection/compose.integration.test.ts` — 12 passed (23 November 2026, about 275s), then again after the health-check change (12 passed, about 212s). Docker 29.9.2. The suite builds its own tag and removes it.
- `gofmt -l` on the changed Go files was empty. `go vet ./cmd/appnode/ ./internal/api/` was clean. `shellcheck -S warning deploy/server/entrypoint.sh` was clean. `golangci-lint` on `./cmd/appnode/` and `./internal/api/` reported 0 issues after the health check was changed to dial `127.0.0.1` with a fixed request URL (gosec G704).
- `pnpm verify` passed on 23 November 2026 (format, governance, Mermaid, tool tests, `pnpm check:go` including race tests and govulncheck, `pnpm check:proto`, then build, lint, typecheck and test). One earlier `pnpm check:go` failed only in `TestFirstRunOverTheAPI/weak_and_breached_passwords_are_refused_with_i18n_keys`: the throwaway PostgreSQL reset the connection (`127.0.0.1`, about 120s) while every package ran at once. That is the failure recorded as DIW-1011. The API package then passed alone (`go test -race ./internal/api/`, 118s) and the next full `pnpm verify` passed. Desktop's Compose integration file is skipped unless `DIWAN_COMPOSE_TEST=1`; that opt-in run is the one above.

## Next

- Open the pull request against `main`. Do not merge. A second commit adds the pull request link to the Unreleased changelog line and the PR number to the DIW-974 row in `docs/15-roadmap-and-tasks.md`.
- Leave this file on the branch. The last commit before merge removes it (`chore(DIW-974): remove HANDOFF.md before merge`).

## Decisions

- Keep the image name `diwan-server`. The desktop integration suite and Compose publish line already use it.
- Keep a small JSON adapter for the three desktop routes instead of rewriting the DIW-115 client onto Connect. DIW-976 is the client change.
- `serve --external` is the Compose entry. Installed-service `serve --config` is unchanged and still loopback-only.
- No CI workflow edits. The release workflow already has `build-node` from DIW-970; Compose builds the image from this Dockerfile.

## Open

- SonarQube: `SONAR_TOKEN` and `SONAR_HOST_URL` are set in the environment, and `sonar-scanner` is installed, but `SONAR_PROJECT_KEY` is unset (the properties file does not store it; CI skips the job until the variable is set). No local scan was run. Say that in the pull request.
- `golangci-lint` and `govulncheck` run inside `pnpm check:go` via `go run` of pinned modules. If that fetch is blocked, record it; do not skip the failure.
- The desktop embedded control plane is still the TypeScript server until DIW-975. Temporal in Compose stays a separate service.
- JFrog package routing was not ready (`jf` not installed). The Go image build already downloaded modules and base images so the image can run. `pnpm install` in this worktree was `--offline --frozen-lockfile`.

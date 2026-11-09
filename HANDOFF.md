# HANDOFF — DIW-115 Server deploy

Branch `diwan/DIW-115-server-deploy`. AC (docs/15): one command up; nightly pg_dump; desktop can
connect to it (A2 "On my server"). Merged origin/main at 2985faa (DIW-108 runner, migration
0003_runners).

## Done
- `deploy/docker-compose.yaml`: `secrets` (one-shot), `postgres` 18.6, `temporal-schema`
  (one-shot, admin-tools 1.32.2), `temporal` (temporalio/server 1.32.2, Postgres persistence),
  `temporal-namespace` (one-shot), `server` (built from `deploy/server/Dockerfile`), `backup`,
  optional `temporal-ui` (profile `ui`). All images pinned by version + digest.
- Hardening: read-only root FS, `cap_drop: ALL`, `no-new-privileges` on long-running services;
  server uid 10001; Postgres/Temporal on an `internal` network, unpublished; API published on
  `127.0.0.1:4310` by default.
- Secrets: generated files in the `secrets` volume, per-consumer ownership; read into process env
  by `deploy/server/entrypoint.sh` and `deploy/temporal/server.sh`; never in compose/inspect/logs
  (tested). `import-secret-key` for a fresh stack.
- Backups: `deploy/backup/backup.sh` (nightly at `DIWAN_BACKUP_AT`/`TZ`, first set at start,
  retention by count, verified + atomic sets, `sums`, `export`, healthcheck < 26 h, hourly retry);
  `deploy/backup/restore.sh` (checks, refuses with writers connected, optional
  `--expect-sha256`, pre-restore set, superuser only for DROP/CREATE DATABASE, `pg_restore`
  connected **as the owner role**).
- Desktop A2 contract: `apps/desktop/src/server-connection/server-connection.ts` —
  `serverUrl` (reuses `resolveServerUrl` from `@diwan/runner`, ADR-0015 rule), `callRoute`
  (contract-driven fetch), `checkServer`, `createOwner`; typed `ServerConnectionError`.
- Docs: `deploy/README.md` (operator guide incl. Tailscale A/B, backups, restore, key), docs/03 §5,
  docs/13 §2, docs/17 A2, `.env.example` deploy section.

## Verification
- Unit: `server-connection.test.ts` 14/14.
- Integration (`DIWAN_COMPOSE_TEST=1`, real Docker 29.9.2 / Compose 5.7.0):
  `compose.integration.test.ts` — one-command up, desktop connect + createOwner with setup code,
  schedule/retention, backup → fresh stack → restore with exact row counts + recovery-code sign-in
  + Temporal workflow still Running, crafted-dump privilege test.
- Mutation check: restoring as superuser with `--role` makes the crafted-dump test fail
  (`expected '1' to be '0'`: role `evil` created). Restored code passes.

## Review fixes (fresh-context review, all applied)
- backup.sh: every step after the dumps checked explicitly; nightly path runs `take` outside any
  `if`/`||` so `set -e` holds (`attempt`); prune only after a successful move.
- restore.sh holds the backup lock for the whole restore (pre-restore set via
  `DIWAN_BACKUP_LOCK_HELD`).
- `backup` no longer waits for the server's health (postgres + temporal-namespace only).
- `callRoute` applies the transport rule itself, so `createOwner` never sends a password or
  setup code to a refused URL (unit test).
- Body stall → `unreachable`; `EPROTO` → `tls_failed`; migration count read from the drizzle
  journal; Docker picks the test ports; secrets.sh removes a stale `.tmp`; docs state per-database
  consistency of nightly sets.
- New integration assertion: the service takes a set by itself at `DIWAN_BACKUP_AT`.
- Security review (coordinator): pg_restore connects as the owner role; `--expect-sha256`;
  crafted-dump test, mutation-checked.

## Independent review (coordinator, PR #30 @ 494c367) — all fixed
- R1 DST: `next_run` never parses a local time; `first_at` scans forward (hour steps while local
  time rises, then minutes): a skipped 02:30 runs at the first minute after the change, a doubled
  time once. Regression seen failing first (`date: invalid date '2026-03-08 02:30'`); test
  "schedules the nightly set at DIWAN_BACKUP_AT in TZ, across clock changes" (New York
  2026-03-07/08 and 2026-11-01, Berlin 2026-03-29 and 2026-10-25, Dubai, UTC).
- R2 catch-up at start (none / older than 26 h / missed night); test "catches up at start when
  the newest nightly set is too old, and stays healthy" (unhealthy before, healthy after).
- R3 restore `REVOKE CONNECT … FROM PUBLIC, <owner>` before the writer check and pre-restore set;
  reopened on any exit before the drop (test: after a refused restore, `diwan` connects again).
- R4 `**/.env*` / `!**/.env.example`. R5 pnpm as the standalone `@pnpm/exe.linux-<arch>` binary,
  sha512-verified in the Dockerfile (Node 26 has no corepack).
- R6 per-run image tag `diwan-server:it-<hex>`, removed in afterAll.
- R7 `@diwan/runner/transport` subpath; one transport check per `checkServer` (unit test counts
  one tailscaled call); `createOwner`/`callRoute` still re-validate before sending credentials.
- R8 README: systemd drop-in ordering Docker after tailscaled, option A preferred; the `secrets`
  step refuses `DIWAN_PUBLISH_ADDRESS=0.0.0.0`/`::` unless `DIWAN_PUBLISH_ALL_INTERFACES=yes` (test).
- R9 nightly vs labelled retention (`DIWAN_BACKUP_KEEP` / `DIWAN_BACKUP_KEEP_LABELLED`; `now`
  defaults to label `manual`; health and catch-up look at nightly sets only; test); upstream link
  → temporalio/temporal-server-operations/compose.

## Round-2 review (coordinator, @ 2c24e7e: approve + R10)
- R10: restore traps INT/TERM/HUP into `exit`, so its EXIT trap reopens the databases; for a
  SIGKILL, a new one-shot `db-access` step (`diwan-backup heal-access`, before temporal-schema
  and the server) re-grants CONNECT to the owner roles, waiting for the backup lock so it never
  touches a running restore; logged per database. README §5 recovery note.
  Tests: "opens the databases again when a restore is stopped by a signal (TERM)" (exit 143,
  CONNECT back) and "heals databases a killed restore left closed on the next up". Mutation:
  without the traps / with heal-access a no-op, both fail.
- Images: `diwan-server:dev` (my manual `docker build` in round 1) and `diwan-server:local` (built
  by my first manual `docker compose up`, and rebuilt by every suite run before R6) were removed
  by my own cleanup after round 1 (`docker image rm diwan-server:dev diwan-server:local`). If the
  reviewer's run had rebuilt `:local`, that removal took theirs too. Both are rebuilt from this
  branch now. The suite no longer touches either tag (R6).

## Follow-up proposals (owner decision; not in this PR)
- **CI workflow for the compose suite** (`.github/**` is outside DIW-115's scope). A non-required
  workflow, e.g. `.github/workflows/deploy.yml`, on `pull_request` with a path filter covering
  `deploy/**`, `apps/server/**`, `packages/contracts/**`, `apps/desktop/src/server-connection/**`,
  `apps/runner/src/transport.ts`, `pnpm-lock.yaml`, plus a weekly `schedule` to catch upstream
  image/tag drift. Ubuntu runner with Docker; steps: checkout, Node/pnpm as in ci.yml,
  `pnpm install --frozen-lockfile`, build desktop deps, then
  `DIWAN_COMPOSE_TEST=1 pnpm --filter @diwan/desktop exec vitest run src/server-connection/compose.integration.test.ts`.
  Estimated ~2.5 min of stack runs plus the image build and the ~2-minute scheduled-run wait.
- Move `resolveServerUrl` into a shared package if a third client (web, CLI) needs it.

## Decisions
- Secrets generated by a one-shot service (one command; per-file ownership impossible with
  non-Swarm `secrets: file:`). Cost if wrong: switch to file secrets + a setup step.
- Desktop URL rule = runner rule (import `@diwan/runner`), so clients and runners agree.
  Desktop now depends on `@diwan/contracts` and `@diwan/runner` (workspace packages, no new
  third-party deps).
- Temporal gRPC not published; server reaches it on the backend network; runners use the
  server's WebSocket (DIW-108).
- `NUM_HISTORY_SHARDS=4` (fixed at cluster creation). Namespace `default`, 30-day retention.
- No CI job in this PR (coordinator decision): see Follow-up proposals.
- Restore checks against an operator-kept SHA-256 (`--expect-sha256`) rather than signatures
  (no key management needed). Cost if wrong: add signing later.

## Open questions / owner-only
- Real tailnet check (`tailscale serve` https cert, MagicDNS Host) needs the owner's tailnet.
- i18n messages for `ServerConnectionError` codes belong to DIW-111 (screens).

## Next
- PR.

## Final state (coordinator, 2026-11-09)
- Review: r1 CHANGES REQUIRED (R1 DST, R2 catch-up + 7 minors) → r2 APPROVE (R1–R9) with R10 regression → r3 APPROVE at 786318f (R10 verified live: TERM reopen, SIGKILL heal, exact ACL, idempotent, waits for restore lock). Compose suite 11/11; pnpm verify --force 49/49.
- Follow-ups (non-blocking): R11 — `heal_access` should also `REVOKE ALL ON DATABASE <db> FROM PUBLIC` (idempotent) to cover a kill between CREATE DATABASE and REVOKE in restore.sh. Proposal for owner: non-required compose CI workflow (path filter deploy/**, apps/server/**, packages/contracts/**, apps/desktop/src/server-connection/**, apps/runner/src/transport.ts, pnpm-lock.yaml + weekly schedule).
- Owner-only: verify on a real tailnet (`tailscale serve` cert, MagicDNS Host header, systemd ordering on Linux).

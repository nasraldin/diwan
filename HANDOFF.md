# HANDOFF: DIW-115 Server deploy — realign with current docs

Branch `diwan/DIW-115-realign`, from `main` at `33c0599`. Remove this file in a final commit before merge (AGENTS.md §3).

## Plan

Input: the DIW-115 section of the Phase 1 re-audit (read-only). Each finding was confirmed in the tree before acting.

| Finding | Confirmed | Action |
|---|---|---|
| F1 Every `deploy/**` assertion is behind `DIWAN_COMPOSE_TEST=1`; nothing recorded on the current tree | Yes (`compose.integration.test.ts`, `describe.runIf`) | Run the gated suite on this branch against real Docker and record it; add an always-on static test `apps/desktop/src/server-connection/compose.static.test.ts` so `pnpm verify` checks `deploy/**` without Docker |
| F2 docs/03 §5 tree says the Compose server runs workers and notifications | Yes (the `server` service has no Temporal address or dependency) | Correct the tree in docs/03 §5 |
| F3 `DIWAN_BACKUP_MAX_AGE_HOURS` and `DIWAN_BACKUP_RETRY_SECONDS` are read by `backup.sh` but not passed through or documented | Yes | Pass both through in the `backup` service, validate them in `check_settings`, document in `deploy/README.md` and `.env.example` |
| Doc: traceability row | Yes | Say which checks always run and which are opt-in |

Static test (no Docker): every image pinned by version and digest; `postgres` and `temporal` publish no ports; every published port binds loopback by default; every long-running service carries the hardened settings and every one-shot the one-shot settings; every `${DIWAN_*}` the Compose file reads is listed in `.env.example`, and every variable `backup.sh` reads is passed by the `backup` service; every bind-mounted script exists and is executable.

Acceptance criteria → evidence:

- One command up — gated: "comes up with one command…", "refuses to publish the API on every interface…"; static test.
- Nightly pg_dump — gated: the four backup tests and the four restore tests.
- Desktop can connect (A2 "On my server") — `server-connection.test.ts` (always on); gated: "lets the desktop's A2 check connect and create the owner with the setup code".

## Decisions

- F3: pass the two variables through rather than declare them fixed. The script already supports them and the README's "26 hours" and "every hour" become the documented defaults. Cost if wrong: two optional settings to remove.
- The static test parses the Compose file with the `yaml` package only if `apps/desktop` already depends on it; otherwise it uses `docker compose config`-free text checks. No new dependency.

## Out of scope (recorded for the coordinator)

- A CI job that runs the gated Compose suite (`.github/**`).
- Server ↔ Temporal wiring in Compose (workers, `TEMPORAL_ADDRESS`): the workflow tasks.
- Observability, off-host backup target, upgrade recovery: DIW-744.
- minio/artifacts; the A2 screen itself (DIW-111).

## Done / Next

Plan only so far.

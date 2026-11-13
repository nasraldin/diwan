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
- The static test reads the Compose file as text: `apps/desktop` has no YAML parser and none is added. The file keeps one fixed layout, and the mutation check shows the reading is sound. Cost if wrong: a layout change breaks the test loudly, not silently.

## Out of scope (recorded for the coordinator)

- A CI job that runs the gated Compose suite (`.github/**`).
- Server ↔ Temporal wiring in Compose (workers, `TEMPORAL_ADDRESS`): the workflow tasks.
- Observability, off-host backup target, upgrade recovery: DIW-744.
- minio/artifacts; the A2 screen itself (DIW-111).

## Done

- F1: the opt-in suite was run on this branch against real Docker (Lima VM, Compose): **12 of 12 passed**, 248 s, on 12 November 2026 at the tree of commit `test(deploy): the backup age and retry settings reach the script through Compose`. It left no container, volume or image behind. A first run was spoiled by my own mutation check editing the Compose file while the stack started; it is not evidence and was repeated with nothing else touching `deploy/`.
- F1: `compose.static.test.ts` (12 tests, always on). Each of seven deliberately broken Compose variants (a setting not passed, a Postgres port published, an unpinned image, the API on every interface, an undocumented setting, a password as a value, `privileged`) fails the matching test.
- F3: both settings passed through, validated, documented; one opt-in test proves they reach the script through Compose and that bad values are refused.
- F2 and the traceability row corrected; `deploy/README.md` names both suites.
- docs/15: DIW-115 taken out of the grouped row and set to **Verified**, with the evidence and what is still owed for Done.

## Checks

- `pnpm format:check`: passed. `pnpm check:governance`: passed (191 Markdown files).
- `pnpm turbo run lint typecheck --filter=@diwan/desktop`: passed.
- `server-connection.test.ts` + `compose.static.test.ts`: 26 passed.
- `DIWAN_COMPOSE_TEST=1 … compose.integration.test.ts`: 12 passed.
- **Not run:** the rest of the desktop suite, including the e2e tests (they rewrite committed snapshots on macOS, DIW-751; this change touches no UI). CI runs the full `pnpm verify`. `shellcheck` is not installed here. The two Tailscale routes in `deploy/README.md` were not exercised.

## Open questions

None for the owner.

## Deep review (13 November 2026)

Main (with #58–#60) merged in. Two read-only audits (deploy/ against docs/03 §5, 14, 13 and the standards; the tests and the desktop connection code against the acceptance criteria), every finding checked in the code, then fixed:

- **Security:** the owner session and the event stream sent the password, setup code and tokens to the saved URL without checking the transport rule again; only A2 checked it. Both now check it before anything leaves (`OwnerSession.transportAllowed`, a tailnet verdict kept 30 s); while refused, nothing is sent and the server shows offline. Test: `session.test.ts` › "sends no password or setup code when the transport rule refuses the server now"; `event-stream.test.ts` › "sends no token while the transport rule refuses…".
- **Publish address:** only loopback or a Tailscale address unless `DIWAN_PUBLISH_ALL_INTERFACES=yes` (a LAN or public IP was accepted; docs/14 §2 says Tailscale only).
- **Backups:** an unknown `DIWAN_BACKUP_TZ` is refused (it ran at a UTC hour); restore requires `SHA256SUMS` to list every dump; a failed checksum is no longer hidden by a pipe; `export`/`sums` take only a set's name. `temporal-schema` shows the first error. Namespace and retention are constants (they were unpassed settings). The runtime image drops npm, npx, corepack, yarn. shellcheck clean at info level.
- **Tests:** the A2 integration test creates the owner through the app's `OwnerSession` (the unused `createOwner()` helper is gone); the static test fails on any Compose form it can't read (five broken variants each fail it); the nightly set's contents are verified; TZ and sums-coverage refusals are tested.
- **Copy:** `firstRun.server.error.not_ready` covers a database that is down, in English and Arabic.
- **Not changed, on purpose:** `deploy/backups` in the build ignore file stays (an operator can point `DIWAN_BACKUP_DIR` beside the Compose file)

Checks: `DIWAN_COMPOSE_TEST=1` suite 12/12 on real Docker (image rebuilt); full `pnpm verify` 49/49 (the first run hit a 10 s connect timeout in `vendor.test.ts`, untouched by this PR; it passed 3/3 alone and in the second full run); shellcheck clean. Screenshots discarded (DIW-751). Still owed for Done, as before: the two Tailscale routes were not exercised.

## Next

CI green, then this file is removed and the maintainer merges.

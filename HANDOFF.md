# HANDOFF · DIW-105 Server: Fastify, Postgres (Drizzle), events table, WebSocket

Branch: `diwan/DIW-105-server` · Size M · Row: [docs/15](docs/15-roadmap-and-tasks.md)

Acceptance criteria (docs/15):
1. Events streamed over WS.
2. Migrations run in Compose and embedded mode.
3. Request/response bodies validated with `@diwan/contracts`; responses use the public views (no `*Record`).

## Plan

### Dependencies (docs/13 names each for the server layer; exact pins in the pnpm catalog)
- `fastify` 5.12.8, `@fastify/websocket` 11.3.7 (API, realtime)
- `drizzle-orm` 0.45.4 + `pg` 8.23.1 (+ `@types/pg`), `drizzle-kit` 0.31.11 (dev, generates migrations)
- `pino` 10.4.0 (logging; Fastify's logger)
- `embedded-postgres` 18.6.0-beta.19 (dev, tests; same engine DIW-107 embeds; the package only publishes `-beta` tags)
- `ws` 8.22.1 + `@types/ws` (dev, WebSocket test client)
- No Zod type-provider plugin: a ~60-line validator/serializer compiler in `apps/server/src/http/zod.ts`.

### `packages/contracts` (one schema source → OpenAPI paths)
- `src/api/route.ts` — `defineRoute({ operationId, method, path, summary, query?, params?, body?, responses })`. Every response/body schema must be a published component, so a `*Record` (never published) cannot be a response.
- `src/api/errors.ts` — `ApiError { code, issues[] }`, `ApiErrorCode` (extensible: `bad_request`, `not_found`, `unavailable`, `internal`), `ApiIssue { path, message }` where `message` is an i18n key (`validation.*`).
- `src/api/system.ts` — `Health { status: ok|unavailable, database: up|down, version }`, route `getHealth` `GET /v1/health` (200 / 503).
- `src/api/events.ts` — `EventPage { events: DomainEvent[], lastSeq, hasMore }`, route `listEvents` `GET /v1/events?after&limit`; `EventStreamFrame` (`kind`: `event` { event } · `caught_up` { lastSeq }) for `GET /v1/events/stream?after` (WebSocket; documented, not an OpenAPI operation).
- `openapi/document.ts` fills `paths` from the route list; OpenAPI + Swift client regenerated.

### `apps/server`
- `src/config.ts` — env (`DATABASE_URL`, `DIWAN_HOST` default `127.0.0.1`, `DIWAN_PORT` default `4310`, `DIWAN_LOG_LEVEL`) validated with Zod.
- `src/db/schema.ts` — `events` (seq bigint PK, type, payload jsonb, at timestamptz, run_id, run_seq; unique (run_id, run_seq)) and `event_log_head` (single row counter).
- `drizzle/` — generated SQL migrations (shipped in the package).
- `src/db/migrate.ts` — `runMigrations(pool)` under a Postgres advisory lock (two processes starting at once never race).
- `src/events/log.ts` — `EventLog.append(inputs, tx?)` validates with `DomainEvent`, allocates gapless commit-ordered seqs via the head row lock, `pg_notify` on commit; run events deduplicated on (runId, seq) so runner replays are idempotent. `EventLog.list(after, limit)`.
- `src/events/listener.ts` — dedicated `LISTEN diwan_events` connection with reconnect; wakes stream subscribers.
- `src/routes/health.ts`, `src/routes/events.ts`, `src/routes/stream.ts` (WS: replay from `after` in pages, `caught_up`, then live; pull-based so a slow client never buffers unbounded; ping/pong keep-alive).
- `src/app.ts` `buildApp()`; `src/server.ts` `startServer({ databaseUrl | pool, host, port })` (embedded mode: DIW-107 calls this in Electron main); `src/main.ts` process entry for Compose (`node dist/main.js`, `node dist/main.js migrate`).

### Tests (Vitest, real Postgres via embedded-postgres; `DIWAN_TEST_DATABASE_URL` points them at another Postgres, e.g. a Compose container)
- AC1: `stream.test.ts` — replay then live events over WS; resume from `after`; caught_up frame; invalid `after` → 400 ApiError.
- AC2: `migrate.test.ts` — embedded mode (`startServer` with embedded Postgres) and process mode (`main()` with env, Compose style) both migrate; concurrent migrate is safe; drift test (`drizzle-kit generate` finds no changes).
- AC3: `contracts.test.ts` — bad query → 400 with i18n issue keys; response serializer strips record-only fields (`secretRef`); every route's schemas are published components and none is a `*Record`; OpenAPI conformance (live responses validate against openapi.json).
- `log.test.ts` — gapless ordered seqs under concurrent appends, run-event dedupe, transaction rollback leaves no gap.

### Docs
- docs/03 §2.1 (endpoints, stream protocol, event log), docs/13 (driver `pg`, embedded-postgres for tests), `.env.example`.

## Open questions / notes
- **Auth is DIW-106.** Until then the server binds `127.0.0.1` by default. DIW-106 must add its auth hook to every route including `/v1/events/stream`.
- Compose file is DIW-115 (`deploy/**`); this task proves the Compose path by running the built server process against a containerised Postgres 18 locally (evidence in PR).

## Done
- Contracts: `defineRoute`, `apiRoutes`, `ApiError`/`ApiIssue`/`ApiErrorCode`, `Health`, `EventPage`, `EventStreamFrame`, `eventStream`; OpenAPI `paths`; Swift client exposes `getHealth`/`listEvents` (Swift tests 9/9). Fixed: `publish({ description })` was silently dropped from OpenAPI.
- Server: everything in the plan (now 68 tests). Extra: DB trigger makes `events` append-only; empty env values fall back to defaults.
- Evidence (local):
  - `pnpm verify`: 49/49 tasks; server 43 tests, contracts 271 tests.
  - AC1: `src/routes/events.test.ts` (replay → caught_up → live; burst ordering to 2 clients; resume; bad cursor → 400 before upgrade).
  - AC2: `src/db/migrate.test.ts` (embedded `startServer`; Compose-style `main(["migrate"])` + `main([])` from env; concurrent; drift check). Built `node dist/main.js` against a `postgres:18` (18.6) container: migrated, health 200, SIGTERM clean; full suite also green with `DIWAN_TEST_DATABASE_URL` pointing at that container.
  - AC3: `src/http/contract.test.ts` (conformance of live responses, 400 i18n keys, 404, record → public view strips `secretRef`, contract-breaking body → 500), contracts `src/api.test.ts` (no route can answer with a `*Record`).

## Decisions
- Driver `pg` (node-postgres); embedded-postgres also uses it. Migrations at start under an advisory lock.
- Gapless `seq` via a one-row counter locked per append (serialises appends; fine at single-owner scale).
- Stream is pull-based from each client's cursor; LISTEN/NOTIFY only wakes streams.
- Port 4310 default; loopback default until DIW-106.
- `allowBuilds`: embedded-postgres true, esbuild false.

- Fresh-context review: no critical findings; all fixed (cursor ahead → 409 `cursor_ahead`, `StoredEventError`, migration unlock, 2 s close grace, quiet client-left, comment, test gaps).
- Security review (automated): request guard for `Origin` (`DIWAN_ALLOWED_ORIGINS`) and `Host` (loopback forms, listen address, `DIWAN_ALLOWED_HOSTS`); error-answered upgrade sockets are ended (they stalled shutdown).
- CI run 1: embedded Postgres works on ubuntu-26.04; failed on unhandled idle-connection errors in test cleanup → `createPool` now always logs idle errors.
- PR: https://github.com/nasraldin/diwan/pull/18

## Next
- CI green → remove this file in a final commit, then merge.

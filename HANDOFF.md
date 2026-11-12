# HANDOFF: DIW-105 realignment with the current docs

Branch `diwan/DIW-105-realign`, from `main` at `33c0599`. Remove this file in a final commit before merge (AGENTS.md §3).

Task: DIW-105, Server: Fastify, Postgres (Drizzle), events table, WebSocket. The owner asked that each Phase 1 task be checked against the rewritten docs and brought into line, one pull request per task. Input was a read-only audit; each finding below was confirmed in the code before acting.

## Plan

Confirmed findings (all minor; the server matches 03 §2.1):

- **F1** Embedded mode is described as "in-process" in `apps/server/src/server.ts`, `apps/server/test/server.ts` and a test name in `src/db/migrate.test.ts`. 03 §2.1 says the desktop app runs the server in a Node.js child process (`runEmbedded`). The acceptance clause "migrations run in … embedded mode" is proven only through `startServer`, not through the real child entry.
  - Add a test that starts `runEmbedded` on an empty database and asserts every table exists once it reports `listening`. Move the test's stand-in for the child `process` to `apps/server/test/embedded-process.ts` so both test files share it.
  - Rename the `startServer` test to say what it proves; reword the two comments.
- **F2** `ServerOptions.host` comment names only health and first-run setup as public. Say "the routes its contract marks public".
- **F3** `apps/server/package.json` description names notifications and webhooks, which are not built.
- **D1** `docs/03-architecture.md` §2.1 states APNs pushes and code-host/Telegram webhooks as current. Mark them planned.
- **D3** `docs/03-architecture.md` §2.1 Modes opens with "runs the API in-process". Tidy with F1.
- **docs/15** Take DIW-105 out of the grouped status row into its own row, with the evidence per acceptance clause.

Not mine: **D2** (`getUsage` row in the 03 route table) belongs to DIW-114; anything in `packages/contracts` belongs to DIW-102; auth code and its docs belong to DIW-106.

No behaviour changes, no contract, migration, i18n or dependency change.

## Done

- F1: new test `src/db/migrate.test.ts` › "run when the control plane is embedded (the child entry, runEmbedded)"; `FakeProcess` moved to `apps/server/test/embedded-process.ts`; the old test renamed "run when startServer is called directly, the entry both modes share"; comments reworded in `src/server.ts` and `test/server.ts`.
- F2: `ServerOptions.host` comment. F3: `apps/server/package.json` description.
- D1, D3: `docs/03-architecture.md` §2.1.
- `docs/15`: DIW-105 has its own status row, **Verified**, with the test names.

Nothing was dropped: every DIW-105 finding in the audit was confirmed.

## Acceptance criteria → evidence

| Clause | Evidence (`apps/server`) |
|---|---|
| Events streamed over WS | `src/routes/events.test.ts` › "replays the log, says caught_up, then streams new events live"; "resumes after a disconnect from the last seq received, without repeats or gaps" |
| Migrations run in Compose mode | `src/db/migrate.test.ts` › "run when the server is a process configured by the environment (Compose)" |
| Migrations run in embedded mode | `src/db/migrate.test.ts` › "run when the control plane is embedded (the child entry, runEmbedded)" (new) |
| Requests validated with `@diwan/contracts` | Query: `src/http/contract.test.ts` › "refuses %s with a 400 ApiError carrying i18n keys". Body: `src/routes/runs.test.ts` › "needs a signed-in owner and an agent account on that machine"; `src/routes/totp.test.ts` › "disable needs a valid code" |
| Responses use public views | `src/http/contract.test.ts` › "serialise through the public schema, so record-only fields never leave the server"; "registers every route in @diwan/contracts" |

## Decisions

- The embedded test drives `runEmbedded` with a stand-in for the child's `process`, as the existing embedded tests do, against real Postgres. It does not fork `dist/embedded`: that path is covered by the desktop control-plane integration tests (DIW-107). Cost if wrong: a fault only in the fork wiring would not show in this test, but would in DIW-107's.
- Status set to **Verified**, not Done: Done also needs the CI run on the merged head.

## Checks

- `pnpm format:check`: passed. `pnpm check:governance`: passed (191 Markdown files).
- `pnpm turbo run lint typecheck test --filter=@diwan/server`: 5 tasks successful; 35 test files, 410 tests passed.
- Not run: the full `pnpm verify` and the desktop end-to-end suite (no desktop code changed; left to CI).

## Next

Coordinator: review, remove this file, merge.

## Out of scope (recorded for the coordinator)

- No CORS or preflight handling: the request guard admits an allowed `Origin`, but a browser client cannot call the API cross-origin. Belongs to the web client task (Phase 5).
- Run-log compaction after 90 days (03 §4) has no task key.

## Review round 1 (independent reviewer, head abcdc30)

- R1 fixed: the body-validation clause now cites body tests (the earlier test proves query validation only).
- R2 fixed: `apps/server/src/index.ts` header no longer names notifications/webhooks or "in-process".
- R3: the status row cites the CI run on the pull request.
- R4 not changed: the docs/03 system diagram is the target picture (it also shows the iOS and web clients); line 61 states what is planned.

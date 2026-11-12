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

## Acceptance criteria → evidence

Filled in under Done.

## Out of scope (recorded for the coordinator)

- No CORS or preflight handling: the request guard admits an allowed `Origin`, but a browser client cannot call the API cross-origin. Belongs to the web client task (Phase 5).
- Run-log compaction after 90 days (03 §4) has no task key.

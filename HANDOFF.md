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
| Bodies validated with `@diwan/contracts` | `src/http/contract.test.ts` › "refuses %s with a 400 ApiError carrying i18n keys" |
| Responses use public views | `src/http/contract.test.ts` › "serialise through the public schema, so record-only fields never leave the server"; "registers every route in @diwan/contracts" |

## Decisions

- The embedded test drives `runEmbedded` with a stand-in for the child's `process`, as the existing embedded tests do, against real Postgres. It does not fork `dist/embedded`: that path is covered by the desktop control-plane integration tests (DIW-107). Cost if wrong: a fault only in the fork wiring would not show in this test, but would in DIW-107's.
- Status set to **Verified**, not Done: Done also needs the CI run on the merged head.

## Checks

- `pnpm format:check`: passed. `pnpm check:governance`: passed (191 Markdown files).
- `pnpm turbo run lint typecheck test --filter=@diwan/server`: 5 tasks successful; 35 test files, 410 tests passed.
- Not run: the full `pnpm verify` and the desktop end-to-end suite (no desktop code changed; left to CI).

## Review round 2 (13 November 2026)

The owner's review of #58 found these; each is fixed in `docs/15`:

- "None of these is **Verified** or **Done**" contradicted DIW-105's new status. It now says none is Done and only DIW-105 is Verified.
- DIW-107 was in two status rows; the grouped row is now `DIW-101–104, 106, 108–110, 115`.
- The out-of-scope findings had no task keys. Both are now **Proposed** rows under *Found by the Phase 1 realignment*:
  - **DIW-882:** how the web client (DIW-503) reaches the API, and CORS preflight if it is on another origin. Confirmed: `apps/server/src` has no CORS handling; the desktop app calls the API from its main process (no `Origin`), so only a browser client is affected.
  - **DIW-883:** who owns the 90-day run-log compaction in 03 §4. DIW-788 cites 03 §4, but its acceptance cases are an owner-confirmed clean-up, not automatic compaction.

Checks this round: `node scripts/governance/check.mjs` passed (190 Markdown files, 44 plan tasks); `node --test scripts/governance/policy.test.mjs` passed (16 tests). Run on Node 22, not the `.nvmrc` 26; CI runs the full set. No code changed this round.

## Final review (13 November 2026)

Every test cited as evidence exists with that exact name, and each one checks the clause it is cited for. The docs for DIW-105 (03 §2.1, the [components](docs/architecture/components.md#api-server-appsserver) and [data](docs/architecture/data.md) diagrams, the [traceability](docs/architecture/traceability.md) row) were compared with `apps/server/src`. Three statements did not describe what was built; each is fixed:

- 03 §2.1 listed `task.updated` and `approval.created` as published. Nothing emits them; it now lists the eight types the server emits.
- 03 §2.1's route table had no `getUsage` row. Every other operation in `packages/contracts/src/api` has one (38 checked).
- 03 §2.1a and 14 §3 said only the event routes skip the idle lock. `getUsage` does too, and `src/auth/hook.test.ts` › "getUsage does not count as activity" proves it.

Matched the code with nothing to change: the components diagram (every `src/` folder and route file), the data diagram (`events`, `event_log_head`, migrations `0000`–`0006`), 03 §2.1 Modes, Event log and Stream delivery.

Checks: `node scripts/governance/check.mjs` and its 16 unit tests passed (Node 22). CI runs the full set.

## Next

Owner: merge. #59, #60 and #61 each conflict with this branch in the `docs/15` status rows and the line under them; whichever merges later rebuilds them (DIW-102, 104, 105 and 115 as separate Verified rows, the rest Implemented).

## Out of scope

Recorded as DIW-882 and DIW-883 (above).

# HANDOFF — DIW-114 Usage capture + Usage view (today, by account)

Branch `diwan/DIW-114-usage` from `origin/main` 840226d.
Acceptance (docs/15): **Every run shows tokens/cost; subscription remaining marked ≈.**
Related: FR-38/FR-39, US-08, S08, docs/04 `UsageRecord`, docs/06 §7.

## What exists already (read before adding)
- Adapters emit `usage` deltas (`RunUsage`: tokens, `costUsd`, `exact`) and `rate_limited { resetAt }`.
  Claude Code prices its own tokens (`exact` false on a subscription); **Codex sends `costUsd: 0,
  exact: false`** (“the server prices the tokens”), but no event carries the model, so nobody can.
- Server: `applyRunEvent` sums usage into the `runs` row (`input/output/cache_tokens`,
  `cost_micro_usd`, `usage_exact`). There is **no `UsageRecord` table**: usage has no time of its own
  (only the run's), so “today” cannot be computed, nor per account per day.
- Desktop: Home rows and the Run view show `formatCost(run.usage.costUsd)` only — no tokens, no
  exact/estimate mark, and a Codex run reads “$0.00”. Usage nav item is disabled.
- `ProviderAccount.limits[]` (`LimitEstimate`) exists in the contract; nothing fills it yet
  (limit learning / Cooling belong to DIW-213). `Owner.timezone` is stored.

## Plan
### Contracts (`packages/contracts`)
- `RunUsage.costUsd` becomes `Usd | null`: **null = no known price** (Codex today). The Run's
  `usage.costUsd` is null when any of its usage had no price (never a partial sum shown as a total).
- New `api/usage.ts`: `UsageTotals` { inputTokens, outputTokens, cacheTokens, exactCostUsd,
  estimatedCostUsd, unpricedTokens }, `UsageAccount` { account, billing (`api`·`subscription`·
  `unknown`), usage, runCount, limitEvents, lastLimit {at, resetAt}?, remaining {fraction, window,
  unit, confidence}? }, `UsageRun` { runId, taskKey, title, adapter, providerAccountId, state, usage },
  `UsageSummary` { period, from, to, timeZone, asOf, totals, accounts[], runs[] (top 20 by cost),
  runCount }. Route `getUsage` `GET /v1/usage?period=today` (owner). OpenAPI + Swift regenerated.
### Adapters
- Codex `usageEvent`: `costUsd: null` (was 0). Contract-suite expectations updated.
### Server (`apps/server`)
- Migration `0006_usage` (was `0005_usage` before DIW-111 took 0005): `usage_records` (run_id+seq PK, provider_account_id, at, tokens,
  `cost_micro_usd` nullable, exact; indexes on at and account+at), `limit_events` (run_id+seq PK,
  provider_account_id, at, reset_at), `runs.cost_unpriced`; backfill both tables from stored run
  events (old Codex `costUsd 0 / exact false` usage → unpriced).
- `RunStore.applyEvents` writes a `usage_records` row per new `usage` event and a `limit_events`
  row per new `rate_limited`, in the same transaction (idempotent: seq > lastEventSeq + ON CONFLICT).
- `usage/period.ts` — pure `dayBounds(now, timeZone)`: the owner's calendar day, DST-safe (23 h,
  25 h, midnight gaps).
- `usage/summary.ts` — pure: billing per account, remaining ≈ from `limits` and window consumption.
- `usage/store.ts` + `routes/usage.ts` — the queries and the route.
### Desktop (`apps/desktop`, `packages/ui`, `packages/i18n`)
- `packages/ui`: `KpiTile`, `Progress` (Figma library KPI Tile / Progress).
- `present.ts`: one cost formatter for every run surface: `$0.42` exact, `≈ $0.42` estimated,
  “no price” when null, `<$0.01` for tiny amounts, token counts compact.
- Run view: header cost with ≈; rail rows Tokens (in · out · cache) and Cost with its basis.
  Home Running now rows: cost with ≈ / no price. No usage yet → “No usage yet”, never “$0.00”.
- Usage view `#/usage` (S08 subset for “today, by account”): title, today's date in the owner's
  time zone, KPI tiles Total cost + Tokens, *Runs today* table (key, title, agent, tokens, cost),
  *Accounts* column (state badge, today's consumption, exact or ≈, remaining ≈ for subscriptions,
  limit reached / resets at, Cooling). States: loading skeletons, no activity today, couldn't load
  (danger banner with *Try again*, last figures kept), live refresh on `run.updated`, rollover at
  midnight. EN/AR × light/dark, collapsed sidebar.
### Tests (AC → evidence)
- Every run shows tokens/cost: projection + store tests (usage records, unpriced), route test
  `GET /v1/usage` on embedded Postgres, e2e Run view/Home/Usage screenshots.
- Subscription remaining ≈: `summary.test.ts` (remaining fraction, no limits → null), e2e/AR text
  shows ≈ for subscription account, never for API.
- Edge cases: day bounds DST/time zones, rounding to cents in micro-dollars, unknown pricing,
  missing usage, rate-limited account, accounts with no usage today.

## Decisions (with cost if wrong)
1. **Unknown price is null, not 0.** Codex reports no model, so its tokens can't be priced. Shown as
   tokens + “no price”, and totals say how many tokens are unpriced. *If wrong:* a pricing table
   (docs/06 §7 `pricing.ts`) needs the model from the adapter — follow-up, not faked here.
2. **“Today” = the owner's calendar day in `Owner.timezone`**, computed on the server; usage time is
   the event's `at`. *If wrong:* one function (`dayBounds`) to change.
3. **Billing per account** = kind (`apiKey` → api, `subscription` → subscription); for `localCli`
   it follows the latest usage record (`exact` → api, else subscription). *If wrong:* label only.
4. **Remaining** is only ever shown for subscription billing and always with ≈; with no learned
   limit it says it isn't known yet and how many limit events were seen. Limit *learning* stays with
   DIW-213 (Cooling, ProviderCooldownWorkflow). *If wrong:* the owner sees “not known yet” longer.
5. **Usage bounds** (security review): 1e9 tokens of each kind and $100,000 per `usage` event —
   2M-token context windows mean even hundreds of calls per turn stay far below. Out-of-range
   usage is reported on the timeline, not counted. *If wrong (a real turn above the bound):* that
   usage shows as an error instead of in the totals; raise the constant.
6. **Capped sums** are a lower bound marked ≥ and `capped`, never rounded silently.
7. **DIW-507 keeps** the period filter (7d/30d/month/custom), scope select, cost-per-day chart,
   cost by project, budgets, Tasks done / Cost per task / Handoffs KPIs and deltas. They need data
   this task doesn't have (projects, tasks, budgets, history). Home's rail *Usage today* (S01) is
   built here: docs/15 assigns it to DIW-114, and it needs only today's per-account usage.

## Done
- Contracts: nullable `RunUsage.costUsd` / `UsageRecord.costUsd`, `getUsage` + `UsageSummary` family,
  OpenAPI regenerated, Swift client builds and its tests pass.
- Codex adapter: usage `costUsd: null`.
- Server: migration `0006_usage` (+ backfill, tested), usage records / limit events written with the
  events, `dayBounds` (DST, midnight gap, date line), `summary.ts`, `UsageStore`, `GET /v1/usage`
  (route tests: today in Dubai, rollover, subscription ≈, unpriced, replay, limits, remaining, 401).

- Usage overflow hardening (security review): `RunUsageDelta` bounds (1e9 tokens per kind, $100,000
  per event); the runner turns out-of-range usage into `error USAGE_OUT_OF_RANGE` (logged warn, run
  goes on); the server sums as `numeric`, reads sums as BigInt, caps at 2^53 − 1 with `capped: true`
  (UsageTotals, RunUsage; `runs.usage_capped`). Red-first: contracts `usage.test.ts` (at/past bounds),
  runner `runs.test.ts` “…USAGE_OUT_OF_RANGE…”, server route “sums past int64…” (500 before the fix),
  `summary.test.ts` safe sums, projection saturation.
- Desktop: Usage view (`usage-view.tsx`), `usage-present.ts` (+ tests), Run view tokens/cost basis,
  Home rows, route/nav/API wiring; `packages/ui` `KpiTile` + `Progress`; EN/AR strings with context.
- Docs: 03, 04, 06 §7, S08 and S04 implementation notes, adapter contract README.
- Fresh-context review: no blockers; fixed: owner-clock times and reset dates, LTR isolates for
  figures in sentences (≈ stays before the amount in Arabic), rollover re-arm, `≥ ≈` for a capped
  estimate, $0.00-with-tokens card, older runners' Codex `0/not exact` read as unpriced at ingest,
  backfill skips out-of-range events, runner keeps agent figures out of the timeline, Arabic copy
  (plurals, الحدّ, «استُنفد الحدّ»), retry seconds as a placeholder, “≈ Remaining: not known yet”.
- e2e (`apps/desktop/e2e/shell.e2e.test.ts`, 13/13): s08-usage, s08-usage-collapsed,
  s08-usage-empty, s08-usage-error, s04-run-unpriced (new), s04-run-* and s01-home-* refreshed.

## Next
- Merged `origin/main` aceb2d0 (DIW-111): migration renumbered to `0006_usage` (regenerated with
  drizzle-kit on top of `0005_workspaces`, backfill re-added, migrate tests green with 7
  migrations), i18n catalogs/context kept both sides, ICU fixture and OpenAPI regenerated.
- PR #48 open: independent review next.

## Verification after the merge (head after aceb2d0)
- `caffeinate -dims pnpm verify` 07:27–07:35, load 4.14 → 6.93 (1-min 3.06 at the end):
  `Tasks: 48 successful, 49 total` — server 408, runner 145, contracts 354, adapters 193 (6
  skipped), i18n 10157, ui 64, policy 403, tokens 249 all pass; desktop 434 passed, 2 failed, both
  in DIW-111's tests: `server-connection.test.ts` “says create the owner…” (no answer from a local
  test server, timed out) and `first-run.e2e` B1b (“Touch ID isn’t set up” not shown in 30 s).
  `shell.e2e` (DIW-113/114): 13/13 passed in the same run.
- Rerun of those two files under `caffeinate -dims` (07:36–07:39): `server-connection` passed;
  `first-run.e2e` failed a different test at `electron.launch` (60 s connecting to the app's
  debugger on loopback). `pmset -g log` shows the Mac still entering maintenance sleep despite
  caffeinate (sleep 07:35:27, wake 07:35:55, sleep 07:38:49) — the lid is presumably closed, which
  caffeinate can't override. Both failing files are DIW-111's and touch none of DIW-114's code;
  they need a run with the Mac awake (owner).


## Test reliability notes
**`apps/runner` `reconnect.e2e` — root cause: the Mac was asleep, not DIW-114.** The machine was
in idle/maintenance sleep, running processes only in DarkWake windows of ~45–80 s every ~5 min
(`pmset -g log`: `Entering Sleep state due to 'Maintenance Sleep'` / `DarkWake from Deep Idle`
through the whole session). A test that straddles a suspension resumes with every timer and
connect already overdue:
| run | start → end | result | sleep/wake inside |
|---|---|---|---|
| branch (03:39) | ~03:39 → ~03:49 | FAIL | sleep 03:41:55 → DarkWake 03:46:56 |
| branch reconnect-2 | 04:11:40 → 04:13:49 | FAIL (“timeout expired”, 129 s) | DarkWake 04:13:49 (= its end) |
| branch-reconnect-1 | 04:26:33 → 04:31:14 | FAIL (pg connect > 5 s, 282 s) | DarkWake 04:31:08 |
| main 1–3, branch 2–3, reconnect-1 | 13–20 s each | pass | none |
| main, awake comparison 1 | 05:46:12, 26 s after DarkWake 05:45:46 | **FAIL** (same `Connection terminated due to connection timeout`) | wake just before |
| branch 1–3, main 2–3 (alternating, `caffeinate -i`) | 12.7–13.5 s | pass | none |
Every failure, on `main` too, sits on a sleep/wake transition; no passing run does. Durations of
passing runs are the same on both (branch 12.9–13.6 s, main 12.7–13.4 s).

What DIW-114 adds was measured and is not on the slow path:
- Server start → ready (`apps/runner/test/server-process.mjs`, one embedded Postgres, alternating,
  12 rounds): first start branch 680 ms / main 795 ms (migrations: 47 / 41 ms); restarts branch
  p50 650 ms (637–659) / main p50 655 ms (646–669); `runMigrations` 5 ms on both. Migration 0006's
  backfill runs once (Drizzle records it); a restart only compares the journal.
- Event path: `recordUsage` writes only for `usage` / `rate_limited` events, inside the existing
  transaction (no new transaction, connection or query for other events); the runner's
  `countableUsage` is a pass-through for non-usage events. The reconnect test sends none.
- Timeouts were not changed. Run e2e suites with the Mac awake (lid open, `caffeinate -dims`).
- The server suite's one `UND_ERR_CONNECT_TIMEOUT` (03:3x) fits the same window; rerun 400/400.

## Open questions
- None blocking. Design questions for the owner are listed in the PR (Usage view “today” frame,
  runs table on Usage, “no price” copy).

## Verification
- See the PR body (pnpm verify summary, e2e 13/13, Swift client build + tests).

## Coordinator review round (2026-11-12, head after b98780d)
Independent review of b98780d: CHANGES REQUIRED; all fixed in this PR by the coordinator:
- R1 (major, idle lock): `getUsage` registered with `activity: false`; `hook.test.ts` "getUsage does not count as activity" (seen failing first: no lock after 31 min).
- R2 (major, RTL): `runCostShort` returns `{ text, figure }`; a no-price sentence renders in the page's direction and font (Run header, Run Row `cost--text`); tests in `usage-present.test.ts` and `ui.test.tsx` (seen failing first).
- R3: refresh is a 1 s throttle (no trailing debounce), so busy runs still refresh.
- R4: latest-billing and limit counts read only the shown accounts through the `(provider_account_id, at)` indexes (LATERAL / correlated count), no full scans.
- R5: Home rail keeps stale figures with "Couldn't load usage. These figures are from {time}." (EN/AR).
- R6: S01 DIW-113 paragraph, docs/06 §7 (figures stay in the runner log), docs/15 Phase 1 line.
- R7: an account with exact and estimated usage shows both amounts.
- R8: after the period end with a clock ahead of the server, retry every 30 s, not every second.
Verification: server 409/409, desktop 472 passed / 11 skipped (e2e incl.), ui 66, i18n 10209; governance, format, lint, typecheck clean.

Fix-verification (99f7c61) left R2 and R5 open; fixed:
- R2: the no-price sentence is a `<span>` (inherits RTL) in the Run header and Run Row; a `<bdi>` with dir=auto resolved LTR from the leading token count. `s04-run-unpriced.ar.*` now reads right to left; `ui.test.tsx` asserts no bdi.
- R5: `staleNotice()` in `usage-present.ts` with tests (seen failing first); AR copy «تعود هذه الأرقام إلى …» (N1).
Verification: desktop 474 passed / 11 skipped (e2e incl.), ui 66, i18n 10209; lint, typecheck, format, governance clean.

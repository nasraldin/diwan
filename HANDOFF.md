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
- Migration `0005_usage`: `usage_records` (run_id+seq PK, provider_account_id, at, tokens,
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
   cost by project, budgets, Tasks done / Cost per task / Handoffs KPIs, deltas, and the Home rail
   *Usage today* (S01). They need data this task doesn't have (projects, tasks, budgets, history).

## Done
- Contracts: nullable `RunUsage.costUsd` / `UsageRecord.costUsd`, `getUsage` + `UsageSummary` family,
  OpenAPI regenerated, Swift client builds and its tests pass.
- Codex adapter: usage `costUsd: null`.
- Server: migration `0005_usage` (+ backfill, tested), usage records / limit events written with the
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
- PR #48 open; after PR #46 (DIW-111) lands: merge main, renumber `0005_usage` → `0006_usage`
  (regenerate with drizzle-kit, re-add the backfill), regenerate the i18n fixture, re-run e2e.
- After PR #46 (DIW-111) lands: merge main and renumber `0005_usage` → `0006_usage` (it adds
  `0005_workspaces`); regenerate the i18n fixture.

## Test reliability notes
- `apps/server` full suite once hit `UND_ERR_CONNECT_TIMEOUT` to 127.0.0.1 across unrelated files
  at the same moment; a rerun was green (400/400). A 3000-connect loopback probe later showed no
  stall (max 36 ms), so it was a moment of machine-wide stall, not a test race.
- `apps/runner` `reconnect.e2e`: failed 3 of 7 runs on this branch, 0 of 3 on `origin/main`, each
  time when the restarted server's first Postgres connect took over 5 s (pool
  `connectionTimeoutMillis`) or a phase overran 30 s — while other heavy local work (vitest,
  tsc) ran in parallel. DIW-114 adds nothing on those tests' path (no usage events; the runner
  check is a pass-through for other events). To confirm on an idle machine before the PR.

## Open questions
- None blocking. Design questions for the owner are listed in the PR (Usage view “today” frame,
  runs table on Usage, “no price” copy).

## Verification
- See the PR body (pnpm verify summary, e2e 13/13, Swift client build + tests).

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
5. **DIW-507 keeps** the period filter (7d/30d/month/custom), scope select, cost-per-day chart,
   cost by project, budgets, Tasks done / Cost per task / Handoffs KPIs, deltas, and the Home rail
   *Usage today* (S01). They need data this task doesn't have (projects, tasks, budgets, history).

## Done
- Contracts: nullable `RunUsage.costUsd` / `UsageRecord.costUsd`, `getUsage` + `UsageSummary` family,
  OpenAPI regenerated, Swift client builds and its tests pass.
- Codex adapter: usage `costUsd: null`.
- Server: migration `0005_usage` (+ backfill, tested), usage records / limit events written with the
  events, `dayBounds` (DST, midnight gap, date line), `summary.ts`, `UsageStore`, `GET /v1/usage`
  (route tests: today in Dubai, rollover, subscription ≈, unpriced, replay, limits, remaining, 401).

## Next
- Usage overflow hardening (coordinator's security finding): per-event bounds in the contract,
  flagged at the runner with a typed, logged reason; numeric aggregation with safe conversion and an
  explicit capped state; red-first tests.
- Desktop (Run view, Home rows, Usage view), i18n, e2e screenshots, docs.
- After PR #46 (DIW-111) lands: merge main and renumber `0005_usage` → `0006_usage` (it adds
  `0005_workspaces`); regenerate the i18n fixture.

## Open questions
- None blocking. Design questions for the owner are listed in the PR (Usage view “today” frame,
  runs table on Usage, “no price” copy).

## Verification
- (to fill)

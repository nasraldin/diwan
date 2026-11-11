# S08 · Usage & credits · الاستهلاك

**Purpose:** know what was consumed, what remains, and what it bought. FR-38–FR-40.

## Layout
- Period selector (Today · 7 days · Month · Custom) · Scope (All / workspace / project).
- KPI row: Total cost · Tokens · Tasks done · Cost per task · Handoffs.
- **Accounts** cards: consumed (exact) and remaining (exact for API, "≈" estimate for subscriptions with confidence hint), Cooling timer, reset time, monthly cap bar.
- Charts: cost per day stacked by provider (bar) · cost per project (bar) · tokens by profile.
- Table: top tasks by cost (key, title, runs, providers, cost).
- Budgets: per project/profile with remaining and policy mode for `budget.exceed`.

## Approved additions: Activity and How you work
Approved by the owner on 11 November 2026, not yet designed or built: a twelve-month activity calendar with totals and streaks, and a counted summary of how the owner works. See [activity, insights and the Library](../platform/activity-and-library.md) (FR-94, DIW-802–804).

## Rules
- Always label estimates ("≈ 38% left · learned from 6 limit events").
- Currency USD; numbers in Western digits in both languages.

## iOS
KPIs + accounts cards + one chart (cost per day); tables collapsed into lists.

## Design (Figma — Desktop App › 05 · Usage & Credits)
Section `109:3873`, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Last 7 days: period filter, a scope select (*All projects*), 5 KPIs, cost per day (Subscriptions ≈ $15.20 + API $3.20 = $18.40) and the Accounts column
- Scrolled: cost by project (Ajrly $14.10 · Auvra $4.30), budgets and the top tasks by cost
- Budget reached (Today): a warning banner with *Raise budget*; the Ajrly bar is full and in `text/warning`
- Loading (skeletons)
- No activity in a custom period (zeros, with no deltas)
- Couldn’t load: a danger banner with *Try again* (the only retry); the chart says it comes back once usage loads; the KPIs keep the 14:02 figures

Rules applied:
- **Estimates are marked.** Subscription figures are marked ≈ and say how they were learned. API figures say “exact”.
- **Totals add up across the screen:** KPI total, chart legend, project split and account captions.
- **Bars and rings are drawn to the real values:** donut 14.10/18.40, budget 6.20/25 and 1.10/10.
- **Arabic currency.** Mixed amount ranges are written as «‎$1.10 من أصل ‎$10.00», so they never reverse in RTL.


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the KPI row and the cost chart fill 1328 px; the Accounts column stays 396.

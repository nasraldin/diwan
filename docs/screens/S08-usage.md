# S08 · Usage & credits · الاستهلاك

**[Target supervision behavior](../diwan/controls.md).** Separate spent, reserved, uncertain, available and forecast. Show the rate revision and drill into receipts.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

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


Design (Figma — iOS & iPadOS › 06 · Usage), section `33:73`, every row in the four variants: Last 7 days (KPIs, cost per day) · Accounts · Top tasks and budgets as lists · Loading · Couldn't load. Usage opens from Settings; it has no tab. [DIW-008 evidence](../design-evidence/DIW-008/README.md).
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

## Implementation (DIW-114 · today, by account)
Built in `apps/desktop` (`#/usage`, the sidebar's *Usage*) from section `109:3873`, as the part of S08 the roadmap row asks for: **today, by account**. Today is the owner's calendar day in their time zone (`Owner.timezone`, shown beside the title with the date); it rolls over at their midnight. If the owner saves another time zone, the open Usage view refreshes to use it.
- **KPI tiles:** *Total cost* (exact, ≈ when any of it is a subscription's estimate, `—` when the only usage has no price; the caption says which, and how many tokens have no price) and *Tokens* (input · output · cache).
- **Runs today** (main column, in place of the cost-per-day chart, which needs more than one day): the runs that cost the most, then by tokens, up to 20 with a note when there are more; key, title, agent, tokens and cost (exact, `≈ $…`, or *no price*). A row opens the run.
- **Accounts** (396 px column): every provider account with its state badge (*Active*, *Cooling down*, *Exhausted*, *Disabled*, *Error*), what it used today with how sure that is (*exact*, *estimate*, *no price*, or both amounts when it has exact and estimated usage), and for a subscription what is left, **always marked ≈**: from a learned limit (“≈ 58% left in the last 5 hours · learned from 6 limits”, with the bar drawn to the real value) or, before any limit is learned, “≈ Remaining: not known yet” with how many limits it has reached. An account's latest limit today shows its time and, until it resets, when it resets (with the date when that is another day). Every time on the page is on the owner's clock.
- **States:** loading (skeletons), no activity today (zeros and an empty state in *Runs today*), couldn't load (an Inline Alert with *Try again*; the last figures stay, with their time, and Diwan tries again in 30 seconds), live (fetched again when a run changes), and the collapsed sidebar. EN/AR × Light/Dark. Screenshots: `apps/desktop/e2e/screenshots/s08-*`.
- The period buttons share an accessible group label and announce which one is selected. Use Tab to reach each button and Space to select it.
- The cost-by-run chart keeps distinct bars for successive runs on the same task. Each tooltip shows the cost of its run after the chart refreshes or reorders.
- **Not in DIW-114** (DIW-507): the period filter (7 days, month, custom), the scope select, the cost-per-day chart, cost by project, budgets and *Budget reached*, the *Tasks done*, *Cost per task* and *Handoffs* KPIs and their deltas. Home's rail *Usage today* is built with this task ([S01](S01-home.md#implementation-diw-114)).

An invalid or oversized stored limit window produces the usual Usage load error. The page keeps the last figures it received.

Design questions for the owner (no frame shows these yet): the *Today* layout without the period filter and chart; *Runs today* as the main list; the copy for usage with no price and for a remaining not learned yet.

## Desktop UI on this branch

The Usage design preview shows the selected project and billing window, five summary metrics, stacked daily cost and provider account limits. The breakdown adds project budgets and a task-cost table. The budget preview shows the Ajrly warning when the scope includes Ajrly and lets the owner raise its sample daily limit. Activity shows a year of example data with selectable days and daily, weekly and cumulative views. Overview and Activity both show loading, empty and unavailable data.

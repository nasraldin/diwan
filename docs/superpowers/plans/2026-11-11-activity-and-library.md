# Activity, insights and Library Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** show how much Diwan has been used and how, on the Usage screen, and give every file a place to be found.

**Spec:** [activity, insights and the Library](../../platform/activity-and-library.md) (FR-94, FR-95). Screens: [S08](../../screens/S08-usage.md) and a new Library screen.

**Plan status:** proposed on 11 November 2026; no task starts before the owner approves the specification.

**Architecture:** one daily roll-up, a projection of the event log that can be rebuilt from it. The Library is a view over stores that exist or are planned; it adds none.

## Global constraints

- Everything is counted from the event log. No model summarises or scores the owner.
- A value Diwan cannot compute yet is absent, never estimated.
- The calendar never uses the status colours and is readable in every theme, with a table equivalent.
- No dependency is added. If a task finds it needs one, it stops and says why.
- UI text in English and Modern Standard Arabic by [19](../../19-voice-and-copy.md).

## Order

```mermaid
flowchart LR
  T802["DIW-802<br/>design activity, insights, Library"]
  T803["DIW-803<br/>daily roll-up, calendar, totals"]
  T804["DIW-804<br/>how you work"]
  T805["DIW-805<br/>Library screen"]
  U114["DIW-114<br/>Usage view"]
  R760["DIW-760<br/>runs report a model"]
  A217["DIW-217, DIW-767, P26<br/>attachments, exports, artifacts"]
  T802 --> T803
  U114 --> T803
  T803 --> T804
  R760 -.->|"model and effort lines only"| T804
  T802 --> T805
  A217 -.->|"each source as it exists"| T805

  classDef other stroke-dasharray: 5 5
  class U114,R760,A217 other
```

DIW-803 needs the Usage view (DIW-114) to exist. DIW-805 can ship with whichever sources exist and gains the others as they are built.

---

## DIW-802: Design the activity views and the Library

**Depends on:** none
**Traceability:** FR-94, FR-95; S08; DIW-010
**Review unit:** one Figma change set and the screen specs.

### Files and ownership

- Figma: Desktop App › 05 · Usage & Credits (Activity, How you work); a new Library section
- Design System: a calendar heat-map part, if the analytics library has none ([20](../../20-component-coverage.md))
- `docs/screens/S08-usage.md`, a new `docs/screens/S18-library.md`, `docs/screens/README.md`, `docs/design/HANDOFF.md`

### Interfaces

- **Consumes:** the specification; the analytics library parts (KPI Tile, Legend, chart states).
- **Produces:** frames with node ids for both.

### Acceptance cases

- calendar_states: daily, weekly, cumulative; a day selected; empty; loading; could not load.
- calendar_in_every_theme: including the colour-vision themes, with the table equivalent.
- totals_with_and_without_streaks: so either decision can be built.
- how_you_work: with every line, and with the model line absent.
- library: grid and list, each tab, filters, search with no results, an item's detail, a refused delete, empty.
- four_variants for every frame.

### Implementation steps

- [ ] **1.** Read S08, [12 §8](../../12-design-system-and-brand.md) and the design handoff.
- [ ] **2.** Add the calendar part to the library, with its states, before using it.
- [ ] **3.** Draw both; write the copy in both languages against [19 §6](../../19-voice-and-copy.md).
- [ ] **4.** Write S18 and update S08 and the screens index.

### Failure and recovery boundary

Design only.

---

## DIW-803: Daily roll-up, the activity calendar and totals

**Depends on:** DIW-802; DIW-114
**Traceability:** FR-94; DIW-114, DIW-507
**Review unit:** server roll-up, one route, the Activity part of Usage.

### Files and ownership

- `apps/server/src/` (a usage roll-up projection and its rebuild), `apps/server/src/db/schema.ts` and one additive migration
- `packages/contracts/src/api/`
- the Usage view in `apps/desktop/src/renderer/` (from DIW-114)
- `docs/03-architecture.md`, `docs/screens/S08-usage.md`

### Interfaces

- **Consumes:** `usage` run events and run rows.
- **Produces:** a per-day, per-scope roll-up; `getActivity(period, scope)`; the calendar in three views and the totals.

### Acceptance cases

- totals_equal_the_sum_of_usage_events: for any period and scope.
- rebuild_gives_the_same_roll_up: dropping and rebuilding from the log changes nothing.
- days_follow_the_owner_s_time_zone.
- three_views_agree.
- empty_day_is_empty: not zero with a shade.
- replayed_event_counted_once.
- table_equivalent_has_the_same_numbers.

### Implementation steps

- [ ] **1.** Tests first, from the cases.
- [ ] **2.** The projection, updated in the transaction that stores a `usage` event, with a rebuild command.
- [ ] **3.** The route and contract.
- [ ] **4.** The calendar and totals from the frames; `pnpm verify`.

### Failure and recovery boundary

If the roll-up is missing or behind, the screen says activity is being rebuilt and shows nothing wrong. The log is the authority.

---

## DIW-804: How you work

**Depends on:** DIW-803; DIW-760 for the model and effort lines; DIW-501 for skills and connections
**Traceability:** FR-94
**Review unit:** one route and one list.

### Files and ownership

- `apps/server/src/` (aggregates over runs), `packages/contracts/src/api/`
- the Usage view in `apps/desktop/src/renderer/`

### Interfaces

- **Consumes:** runs (agent, outcome, duration, and the reported model when it exists), handoff and question events.
- **Produces:** `getWorkInsights(period, scope)`; the list.

### Acceptance cases

- shares_add_up.
- line_absent_when_its_data_does_not_exist: no model line before runs report one.
- outcomes_match_run_states.
- waiting_time_counts_only_time_in_waiting.
- no_model_is_called.

### Implementation steps

- [ ] **1.** Tests first.
- [ ] **2.** The aggregates and route.
- [ ] **3.** The list; `pnpm verify`.

### Failure and recovery boundary

A failed aggregate hides that line only.

---

## DIW-805: The Library screen

**Depends on:** DIW-802; each source as it exists: DIW-217 (attachments), DIW-767 (exports), P26 (artifacts)
**Traceability:** FR-95; [documents and artifacts](../../platform/documents-and-artifacts.md)
**Review unit:** one list route and the screen.

### Files and ownership

- `apps/server/src/` (a query across the stores that exist), `packages/contracts/src/api/`
- `apps/desktop/src/renderer/` (a new `library/` folder, `route.ts`, the sidebar)
- i18n strings, snapshots; `docs/screens/S18-library.md`, `docs/10-ux-and-information-architecture.md` (navigation)

### Interfaces

- **Consumes:** attachments, exported runs and, later, artifacts, through their own stores.
- **Produces:** `listLibraryItems(filter, page)`; favourite and delete operations that act on the owning store.

### Acceptance cases

- each_item_links_back_to_its_run_or_conversation.
- a_source_that_does_not_exist_yet_adds_no_tab_and_no_error.
- delete_acts_on_the_owning_store_and_is_refused_for_gate_evidence.
- nothing_is_executed_when_opened.
- search_filter_and_paging.
- scope_is_respected: an item outside the chosen project is not returned.
- both_directions: file names in either script keep their order.

### Implementation steps

- [ ] **1.** Tests first.
- [ ] **2.** The query over the stores that exist.
- [ ] **3.** The screen and the sidebar entry; strings; `pnpm verify`.
- [ ] **4.** Update S18 and 10.

### Failure and recovery boundary

A store that cannot be read is named as unavailable; the others still list.

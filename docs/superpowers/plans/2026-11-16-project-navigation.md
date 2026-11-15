# Project navigation Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** opening a project turns the sidebar into that project's navigation, with sections for the board, specifications, runs, changes, files, database, DevOps, security, quality and SEO, switchable per project, in English and Arabic, light and dark. The workspace keeps its five views and gains roll-ups.

**Spec:** [project navigation](../../platform/project-navigation.md) (FR-111). No ADR: this changes navigation, not architecture.

**Plan status:** proposed on 16 November 2026; the owner approved the direction the same day. The design is drawn and not published ([design handoff](../../design/HANDOFF.md#project-navigation-2026-11-16)). No task is approved and nothing is built. DIW-911 is a decision and goes first.

**Architecture:** no new container, store or service. The sidebar is the existing renderer component (`packages/ui`, `apps/desktop/src/renderer`). One new project setting (which sections show) uses the existing settings contracts and store ([settings](../../platform/settings.md#where-each-setting-is-stored-and-enforced)).

## What exists today

Checked on 16 November 2026 against `main` (17254bb); the fuller table is in the [specification](../../platform/project-navigation.md#what-exists-today).

| Area | Today | Task that owns it |
|---|---|---|
| Sidebar, expanded and collapsed, workspace level | Built | DIW-016 |
| Project tabs (Board · List · Specifications · Security · Operations) | Decided 11 November; not built | [10 §2](../../10-ux-and-information-architecture.md#project-and-agents-tabs) |
| Settings contracts with scopes | Exist (`packages/contracts/src/settings/define.ts`) | [settings plan](2026-11-11-settings.md) |
| Project level in the sidebar, sections setting, roll-ups, SEO | Do not exist | this plan |

## Global constraints

- **A section shows only when its screen exists.** No task adds an empty page to make the list complete.
- **Hiding is not access control and stops nothing** ([spec › Security](../../platform/project-navigation.md#security)). Tests assert both.
- **One sidebar.** The project level is the same component at another level, not a second sidebar; window controls, toggle, widths and the collapsed rail are unchanged ([desktop window](../../platform/desktop-window.md)).
- **Tokens only; both languages, both modes;** strings by [19](../../19-voice-and-copy.md) with glossary entries in the same commit as their catalog keys.
- **Keyboard and screen reader parity**, as the specification lists.
- **No dependency is added.**

## Order

```mermaid
flowchart LR
  T911["DIW-911<br/>settle the open decisions"]
  T912["DIW-912<br/>project level in the sidebar"]
  T913["DIW-913<br/>sections setting"]
  T914["DIW-914<br/>sections for the screens that exist"]
  T915["DIW-915<br/>workspace roll-ups"]
  T916["DIW-916<br/>SEO specification"]
  T917["DIW-917<br/>design follow-ups"]

  T911 --> T912 --> T914
  T911 --> T913 --> T914
  T914 --> T915
  T911 --> T916
  T917 --> T913
```

DIW-916 and DIW-917 can start as soon as they are approved.

## DIW-911: Settle the open decisions

Documents only.

### Acceptance cases

- [ ] Each item under [Open](../../platform/project-navigation.md#open) has the owner's answer in the specification, dated, and is removed from *Open*.
- [ ] [10 §2](../../10-ux-and-information-architecture.md#2-navigation) says what the specification says: the navigation diagram, the "five top-level views" sentence and the *Project and Agents tabs* table are rewritten, and [S02](../../screens/S02-board.md), [S19](../../screens/S19-project-security.md), [S21](../../screens/S21-specifications.md) and [S22](../../screens/S22-operations.md) say where they are reached from.
- [ ] The section list, groups, defaults and the Arabic for DevOps are confirmed; the shortcut for going back is chosen against [S10](../../screens/S10-command-palette.md).
- [ ] The status of this plan and its rows in [15](../../15-roadmap-and-tasks.md) follow the owner's decision.

## DIW-912: Project level in the sidebar

**Depends on:** DIW-911.

### Files and ownership

`packages/ui` (the sidebar's level, the back row, group headings), `apps/desktop/src/renderer` (routing between levels, the breadcrumb), `apps/desktop/src/main` and `packages/contracts` (the per-device "last section" preference), `packages/i18n`, their tests and e2e screenshots.

### Interfaces

The sidebar takes `level: "workspace" | "project"`, and at the project level the project, its sections `{ id, label, icon, group?, count?, current }[]` and `onBack`. Routes gain a project and section segment; existing workspace routes keep working.

### Acceptance cases

- [ ] Opening a project from the list, a breadcrumb, a notification or a deep link shows the project level on the right section; the first time, the first section that exists.
- [ ] The back row returns to the workspace level on the view that was open before.
- [ ] The project row shows initial, name and status, and its menu switches to another project of the workspace.
- [ ] Expanded and collapsed match the design in the four variants; the macOS window buttons and the toggle do not move.
- [ ] The collapsed rail shows the back arrow, the initial, section icons with group dividers, and tooltips.
- [ ] The last section per project is remembered on the device.
- [ ] One navigation landmark, named for its level; focus and announcement on level change; `aria-current` on the section.
- [ ] Every existing e2e that navigates the workspace still passes unchanged.

### Implementation steps

- [ ] **1.** Routes and the level state, with tests for each way in and for back.
- [ ] **2.** The sidebar at the project level with a fixed list of the sections whose screens exist today; snapshots.
- [ ] **3.** Project switcher menu and the collapsed rail.
- [ ] **4.** The per-device preference; accessibility checks.

### Failure and recovery boundary

A project that no longer exists, or that the person may not open, returns to the workspace level with a message; an unknown section opens the project's first section.

## DIW-913: Sections setting

**Depends on:** DIW-911; DIW-917 step 1 (the setting drawn).

### Files and ownership

`packages/contracts` (the project setting and its schema), `apps/server` (reading and writing it through the existing settings path; **no migration unless the settings store needs one, which this task then asks for**), `apps/desktop/src/renderer` (*Project settings › Sections*), `packages/i18n`, tests.

### Interfaces

A project setting `sections: { [sectionId]: boolean }`, defaults from the [specification](../../platform/project-navigation.md#sections). Overview, Board and Project settings are not in it.

### Acceptance cases

- [ ] Switching a section off removes it from the sidebar on every device that has the project open, without a refresh.
- [ ] Its address still answers for a person allowed to see it; a person not allowed is refused exactly as before.
- [ ] Nothing it governs stops: a test turns Security off and shows the next scan still runs and its gate still blocks.
- [ ] A section with something waiting for the owner cannot be switched off; the setting says why.
- [ ] Unknown ids are ignored; bad input is refused by the schema; the change is audited.
- [ ] The setting's text says that hiding does not stop anything.

### Failure and recovery boundary

If the setting cannot be read, every section that exists shows.

## DIW-914: Sections for the screens that exist

**Depends on:** DIW-912, DIW-913, and for each section the task that builds its screen.

A tracking task. Each screen registers its section in the pull request that builds it (or, for screens already built, in one pull request here): Board and List, Specifications, Runs, Changes, Files, Database, DevOps (with Operations inside it or beside it, as DIW-911 decides), Security, Quality. For each: the route, the breadcrumb, the icon and label, the count if it has one, and its snapshots in the four variants. Closes when every section DIW-911 confirmed is registered or dropped.

## DIW-915: Workspace roll-ups

**Depends on:** DIW-914 for the sections it links to.

### Acceptance cases

- [ ] Home and the workspace overview ([S14](../../screens/S14-workspace-overview.md)) show, per kind (security findings, failed pipelines, failing quality gates), how many projects are affected, and open the project's section.
- [ ] A roll-up counts only projects the person may see, and shows nothing when the count is zero.
- [ ] The counts come from the same queries the sections use; no second calculation.

## DIW-916: SEO specification

Documents only. **Depends on:** DIW-911.

- [ ] Write `docs/platform/seo.md` for FR-112: what is checked (crawlability, metadata, structured data, performance signals, broken links), on which targets (a preview or a deployed environment), how a finding becomes work, what an agent may change and under which policy action, what is sent to third parties (nothing by default), and what is out of scope (ranking and keyword tracking unless the owner asks).
- [ ] Or record the owner's decision to drop it, and remove the section and FR-112.

## DIW-917: Design follow-ups in the design system

A design task: status in [`docs/design/HANDOFF.md`](../../design/HANDOFF.md), not here.

- [ ] **1.** *Project settings › Sections*: the list with switches, the locked ones, the note that hiding stops nothing.
- [ ] **2.** The project Overview page.
- [ ] **3.** The project switcher menu and the collapsed flyout at the project level.
- [ ] **4.** Counts on sections; hover and focus on the back row.
- [ ] **5.** The side workspace's New tab at the project level (the project's sections as tiles).
- [ ] **6.** The App Shell Light and Dark boards with the project level; a section switched off; DevOps with its inner tabs.
- [ ] **7.** Workspace roll-up cards on Home.

## Risks

| Risk | Mitigation |
|---|---|
| The list grows until the sidebar scrolls | Groups, sections off by default where they are not universal, and no *Other*; order fixed in the first version |
| Hiding Security is read as turning security off | The setting's text, the rule that it stops nothing, and a test |
| Two navigation models at once while screens are being built | DIW-911 rewrites [10 §2](../../10-ux-and-information-architecture.md#2-navigation) first; DIW-912 ships the level with only the sections that exist |
| Owners lose their place between levels | Back returns to the previous view; the last section per project is remembered; the breadcrumb always shows all three levels |
| SEO is added to navigation with nothing behind it | Off by default, hidden until its screen exists, and DIW-916 decides whether it is built |

# S03 · Task detail · تفاصيل المهمة

**[Target supervision behavior](../diwan/supervision.md).** Show logical task, attempts, remaining retries, next recovery action, evidence and independent verdict.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

**Purpose:** everything about one work item, with the next action obvious.

## Layout (desktop side sheet 640 px, expandable to full)

```
Header: AJR-142 · Status Badge · Priority · Size · [Primary action by state] · ⋯
Title (Title/L)
Tabs: Overview | Diff | Runs | Activity
Overview:
  Next action banner (by state, e.g. "Waiting for your approval to merge PR #48")
  Description (markdown)
  Acceptance criteria — Checkbox + text + evidence link (test, log, screenshot) · x/y met
  Details: Agent Chip (assigned profile) · Branch (Mono) · PR #48 ↗ · Labels (Tag) · Depends on / Blocks
  Handoff note (rendered HANDOFF.md, collapsible)
  Cost: $1.84 · 3 runs · 2 providers
Diff: file tree + Monaco diff, review comments inline (from Reviewer agent)
Runs: list of runs (stage, agent, provider, duration, cost, outcome) → opens S04
Activity: audit timeline (dispatcher decisions with "Why?", policy decisions, approvals, human actions)
```

## Primary action by state

| Badge | Primary action |
|---|---|
| Needs you (approval) | Review & approve → S05 |
| Needs you (question) | Answer (inline field) |
| Failed | Retry (with optional note) |
| Running | Open live run |
| In review | Open PR |
| Queued | Start now (policy permitting) |
| Done | — (secondary: Reopen) |

## Secondary actions (⋯)
Reassign profile · Change provider for next run · Pause · Split with Planner · Copy branch name · Open in editor · Delete (Backlog only).

## iOS
Full-screen push; tabs become a segmented control (Overview, Runs, Activity); Diff shows file list with per-file unified diff.


Design (Figma — iOS & iPadOS › 05 · Board), section `31:4396`, every row in the four variants: Overview for approval, question and failed (primary action by state) · Runs · Activity with *Why?* · Changes (file list; each file opens the unified diff drawn on page 04) · More menu. [DIW-008 evidence](../design-evidence/DIW-008/README.md).

Web (Figma — Diwan — Web › 03 · Board (responsive), row *Task detail*): an end-edge sheet below the toolbar (600 on 1440, 520 on 1024, 560 over a scrim on 768), full screen on 390, with a question for you, acceptance criteria and details. [DIW-011 evidence](../design-evidence/DIW-011/README.md).
iPad (Figma — iOS & iPadOS › 14 · iPad · Board & Task), section `55:22842`, landscape and portrait in the four variants: the seven iPhone states as the end column of a split view beside the board (the start column in Arabic). [DIW-013 evidence](../design-evidence/DIW-013/README.md).
## Arabic
Mirrored; criteria text RTL; branch names, file paths, diff content always LTR.

## Design (Figma — Desktop App › 03 · Task detail)
Section `100:20681`, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**. The sheet is 640 × 832, opaque `bg/surface`, and opens over the board on the end side (the start side in Arabic):
- Overview · Needs you (approval): next-action banner, *Review and approve*
- Overview · Needs you (question): the Question Card replaces the banner, and the answer is the only action
- Overview · Running: *Open live run*, 2/5 criteria met, the rest *Not yet*
- Overview · Failed: error banner, an optional note for the next run, *Retry*
- Diff · In review: file list, the diff (always LTR, in Arabic too) and the Reviewer's comment inline, *Open change request*
- Runs: stage · agent, provider, time and cost for each run; each opens S04
- Activity: timeline with dispatcher and policy decisions; decisions carry *Why?*
- More actions (⋯) menu: *Delete* is disabled outside Backlog and says so
- Done: no primary action; *Reopen* is secondary. The reopened preview starts running without carrying over a previous pause.

Decisions:
- **One primary action** sits on the status row, chosen by the table above. The banner explains the state and never repeats the action.
- Header: the Side Sheet Header carries the key and the icon actions (open in full view, ⋯, close). The title is Title/L below the status, priority and size.
- Tabs are the Tab component (section tabs). Their counts are neutral ([12 §9](../12-design-system-and-brand.md) #17).
- Details are Key Value rows without their own fill, so they look the same in light and dark. Links (change request, depends on, blocks) use the Link kind.
- Cost always adds up: $0.12 + $0.94 + $0.62 + $0.16 = $1.84 across 4 runs.


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the board behind the sheet gets wider; the sheet keeps 640 px.

## Desktop UI on this branch

The task preview opens a 640 px sheet over the Board. Overview shows approval, question, running, failed and done states. Diff supports file selection and inline replies. Runs and Activity show the sample history, and Discussion supports replies, mentions and resolution. [Desktop frame audit](../design/desktop-frame-audit.md)

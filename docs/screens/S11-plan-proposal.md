# S11 · Plan proposal review · مراجعة الخطة

**[Target supervision behavior](../diwan/supervision.md).** Compare mission and plan revisions. Show cost, deadline, dependency and scope changes before approval.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

**Purpose:** accept, edit or reject what the Planner proposes before anything lands on the board. FR-10, action `plan.apply`.

## Layout
- Header: "Plan for: Payments epic" · proposed by Planner (Claude) · cost $0.31 · [Accept all] [Discard] ⋯ Re-plan with notes.
- Left: dependency graph (small DAG) of proposed tasks.
- Right: list of proposed tasks, each editable inline: title, size, priority, labels, acceptance criteria, depends on, expected paths. Per-task Accept/Remove.
- Warnings: "AJR-P3 touches infra/** — will require Security review" · "2 tasks overlap in src/billing — will run sequentially".

## Result
Accepted tasks are created in **Ready** (or Backlog if DoR fails) with a link back to the proposal in Activity.

## iOS
Read-only list with Accept all / Discard; editing deferred to desktop.

## Design (Figma — Desktop App › 02b · Plan proposal (S11))
Section `120:2089`, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Review: a dependency graph (P-1 → P-3; P-2 and P-3 → P-4; P-2 → P-5; P-4 → P-6). P-1 and P-2 have no dependencies, so the dispatcher can start both once the plan is accepted (F1; changed in DIW-012), two warnings (infra/** needs Security review; overlap in src/billing runs one after the other) and six proposed tasks, each with *Accept* and *Remove*
- Edit a task inline: P-3 is selected in the graph and its row expands into acceptance criteria, labels and expected paths
- More actions (⋯): *Re-plan with notes*, *Copy plan as Markdown*, *Open in the Assistant*
- Re-plan with notes: a dialog with the notes field and the estimated cost; the current plan stays until the new one is ready
- Planner drafting: an info alert and placeholders; *Discard* and *Accept all* are disabled
- Accepted: “Added 5 tasks to Ready and 1 to Backlog”, P-6 waits because it has no criteria, and *Open board* is the only action
- Discard: a destructive confirm without type-to-confirm, because nothing on the board is deleted

Decisions:
- **Primary action.** *Accept all* is the only primary action. *Discard* is secondary, and *Re-plan* lives in ⋯.
- **Graph edges.** They curve and point one way (an arrow on the dependent task). In RTL the graph mirrors.
- **Arabic copy.** Arabic prefixes never join a Latin word or a tatweel («ملاحظات إلى Planner», «للمهمة P-6»). See [19 §4](../19-voice-and-copy.md).


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the task list grows up to the 1280 px reading width; the graph stays 360.

## Desktop UI on this branch

The Plan Proposal design preview includes a dependency graph and list, inline edits, item acceptance and removal, replan notes and discard confirmation.

The design preview shows the dependency graph and proposed tasks, a draft skeleton, editable notes, and discard and accepted states. Tasks with criteria go to Ready. Only tasks without unresolved dependencies start in the example dispatch. [Frame audit](../design/desktop-frame-audit.md)

# S11 · Plan proposal review · مراجعة الخطة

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

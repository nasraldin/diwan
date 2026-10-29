# S02 · Board · اللوحة

**Purpose:** see and steer the flow of work in one project. Implements FR-05–FR-10, [05](../05-agentic-scrumban.md).

## Layout (desktop)

```
Header: Ajrly ▾ · [Board | List] · filters (labels, agent, priority) · [Plan this…] · [+ New item]
Columns: Backlog | Ready 3/10 | In Progress 2 | Review 1/4 | QA 0/4 | Awaiting You 1 | Done
Each column: header (name, count, WIP limit, overflow menu) + Task Cards
Footer strip (collapsible): Dispatcher — "Next: AJR-151 → Builder on Codex when a slot frees"
```

## Components
Task Card (all 5 states), Status Badge, Agent Chip, Tag, Count Badge, Button, Input (filter), Kbd.

## Behaviour
- Drag and drop between columns only where allowed (Backlog ⇄ Ready, any → Backlog). Moves into In Progress/Review/QA are system-owned; attempting shows a tooltip explaining why.
- Cards failing DoR in Backlog show a small checklist icon; hover lists missing items.
- WIP limit exceeded → column header turns warning (border/warning) with "3/2".
- Awaiting You column uses warm background (bg/warning-subtle header).
- Blocked cards show "Blocked by AJR-139" line with link.
- Selecting a card opens S03 as a right side sheet (left in Arabic).

## List view
Table: Key · Title · Status · Agent · Priority · Size · Cost · Updated — sortable, keyboard navigable.

## States
Empty project ("Write your first feature and let the Planner break it down" + Plan this) · Project paused banner · Filter empty.

## iOS
Horizontal pager of columns with segmented header; long-press card → move menu (allowed targets only); Plan this from the + menu.

## Arabic
Columns flow right-to-left (Backlog rightmost). Column names from the [glossary](../glossary.md).

# S02 · Board · اللوحة

**[Target supervision behavior](../diwan/supervision.md).** Keep independent branches runnable and expose blocked prerequisites, WIP, priority and critical path.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

**Purpose:** see and steer the flow of work in one project. Implements FR-05–FR-10, [05](../05-agentic-scrumban.md).

## Layout (desktop)

```
Header: Ajrly ▾ · [Board | List] · filters (labels, agent, priority) · [Plan a feature…] · [Add item]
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


Design (Figma — iOS & iPadOS › 05 · Board), section `30:708`, every row in the four variants: In progress (column pager) · Ready (WIP, not ready, blocked) · Awaiting you · Long-press move menu (allowed targets only; system-owned columns shown disabled with the reason) · + menu · Empty project · Project paused. The dispatcher strip sits above the tab bar. [DIW-008 evidence](../design-evidence/DIW-008/README.md).

Web (Figma — Diwan — Web › 03 · Board (responsive)), at 1440, 1024, 768 and 390 in the four variants: Default · Task detail open · Moving a task (drag to the Backlog rail; Move to menu on 390) · Backlog open with In progress over its WIP limit · Loading · Empty project · Project paused. Five columns fill the width on 1440; 248 px columns scroll sideways on 1024 and 768; a column pager on 390. [DIW-011 evidence](../design-evidence/DIW-011/README.md).
iPad (Figma — iOS & iPadOS › 14 · iPad · Board & Task), section `51:73`, landscape and portrait in the four variants: Start of the board · Scrolled to Awaiting you · Drag and drop (not allowed over Review, Backlog highlighted) · Long-press move menu · + menu · Empty project · Project paused. 4 columns in landscape, 3 in portrait, with horizontal scroll. [DIW-013 evidence](../design-evidence/DIW-013/README.md).
## Arabic
Columns flow right-to-left (Backlog rightmost). Column names from the [glossary](../glossary.md).

## Design (Figma — Desktop App › 02 · Board)
Section `100:798`, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Default: Backlog and Done collapsed to rails, and the five working columns open
- Backlog open, with a *Not ready* tooltip listing what's missing, and In progress over its WIP limit (3/2)
- Drag that isn't allowed: an In progress card held over Review shows the reason, Review gets a rose dashed edge, and the Backlog rail is highlighted as the allowed target
- Loading (skeleton cards)
- Empty project (one primary action, *Plan a feature*; the header's *Add item* drops to secondary, and the dispatcher strip is hidden)
- Project paused (warning banner with *Resume project*; running cards show *Paused*)
- Filter returns nothing (an applied filter chip and *Clear filters*)

Decisions:
- **Collapsible columns.** Any column can collapse to a 44 px rail with its count, status dot and vertical name. Backlog and Done start collapsed, so the five working columns (198 px) fit next to the sidebar at 1440 px. In Arabic the rails read top to bottom.
- **WIP in the header.** When a column has a limit, the header shows only the fraction (3/10), not a count *and* a fraction. Over the limit, the header turns `border/warning`.
- **Copy.** The header buttons are *Plan a feature…* and *Add item* (verb first, [19 §3](../19-voice-and-copy.md)). Card meta says “#46 · 2 comments”, not “PR”, following the glossary term *change request*.
- **List view** is the last row of the section, in all four variants. It's a sortable table of Table Row instances with aligned cells: Key, Title, Status, Agent, Priority, Size, Cost and Updated. It's sorted by Updated, with the selected row and the hover row shown, and *List* is selected in the Board/List switch. See [12 §9](../12-design-system-and-brand.md) #14.


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the five working columns grow from 198 to 238 px.

**Flow states (DIW-012):** Desktop App › 02 · Board, section *S02 · Flow states (DIW-012)*: the plan accepted, five tasks in Ready and one in Backlog (F1, `385:31796`); the dispatcher starting two (F1, `385:34596`); Ajrly's empty board in the Home workspace (F0, `386:47514`). iOS & iPadOS › 05 · Board: the Done column with AJR-142 merged (F3, `92:16267`). Every row is in EN·Light · EN·Dark · AR·Light · AR·Dark; prototypes: [DIW-012 evidence](../design-evidence/DIW-012/README.md).

## Desktop UI on this branch

The Board design preview shows sample project columns or a sortable list. Search and the label, agent and priority filters apply to both views. The dispatcher strip can collapse, and an invalid drag highlights the refused column and the available Backlog target. Separate examples cover loading, an empty project, a paused project, no filter results and the collapsed sidebar. Add item opens the sample task form.

In the Board preview, a card that is not ready stays out of Ready and In progress. The same rule applies when dragging the card or using its Move to column control.

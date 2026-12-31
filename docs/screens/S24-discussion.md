# S24 · Discussion · النقاش

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: approved in direction, planned** ([FR-103](../platform/discussion.md)). Not built. Desktop design partly done in DIW-843: see *Design* at the end.

**Purpose:** talk about the work where the work is: threads, replies and mentions of people and agents.

**Where:** it has no page of its own. It is a **Discussion** tab on a work item, beside Activity, and it appears inline between the lines of a diff. The standalone board drawn first is a reference for the content only.

## Layout
- A thread has a subject line (what it is on, and whether it is open), comments with author and time, and *Resolve* or *Reopen*.
- A comment from an agent names the agent and its model. A comment from a code host says so.
- The reply field says that an agent can do only what the author may ask.
- In a diff, the thread sits between the line it is on and the next line; that line carries a marker.

## States
- Open, resolved, a code host review comment.
- The mention picker (people and agents).
- Editing, deleting, a mention of someone with no access, and the code host being unreachable are owed.

## Rules
- A mention of an agent has no more power than its author ([discussion](../platform/discussion.md#security)).
- Comment text is shown inertly; it cannot run or change the page.
- The diff stays left to right in Arabic; the thread inside it follows the app language.

## iOS
Not designed.

## Design
- Desktop App › 10 · Lifecycle, section `246:3199`: the reference board.
- Desktop App › 03 · Task detail: the Discussion tab in the task sheet, and the mention picker.
- Desktop App › 04 · Agents & Runs, section `101:53202`: a thread on a line of a run's diff.

Node ids and what was looked at are in the [evidence](../design-evidence/DIW-843/README.md).

Not designed yet: editing and deleting a comment; a mention that cannot be delivered; threads on a specification and on an incident; the code host unreachable.

## Desktop UI on this branch

The Discussion design preview shows the open thread, a resolved task discussion and a code-host comment. Run Files also shows the open thread between the changed line and the next line of the patch.

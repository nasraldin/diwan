# S22 · Operations · العمليات

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: approved in direction, planned** ([FR-100](../platform/operations.md)). Not built. Desktop design partly done in DIW-831: see *Design* at the end, including what is not designed yet.

**Purpose:** watch what was released: is it healthy, what went wrong, and what is being done about it.

**Where:** a tab of the project, beside **Board · List · Specifications · Security · Operations**. The sidebar keeps *Board* and the project active ([10 §2](../10-ux-and-information-architecture.md#project-and-agents-tabs)).

## Layout
- Environments with their health, including *unknown* when nothing reports.
- Incidents, each tied to a release and a work item.
- Runbooks.

## Detail
An incident: its state now, the linked fix, a timeline from the release to the acknowledgement, the rollback runbook, and marking it mitigated.

## States
- Unknown health is shown as unknown, never as healthy.
- A runbook step that needs approval and the review draft are owed.

## Rules
- Figures, sizes, dates and money follow [19 §4](../19-voice-and-copy.md): Western digits in both languages.
- File paths, keys, versions and commit ids are identifiers: never translated, never reordered.
- In Arabic the page mirrors; the tabs start from the right.

## iOS
Not designed.

## Design (Figma — Desktop App › 10 · Lifecycle)
Section `246:1525`, each row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Operations: environment health, incidents, runbooks
- Incident view
- Empty: first use, before there is anything to show

Node ids and what was looked at are in the [evidence](../design-evidence/DIW-831/README.md).

Not designed yet: the review draft; no environments connected; an alert source that stopped reporting.

## Desktop UI on this branch

The Operations design preview shows environment health, incidents and runbooks. Rollback approval advances the sample to verification. The final step records mitigation after verification.

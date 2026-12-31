# S21 · Specifications · المواصفات

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: approved in direction, planned** ([FR-99](../platform/specifications.md)). Not built. Desktop design partly done in DIW-826: see *Design* at the end, including what is not designed yet.

**Purpose:** keep what the project must do in one reviewed place, and see whether the work and the tests cover it.

**Where:** a tab of the project, beside **Board · List · Specifications · Security · Operations**. The sidebar keeps *Board* and the project active ([10 §2](../10-ux-and-information-architecture.md#project-and-agents-tabs)).

## Layout
- Needs you: a requirement changed after approval, a requirement with no test.
- The list by status, and starting one.
- A file that could not be read says so.

## Detail
A specification: its requirements with status, linked work and tests; a requirement changed after approval; one with no test; an open question; coverage.

## States
- Draft, in review, approved, changed since approval.
- The draft written with the Assistant and the flag on a work item are owed.

## Rules
- Figures, sizes, dates and money follow [19 §4](../19-voice-and-copy.md): Western digits in both languages.
- File paths, keys, versions and commit ids are identifiers: never translated, never reordered.
- In Arabic the page mirrors; the tabs start from the right.

## iOS
Not designed.

## Design (Figma — Desktop App › 10 · Lifecycle)
Section `245:2327`, each row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Specifications: what needs the owner, the list, a file that could not be read
- Specification document
- Empty: first use, before there is anything to show

Node ids and what was looked at are in the [evidence](../design-evidence/DIW-826/README.md).

Not designed yet: the flag on a work item.

## Desktop UI on this branch

The Specifications design preview shows document metadata, linked work and test status. The coverage view lists all six sample requirements and their test evidence. A sample draft and the open-question form use the same project navigation.

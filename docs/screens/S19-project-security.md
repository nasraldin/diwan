# S19 · Project security · أمان المشروع

**[Security target](../diwan/security-operations.md).** Expose grant scope, freshness, revocation, denied effects and unresolved incidents through protected controls.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: approved in direction, planned** ([FR-97](../platform/project-security.md)). Not built. Desktop design partly done in DIW-816: see *Design* at the end, including what is not designed yet.

**Purpose:** see whether the project is safe to release: what was found, what holds the release, and which checks ran.

**Where:** a tab of the project, beside **Board · List · Specifications · Security · Operations**. The sidebar keeps *Board* and the project active ([10 §2](../10-ux-and-information-architecture.md#project-and-agents-tabs)).

## Layout
- The release gate and what holds it.
- Open findings: kind, severity, where, and what was done (a refused push, a work item opened).
- The checks: dependencies, secrets, code, licences, each with when it last ran and its count, or why it did not run.

## Detail
A finding: what was found, the linked work item and how it closes, accept (with a reason and an expiry) and dismiss.

## States
- A check that did not run says why and keeps the gate closed for it.
- Empty, stale data and a missing scanner are owed (see *Design*).

## Rules
- Figures, sizes, dates and money follow [19 §4](../19-voice-and-copy.md): Western digits in both languages.
- File paths, keys, versions and commit ids are identifiers: never translated, never reordered.
- In Arabic the page mirrors; the tabs start from the right.

## iOS
Not designed.

## Design (Figma — Desktop App › 10 · Lifecycle)
Section `245:471`, each row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Security: the held gate, three findings, four checks with one not run
- Finding detail
- Empty: first use, before there is anything to show

Node ids and what was looked at are in the [evidence](../design-evidence/DIW-816/README.md).

Not designed yet: the refused push shown on the run; project security settings; empty, stale and scanner-missing states; the bill of materials.

## Desktop UI on this branch

The Security design preview shows sample findings and scanner status. It keeps the release gate held while the licence check is unavailable. Finding details include the affected revision, evidence, the linked fix and its closure rule. The sample acceptance form records a reason, expiry and approver.

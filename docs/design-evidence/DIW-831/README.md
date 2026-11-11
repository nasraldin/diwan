# DIW-831 · Operations (first screen)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), new page **10 · Lifecycle (FR-97–103)** (`245:470`), section `246:1525`. Written from [the specification](../../platform/operations.md).

| | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| S22 · Operations | `246:1526` | `246:1751` | `246:1970` | `246:2195` |

**Shows:** Environment health including *unknown*, incidents tied to a release and a work item, and runbooks.

**Parts:** the app shell of the Usage screen, with groups of rows built in place (library text styles and colour variables) and library *Section Header*, *Capsule Button*, *Toggle* and *Select*.

**Checked:** Not looked at; built by the same script as the others.

## Second screen: Incident view

Same section, second row: EN·Light `281:5617`, EN·Dark `281:5764`, AR·Light `281:5911`, AR·Dark `281:6058`. Shows the state now, the linked fix, a timeline from the release to the acknowledgement, the rollback runbook and marking it mitigated. Built from *Settings Control Row*. Looked at EN·Light (`incident-en-light.png`).

The Arabic frames of this page had two layout faults, found here and fixed in both rows: the page title sat on the left, and a longer breadcrumb ran under the sidebar button.

## Not done: still owed by DIW-831

- The incident view with its timeline and states; a runbook step awaiting approval; the review draft.
- Only this one state. The example names, numbers and dates are invented.
- The specification's open decisions are not settled by this drawing.

## Where it lives (decided and drawn on 11 November 2026)

A tab of the project, per [10 › project and Agents tabs](../../10-ux-and-information-architecture.md#project-and-agents-tabs). All eight frames now have the tab strip with this screen selected, the matching sidebar item active, and a breadcrumb that ends in the screen's own name. The screen specification is in [docs/screens](../../screens/README.md).

In Arabic the page and its breadcrumb were titled «التشغيل», the word the app uses for a run; they now say «العمليات», as the tab does ([glossary](../../glossary.md#lifecycle-screens)).

## Empty state (11 November 2026)

Same section, third row: EN·Light `333:8917`, EN·Dark `333:9000`, AR·Light `333:9083`, AR·Dark `333:9166`. Nothing is connected yet, with *Connect an environment*. Built from the library's Empty State part. Not looked at.

## A runbook step awaiting approval (11 November 2026)

Same section, a new row: EN·Light `343:12380`, EN·Dark `343:12540`, AR·Light `343:12700`, AR·Dark `343:12860`. Shows the steps with one waiting for the owner, and exactly what that step does. Looked at in EN·Light ([image](runbook-approval-en-light.png)).

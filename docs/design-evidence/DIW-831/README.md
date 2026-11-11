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
- **Where it lives in the app.** No sidebar item or tab is drawn for it; the navigation is undecided.
- Only this one state. The example names, numbers and dates are invented.
- The specification's open decisions are not settled by this drawing.

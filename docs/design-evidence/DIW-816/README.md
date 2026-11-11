# DIW-816 · Project security (first screen)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), new page **10 · Lifecycle (FR-97–103)** (`245:470`), section `245:471`. Written from [the specification](../../platform/project-security.md).

| | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| S19 · Project security | `245:472` | `245:714` | `245:941` | `245:1183` |

**Shows:** The held release gate, three open findings (a secret that blocked a push, a dependency, a code pattern) and the four checks with one not run.

**Parts:** the app shell of the Usage screen, with groups of rows built in place (library text styles and colour variables) and library *Section Header*, *Capsule Button*, *Toggle* and *Select*.

**Checked:** Looked at EN·Light (`project-security-en-light.png`).

## Second screen: Finding detail

Same section, second row: EN·Light `281:3741`, EN·Dark `281:3900`, AR·Light `281:4057`, AR·Dark `281:4216`. Shows what was found, the linked work item and how it closes, accept (reason and expiry) and dismiss. Built from *Settings Control Row*. Not looked at.

The Arabic frames of this page had two layout faults, found here and fixed in both rows: the page title sat on the left, and a longer breadcrumb ran under the sidebar button.

## Not done: still owed by DIW-816

- The finding detail with accept (reason, person, expiry) and dismiss; the blocked push on the run; project security settings; empty, stale data and scanner-missing states; the bill of materials.
- Only this one state. The example names, numbers and dates are invented.
- The specification's open decisions are not settled by this drawing.

## Where it lives (decided and drawn on 11 November 2026)

A tab of the project, per [10 › project and Agents tabs](../../10-ux-and-information-architecture.md#project-and-agents-tabs). All eight frames now have the tab strip with this screen selected, the matching sidebar item active, and a breadcrumb that ends in the screen's own name. The screen specification is in [docs/screens](../../screens/README.md).

Looked at in AR·Light ([image](security-with-project-tabs-ar-light.png)).

The Board itself now carries the same project tabs in place of its Board | List switch ([image](board-with-project-tabs-ar-light.png)).

## Empty state (11 November 2026)

Same section, third row: EN·Light `333:7916`, EN·Dark `333:8001`, AR·Light `333:8086`, AR·Dark `333:8172`. No checks have run yet, with *Set up checks*. Built from the library's Empty State part. Not looked at.

## Accept a finding (11 November 2026)

Same section, a new row: EN·Light `343:10292`, EN·Dark `343:10462`, AR·Light `343:10628`, AR·Dark `343:10798`. Shows the reason, who accepted it, when it expires, whether a change to the file opens it again, and the action. Looked at in EN·Dark ([image](accept-finding-en-dark.png)).

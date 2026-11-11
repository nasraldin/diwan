# DIW-826 · Specifications (first screen)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), new page **10 · Lifecycle (FR-97–103)** (`245:470`), section `245:2327`. Written from [the specification](../../platform/specifications.md).

| | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| S21 · Specifications | `245:2328` | `245:2547` | `245:2766` | `245:2985` |

**Shows:** What needs the owner (a changed requirement, a requirement with no test), the list by status, starting one, and a file that could not be read.

**Parts:** the app shell of the Usage screen, with groups of rows built in place (library text styles and colour variables) and library *Section Header*, *Capsule Button*, *Toggle* and *Select*.

**Checked:** Not looked at; built by the same script as the two above.

## Second screen: Specification document

Same section, second row: EN·Light `281:5101`, EN·Dark `281:5230`, AR·Light `281:5359`, AR·Dark `281:5488`. Shows requirements with their status, work and tests, a requirement changed after approval, one with no test, an open question, coverage. Built from *Settings Control Row*. Looked at AR·Light before the layout fix (`document-ar-light-before-title-fix.png`); not again after it.

The Arabic frames of this page had two layout faults, found here and fixed in both rows: the page title sat on the left, and a longer breadcrumb ran under the sidebar button.

## Not done: still owed by DIW-826

- The specification document with its requirements; coverage (requirement, work, test, result); the draft with open questions; the flag on a work item.
- Only this one state. The example names, numbers and dates are invented.
- The specification's open decisions are not settled by this drawing.

## Where it lives (decided and drawn on 11 November 2026)

A tab of the project, per [10 › project and Agents tabs](../../10-ux-and-information-architecture.md#project-and-agents-tabs). All eight frames now have the tab strip with this screen selected, the matching sidebar item active, and a breadcrumb that ends in the screen's own name. The screen specification is in [docs/screens](../../screens/README.md).

## Empty state (11 November 2026)

Same section, third row: EN·Light `333:8601`, EN·Dark `333:8680`, AR·Light `333:8759`, AR·Dark `333:8838`. No specifications yet, with *New specification*. Built from the library's Empty State part. Not looked at.

## Coverage (11 November 2026)

Same section, a new row: EN·Light `343:11804`, EN·Dark `343:11948`, AR·Light `343:12092`, AR·Dark `343:12236`. Shows each requirement with its work item, its test and whether it is covered, failing or has no test. Looked at in AR·Light ([image](coverage-ar-light.png)).

## Reading order in Arabic

The coverage rows first read in the wrong order in Arabic ([before](coverage-ar-light-before-order-fix.png)): a line such as «R1 · استرداد كامل…» starts with a Latin key, so the text engine laid the whole line out left to right and the key ended up at the end. The fix is a right-to-left mark at the start of the line. This was not new: a sweep of every Arabic frame in the file found and corrected 300 instances with the same fault, on the first-run, settings, command palette, Assistant and lifecycle pages (for example «Touch ID · 10 رموز»). Terminal, diff, breadcrumb and composer parts were left alone, because they are left to right on purpose. The rule is now in [19 §4](../../19-voice-and-copy.md).

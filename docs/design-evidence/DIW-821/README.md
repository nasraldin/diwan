# DIW-821 · Automations (first screen)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), new page **10 · Lifecycle (FR-97–103)** (`245:470`), section `245:1410`. Written from [the specification](../../platform/automations.md).

| | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| S20 · Automations | `245:1411` | `245:1640` | `245:1869` | `245:2098` |

**Shows:** Three automations (a schedule, an event, one paused after failures), recent firings including a skip and a policy refusal, and adding one.

**Parts:** the app shell of the Usage screen, with groups of rows built in place (library text styles and colour variables) and library *Section Header*, *Capsule Button*, *Toggle* and *Select*.

**Checked:** Looked at AR·Dark (`automations-ar-dark.png`).

## Second screen: Automation editor

Same section, second row: EN·Light `281:4373`, EN·Dark `281:4556`, AR·Light `281:4737`, AR·Dark `281:4920`. Shows when (trigger, days and time with its time zone, what to do if Diwan was off), what it does, its limits, and that it runs under policy. Built from *Settings Control Row*. Looked at AR·Dark after the layout fix (`editor-ar-dark.png`).

The Arabic frames of this page had two layout faults, found here and fixed in both rows: the page title sat on the left, and a longer breadcrumb ran under the sidebar button.

## Not done: still owed by DIW-821

- The editor (schedule with time zone, event with conditions, each action, limits); the full history; the template list; at-budget and failing states.
- Only this one state. The example names, numbers and dates are invented.
- The specification's open decisions are not settled by this drawing.

## Where it lives (decided and drawn on 11 November 2026)

A tab of Agents, per [10 › project and Agents tabs](../../10-ux-and-information-architecture.md#project-and-agents-tabs). All eight frames now have the tab strip with this screen selected, the matching sidebar item active, and a breadcrumb that ends in the screen's own name. The screen specification is in [docs/screens](../../screens/README.md).

Looked at in EN·Dark, where the breadcrumb still ended in *All* ([before](automations-with-agents-tabs-en-dark-before-breadcrumb-fix.png)); corrected in the four list frames of S20 and S23. The Arabic editor frames ran past the window after the tab strip was added; their spacing was tightened and the description line under the title hidden.

## Empty state (11 November 2026)

Same section, third row: EN·Light `333:8257`, EN·Dark `333:8343`, AR·Light `333:8429`, AR·Dark `333:8515`. No automations yet, with *New automation*. Built from the library's Empty State part. Looked at in EN·Light ([image](automations-empty-en-light.png)).

## An event-triggered automation (11 November 2026)

Same section, a new row: EN·Light `343:10964`, EN·Dark `343:11174`, AR·Light `343:11384`, AR·Dark `343:11594`. Shows the event, its condition, the action, what happens when the same issue fires again, and its limits. Not looked at.

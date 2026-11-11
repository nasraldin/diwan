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
- **Where it lives in the app.** No sidebar item or tab is drawn for it; the navigation is undecided.
- Only this one state. The example names, numbers and dates are invented.
- The specification's open decisions are not settled by this drawing.

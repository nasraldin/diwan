# S20 · Automations · الأتمتة

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: approved in direction, planned** ([FR-98](../platform/automations.md)). Not built. Desktop design partly done in DIW-821: see *Design* at the end, including what is not designed yet.

**Purpose:** see and control work that starts by itself: schedules and events, what they did, and what stopped them.

**Where:** a tab of **Agents**, after its existing tabs: **Live · Profiles · Accounts · Runners · Automations · Performance** ([10 §2](../10-ux-and-information-architecture.md#project-and-agents-tabs)).

## Layout
- Yours: each automation with its trigger, what it does, its budget this month, and a switch.
- Recent: firings, including skipped ones and ones refused by policy.
- Add: from a template, or a new one.

## Detail
The editor: when (trigger, days and time with its time zone, what to do if Diwan was off), what it does, its limits, and that it runs under policy.

## States
- An automation paused after repeated failures says so on its row.
- A firing refused by policy names the rule.
- At budget, the full history and the template list are owed.

## Rules
- Figures, sizes, dates and money follow [19 §4](../19-voice-and-copy.md): Western digits in both languages.
- File paths, keys, versions and commit ids are identifiers: never translated, never reordered.
- In Arabic the page mirrors; the tabs start from the right.

## iOS
Not designed.

## Design (Figma — Desktop App › 10 · Lifecycle)
Section `245:1410`, each row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Automations: three automations, recent firings, add
- Automation editor
- Empty: first use, before there is anything to show

Node ids and what was looked at are in the [evidence](../design-evidence/DIW-821/README.md).

Not designed yet: each kind of action; the full history; the template list; at-budget and failing states.

## Desktop UI on this branch

The Automations design preview shows active automations, recent firings and templates. The editor saves schedule or event conditions, actions, and limits in memory so they are visible when you reopen it.

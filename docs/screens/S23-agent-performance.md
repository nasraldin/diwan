# S23 · Agent performance · أداء الوكلاء

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: approved in direction, planned** ([FR-102](../platform/agent-performance.md)). Not built. Desktop design partly done in DIW-840: see *Design* at the end, including what is not designed yet.

**Purpose:** see, as counted figures, which agent and model does which kind of work well, and act on a suggestion.

**Where:** a tab of **Agents**, after its existing tabs: **Live · Profiles · Accounts · Runners · Automations · Performance** ([10 §2](../10-ux-and-information-architecture.md#project-and-agents-tabs)).

## Layout
- Figures by agent and model for one kind of work, each with its sample size.
- *Not enough work yet* where the sample is too small to say anything.
- A suggestion with its evidence.

## Detail
A suggestion: the evidence with sample sizes and what it does not show, the change to the profile's chain and its cost, accept and dismiss.

## States
- No figure is shown without its sample size.
- Rebuilding the figures is owed.

## Rules
- Figures, sizes, dates and money follow [19 §4](../19-voice-and-copy.md): Western digits in both languages.
- File paths, keys, versions and commit ids are identifiers: never translated, never reordered.
- In Arabic the page mirrors; the tabs start from the right.

## iOS
Not designed.

## Design (Figma — Desktop App › 10 · Lifecycle)
Section `246:2414`, each row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Performance: figures for one kind of work, a suggestion
- Suggestion detail
- Empty: first use, before there is anything to show

Node ids and what was looked at are in the [evidence](../design-evidence/DIW-840/README.md).

Not designed yet: other kinds of work; the period and project filters in use.

## Desktop UI on this branch

The Agent Performance design preview shows results by agent and model with sample sizes, review rounds and cost. The rebuilding state keeps earlier figures visible. A suggestion includes its evidence, limits and proposed change.

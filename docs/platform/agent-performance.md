# How well agents do

[AI evaluation](../diwan/ai-benchmarks.md) separates attributable faults, cohort confidence and cost per accepted task. No silent upgrades.

**[Supervision target](../diwan/supervision.md#choosing-a-worker).** Use scope-filtered outcomes, sample size and accepted cost. Give new workers bounded low-risk trials.

**[Current contract](../diwan/README.md).** Attribute outcomes by agent, skill, model, runtime and device. Preserve a single budget across attempts. Prior implementation choices below apply only where compatible.

**Status:** approved in direction by the owner on 11 November 2026 (lifecycle gap G8); not implemented. Community scope. Requirement FR-102. Tasks DIW-840–842, in the [implementation plan](../superpowers/plans/2026-11-11-lifecycle-gaps.md). The open decisions at the end are settled in each task before code.

**Scope diagram:** [from the record to a suggestion](#from-the-record-to-a-suggestion) below; it reads the same run and event data as [data ownership](../architecture/data.md#who-owns-which-data).

## Purpose

Diwan can run several agents and models, and the owner chooses which does what. Today that choice is a guess. Diwan already records what each run cost, whether its work passed review and testing the first time, and how often a person had to step in. This turns that record into evidence for choosing.

## What exists today

| | Today |
|---|---|
| Metrics named for a retro | Listed in [05 §8](../05-agentic-scrumban.md#8-metrics-shown-in-usage--retro); no screen or computation specified |
| Profile chains | Specified ([06](../06-agents-and-providers.md)); set by hand |
| Activity and insights | Specified ([FR-94](activity-and-library.md)): about the owner, not the agents |

## What it adds

### What is measured

For each agent profile and each model, by kind of work (the work item type and the labels the owner chooses):

- first-pass rate: work that passed review and testing without being sent back;
- review rounds and rework;
- time from start to done, and time waiting for a person;
- cost per finished item;
- handoffs after a limit, and failures by cause;
- how often a person intervened.

### Rules

- **Counted from the record.** No model judges another model's work here.
- **Sample size is shown.** A figure from fewer than a minimum number of items (default 10) is shown as *not enough work yet*, never as a percentage.
- **Like with like.** Comparisons are within the same kind of work; an agent given the hard tasks is not ranked against one given the easy ones without that being visible.
- **Suggestions, never silent changes.** Diwan may suggest a change to a profile's chain ("for bug fixes, this model passes first time more often and costs less"). Accepting it is the owner's choice and a recorded change.
- **Private to the installation.** Nothing is sent anywhere, and nothing here judges people.

## Domain and contracts

Additive; names are settled in each task's contract review.

- **Roll-up** per profile, model and kind of work, a projection of the event log like the usage roll-up.
- **Suggestion:** a proposed chain change with the figures behind it.
- **Setting:** the minimum sample.

## From the record to a suggestion

```mermaid
flowchart LR
  events[("Runs, reviews, tests,<br/>handoffs, interventions")]
  roll["Roll-up<br/>by profile, model, kind of work"]
  view["Agents screen:<br/>figures with sample sizes"]
  suggest["Suggestion<br/>with its evidence"]
  owner(["Owner"])
  chain["Profile chain"]

  events --> roll --> view
  roll --> suggest --> owner
  owner -->|"accepts"| chain
```

## Security

- Figures follow the project's access rules once teams exist.
- A suggestion can only propose; changing a chain goes through the settings path.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| Too little work | *Not enough work yet* |
| A run did not report its model | Counted under the profile only |
| The roll-up is behind | The screen says it is rebuilding |

## Acceptance evidence

- Figures equal a recount from the events for a fixture project.
- Nine items show no percentage; ten do.
- A suggestion names the figures and sample sizes behind it and changes nothing until accepted.
- No model is called to produce any figure.

## Open decisions

1. **The minimum sample.** Proposed: 10.
2. **Kinds of work.** Proposed: work item type by default; labels the owner adds.

## Out of scope

Public benchmarks. Scoring people. Automatic changes to chains.

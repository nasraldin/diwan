# Estimating and forecasting

**[Supervision target](../diwan/controls.md).** Report remaining cost and uncertainty separately from committed funds. Simulations cannot reserve capacity.

**Status:** approved in direction by the owner on 11 November 2026 (lifecycle gap G3); not implemented. Community scope. Requirement FR-105. Tasks DIW-851–853, in the [implementation plan](../superpowers/plans/2026-11-11-lifecycle-gaps.md). The design choices below are settled. Implementation remains pending.

**Scope diagram:** [how a forecast is made](#how-a-forecast-is-made) below; it reads completed work from [data ownership](../architecture/data.md#who-owns-which-data).

## Purpose

People ask when something will be done. Diwan has the history to answer honestly: how long work of each kind has actually taken, and how much the owner's accounts and machines can do. This gives a forecast as a range, and says when there is too little history to give one.

## What exists today

| | Today |
|---|---|
| Sizes on tasks | S, M, L by hand ([15](../15-roadmap-and-tasks.md)) |
| Lead and cycle time | Named as retro metrics ([05 §8](../05-agentic-scrumban.md#8-metrics-shown-in-usage--retro)) |
| Forecasts and capacity | Not specified |

## What it adds

- **History.** For finished work: time in each column, by work item type and size.
- **A forecast is a range.** For a set of work (a sprint, an epic, a release): the dates by which it is done in half, most and nearly all of a large number of replays of past throughput. It is shown as a range with those three points, never as one date.
- **Not enough history** (fewer than a minimum number of finished items of that kind) shows no forecast and says how many more are needed.
- **Capacity.** What limits throughput today: account limits and their reset times, machines and how many runs each takes, work waiting for a person. The forecast states which limit it assumed.
- **Sizes are learned.** Diwan suggests a size for a new item from similar finished work; the person decides.
- **Counted, not predicted by a model.** The method is fixed and documented, so the same history gives the same forecast.
- A forecast is information. It changes no plan, priority or deadline by itself.

## Domain and contracts

Additive; names are settled in each task's contract review.

- **Roll-up:** cycle times by type and size, a projection of the event log.
- **`Forecast`**: the work set, the three dates, the history used, the capacity assumed, when it was computed.
- **Setting:** the minimum history.

## How a forecast is made

```mermaid
flowchart LR
  done[("Finished work<br/>times by type and size")]
  enough{"Enough history?"}
  replay["Replay past throughput<br/>many times"]
  range["Forecast as a range:<br/>half, most, nearly all"]
  none["No forecast:<br/>how many more items are needed"]
  cap["Capacity assumed:<br/>limits, machines, waiting"]

  done --> enough
  enough -->|"yes"| replay --> range
  enough -->|"no"| none
  cap --> replay
```

## Security

- Forecasts follow project access.
- Nothing leaves the installation.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| History is too short | No forecast, with the count needed |
| The work set has unsized items | They are counted with the suggested size, and the forecast says so |
| A limit changes | The forecast is marked out of date until recomputed |

## Acceptance evidence

- The same history always gives the same range.
- Below the minimum, no date is shown.
- A forecast names the capacity it assumed.
- A size suggestion cites the finished items it came from.

## Decisions from the cross-domain review

Settled for the [target design](../diwan/review-connections.md#p30). Require at least 20 comparable completed items and show the 50th, 85th and 95th percentiles.

## Out of scope

Deadlines and commitments. Portfolio forecasting across organisations (Enterprise).

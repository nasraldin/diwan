# Automations: schedules and triggers

**[Supervision target](../diwan/supervision.md).** Scheduled missions must recheck grant expiry, limits and duplicate timer IDs before dispatch.

**Status:** approved in direction by the owner on 11 November 2026 (lifecycle gap G6); not implemented. Community scope. Requirement FR-98. Tasks DIW-821–825, in the [implementation plan](../superpowers/plans/2026-11-11-lifecycle-gaps.md). The open decisions at the end are settled in each task before code.

**Scope diagram:** [how an automation fires](#how-an-automation-fires) below; they start the workflows in the [supervision components](../architecture/target-architecture.md#supervision-components-planned).

## Purpose

A factory runs without someone pressing a button for each job. An automation is a rule the owner writes once: when this happens, or at this time, do that. Diwan has two fixed schedules today (a drift check and a weekly summary); this lets the owner define their own, with the same policy, budgets and visibility as everything else.

## What exists today

The desktop example validates the draft before saving. The maximum number of concurrent runs or monthly work items must be a positive whole number.

| | Today |
|---|---|
| Fixed schedules | Specified: drift check daily, catch-up and retro ([03 §2.2](../03-architecture.md#22-workflow-engine-temporal)) |
| Schedules or triggers the owner defines | Not specified |
| Durable timers | Persist timers across restart. Compare workflow adapters under [the recovery gates](../diwan/delivery.md). |

## What it adds

### An automation

| Part | What it is |
|---|---|
| **Trigger** | A schedule (times and days in a named time zone), or an event: something in Diwan (a work item created, a run failed, a finding opened), something from a code host (an issue, a failed check, a comment), or an alert from a connector |
| **Conditions** | Optional filters on the event: project, labels, branch, severity |
| **Action** | One of: create a work item from a template; start a run with a named agent profile and prompt; run a test plan; run a scan; send a notification |
| **Limits** | A budget per period, a maximum number running at once, a minimum gap between runs |
| **Scope** | Workspace or project |

### Rules

- **An automation is policy, not a back door.** Creating or changing one is a policy change. Each firing is the action `automation.run`, and the work it starts passes the same policy as work a person starts. An automation cannot do what its creator could not.
- **Visible and stoppable.** Every automation is listed with its next run, its last runs and what each one started. Pause one, or all (the existing Pause all covers them).
- **No loops.** Work started by an automation is marked with it. An event caused by that work does not fire the same automation again, and a chain of automations stops at a depth of three.
- **Missed runs.** After the server was down, a schedule either runs once or skips, as the automation says. It never runs every missed time.
- **Budgets hold.** At its budget an automation stops and tells the owner; it does not borrow from the project.
- **Deterministic.** Triggers and conditions are code and data. No model decides whether an automation fires.
- **Untrusted events.** The text of an issue or a comment that triggers an automation is data handed to the run, never an instruction to Diwan.

## Domain and contracts

Additive; names are settled in each task's contract review.

- **`Automation`**: trigger, conditions, action, limits, scope, state (active, paused), creator.
- **`AutomationRun`**: when, why (the schedule time or the event), what it started, outcome, cost.
- **Action:** `automation.run`, and `automation.change` treated as a policy change.
- **Workflow:** one durable schedule per timed automation; event automations are evaluated when an event is appended.

## How an automation fires

```mermaid
flowchart LR
  clock["Schedule"]
  event["Event<br/>Diwan, code host, alert"]
  match["Match trigger<br/>and conditions"]
  limits{"Within budget,<br/>gap and depth?"}
  policy["Policy engine<br/>automation.run"]
  act["Action:<br/>work item, run, test, scan, notice"]
  record[("Automation runs")]
  normal["The normal flow,<br/>under the normal policy"]

  clock --> match
  event --> match
  match --> limits
  limits -->|"no"| skipped["Skipped, with the reason"]
  limits -->|"yes"| policy
  policy -->|"allowed"| act
  policy -->|"ask"| approval["Approval"]
  approval --> act
  act --> record
  act --> normal
  skipped --> record
```

## Security

- Changing an automation needs the same permission as changing policy, and a recent sign-in.
- An automation runs with its scope's permissions and never with a person's session.
- Incoming webhook events are verified by their signature before they can trigger anything.
- Event text passed to a run is marked as untrusted content.

## Failure behaviour

| Failure | Behaviour |
|---|---|
| The server was down at the scheduled time | Runs once or skips, by the automation's setting; recorded either way |
| The action is refused by policy | Recorded as refused with the rule; the automation stays active |
| Budget reached | Paused, with a notification |
| The same event arrives twice | Fires once: the event's id is the key |
| An automation keeps failing | Paused after five consecutive failures, with a notification |

## Acceptance evidence

- A weekly schedule starts a run in its time zone across a daylight-saving change.
- An issue labelled *bug* on a code host creates a work item once, even when the webhook is delivered twice.
- Work started by an automation does not fire that automation again.
- After a restart that spans a scheduled time, exactly one run or none happens, as set.
- An automation at its budget stops and does not spend the project's budget.
- Pause all stops every automation within ten seconds.

## Open decisions

1. **Default for missed runs.** Proposed: run once.
2. **Who may create automations** once teams exist. Proposed: whoever may change policy in that scope.
3. **A library of ready-made automations** (weekly dependency update, nightly tests). Proposed: yes, as templates the owner turns on.

## Out of scope

A general workflow builder with branching. Automations that act outside Diwan's action catalog.

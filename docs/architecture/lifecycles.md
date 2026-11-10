# Lifecycles

> State machines. The run lifecycle is drawn from the code: `RunState` and `RunPauseReason` in `packages/contracts/src/entities/run.ts`, `applyRunEvent` in `apps/server/src/runs/projection.ts`, the run routes in `apps/server/src/routes/runs.ts` and `reconcile.ts`. The work item and approval lifecycles are planned; their specification is [04 §3](../04-domain-model.md#3-state-machines).

## Run

```mermaid
stateDiagram-v2
  [*] --> starting: owner starts a run, or resumes one
  starting --> failed: machine refused or unreachable
  starting --> running: first progress event
  queued --> running: first progress event
  running --> waiting: question
  waiting --> running: progress event
  starting --> rate_limited: rate_limited event
  running --> rate_limited: rate_limited event
  waiting --> rate_limited: rate_limited event
  running --> paused: owner pause, runner stopping, outbox full, machine lost or removed
  waiting --> paused
  starting --> paused
  rate_limited --> paused: machine pauses it (reason rate_limited)
  running --> succeeded: finished
  running --> failed: finished
  running --> cancelled: finished, or owner stop
  waiting --> cancelled: owner stop
  paused --> cancelled: owner stop
  paused --> handed_off: owner resumes, a new run continues it
  failed --> handed_off: owner retries, a new run continues it
  succeeded --> [*]
  cancelled --> [*]
  handed_off --> [*]
  failed --> [*]
```

| Rule | Where |
|---|---|
| `handed_off`, `succeeded`, `failed` and `cancelled` are ended; no event changes an ended run | `ENDED` in `projection.ts` |
| Progress (`started`, `activity`, `tool_call`, `command`, `file_changed`) moves `queued`, `starting` or `waiting` to `running` | `applyRunEvent` |
| `question` moves to `waiting` and `rate_limited` to `rate_limited`, unless the run is ended or paused | `applyRunEvent` |
| `paused` sets the reason (`requested`, `runner_stopping`, `outbox_full`, `rate_limited`, `machine_lost`, `machine_revoked`) and marks the machine done; the machine's reason replaces a server-side `machine_lost` | `applyRunEvent`, `reconcile.ts` |
| `finished` ends any run that has not ended, with its outcome; owner Stop ends any active run as `cancelled` (the diagram shows the common paths only) | `applyRunEvent`, `stopRun` |
| A replayed event (same or lower `seq`) changes nothing | `lastEventSeq` |
| Resume or retry needs the machine to be done with the run, and is refused on a removed machine (`run_machine_removed`) | `resumeRun` in `routes/runs.ts` |
| Resume creates a new run (`handoffFrom` = the old run, same branch and checkpoint) and ends the old one as `handed_off`; if the new run cannot be sent, the old run goes back to how it was | `resumeRun` |
| `queued` exists for the planned dispatcher; nothing creates a queued run yet | `runs.create` starts at `starting` |

[04 §3.2](../04-domain-model.md#32-run-state) adds the planned transitions: provider fallback from `rate_limited` to `handed_off` (DIW-213) and an automatic resume when a limit resets.

## Work item (planned)

```mermaid
stateDiagram-v2
  [*] --> Backlog
  Backlog --> Ready: Definition of Ready met
  Ready --> InProgress: dispatcher starts run
  InProgress --> Review: PR opened
  Review --> InProgress: changes requested
  Review --> QA: review passed
  QA --> InProgress: criteria or CI failed
  QA --> AwaitingYou: gate = ask
  QA --> Done: gate = auto or notify
  AwaitingYou --> Done: approved and merged
  AwaitingYou --> InProgress: denied with note
  Done --> [*]
```

Specified in [04 §3.1](../04-domain-model.md#31-workitem-column); no work item table exists yet (DIW-209, P04).

## Approval (planned)

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Approved
  Pending --> Denied
  Pending --> Expired
  Expired --> Denied: timeout behaviour deny
  Expired --> AutoApproved: timeout behaviour auto-approve
  Expired --> Pending: timeout behaviour escalate
  Approved --> [*]
  Denied --> [*]
  AutoApproved --> [*]
```

Specified in [04 §3.3](../04-domain-model.md#33-approval) and [07](../07-settings-and-policies.md); approvals need the policy engine in the run path first (P03, DIW-403).

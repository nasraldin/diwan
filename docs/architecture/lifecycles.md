# Lifecycles

**[Supervision target](../diwan/supervision.md#task-transitions).** A target task spans attempts. Keep diagnosis, uncertain outcome, rework and verification distinct from the beta run state.

The planned [component lifecycle](../diwan/lifecycle.md) covers managed service startup, idle draining, updates and recovery independently of a run or user session.

**Baseline reference.** The run below is the beta attempt lifecycle. [Logical runs](../diwan/runtime.md) can span attempts.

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
| `finished` records the outcome of an active run. Owner Stop cancels an active run, and a concurrent Pause or Stop preserves a recorded outcome and the runner's confirmation that it saved its checkpoint | `runs.Apply`, `runs.Service` |
| A replayed event (same or lower `seq`) changes nothing | `lastEventSeq` |
| Outbox writes sync file contents on every platform. Windows uses NTFS journaling for directory changes | `durability.syncDirectory`, `syncDir` |
| On shutdown the runner drains queued acknowledgements and waits for outbox removals before it can reopen the same data | `RunnerConnection.stop`, `Outbox.release` |
| On recovery the Go runner checks that each outbox folder agrees with its run metadata. A mismatch stops the load and preserves the queued events for repair | `outbox.Open`, `readMeta` |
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
  Expired --> Escalated: timeout behaviour escalate
  Escalated --> Pending: asked again, more widely
  Approved --> [*]
  Denied --> [*]
  AutoApproved --> [*]
```

Specified in [04 §3.3](../04-domain-model.md#33-approval) and [07](../07-settings-and-policies.md); approvals need the policy engine in the run path first (P03, DIW-403).

## Provider account (planned transitions)

The states are in the contract (`ProviderAccountState` in `packages/contracts/src/entities/provider-account.ts`) and specified in [04 §3.4](../04-domain-model.md#34-provider-account). Today an implicit `localCli` account is created from a machine's tool scan and disabled when its machine is removed; cooling and fallback are DIW-213.

```mermaid
stateDiagram-v2
  [*] --> active: signed-in CLI found, or account added
  active --> cooling: rate_limited, until resetAt
  cooling --> active: reset time reached (ProviderCooldownWorkflow)
  active --> exhausted: monthly cap reached
  exhausted --> active: new period
  active --> error: authentication failed
  cooling --> error: authentication failed
  error --> active: fixed
  active --> disabled: owner, or machine removed
  cooling --> disabled
  exhausted --> disabled
  error --> disabled
  disabled --> active: owner enables it
```

Only an `active` account is chosen for a run or a fallback.

## Runner connection (built)

`RunnerState` in `packages/contracts/src/entities/runner.ts`; `apps/server/src/runners/hub.ts`; [ADR-0015](../adr/0015-runner-identity-and-channel.md).

```mermaid
stateDiagram-v2
  [*] --> Enrolled: private key saved, token used, public key registered
  Enrolled --> offline
  offline --> Authenticating: outbound WebSocket opens
  Authenticating --> offline: signature wrong or no answer
  Authenticating --> online: welcome, then hello with tools and active runs
  online --> offline: silent for 60 s, socket closed, or server restart
  online --> Revoked: owner removes the machine
  offline --> Revoked: owner removes the machine
  Revoked --> [*]
```

On `hello` the server reconciles runs ([scenario 5](scenarios.md#5-a-machine-comes-back-without-the-run-built)). Removing a machine closes its channel with 4401, disables its accounts and pauses its runs as `machine_revoked`. `draining` is in the contract for a planned graceful stop; nothing sets it yet. `Enrolled`, `Authenticating` and `Revoked` describe the channel and the `runners` row, not values of `RunnerState`.

The offline state and its `runner.updated` event commit together. If the write fails after a disconnect, the channel sweeper retries it. A new connection supersedes a pending disconnect.

When the desktop receives an offline `runner.updated` event, it reloads the machine inventory from `GET /v1/runners`. An enrolled machine stays in the response while disconnected, and a revoked machine disappears even if its event arrives after an inventory refresh.

## Session (built)

`apps/server/src/auth`; rules in [03 §2.1a](../03-architecture.md#21a-auth-appsserversrcauth) and [14 §3](../14-security-and-privacy.md#3-owner-authentication).

```mermaid
stateDiagram-v2
  [*] --> Active: sign-in with password, passkey or recovery code
  Active --> Locked: idle for the platform's limit
  Locked --> Active: passkey unlock
  Active --> Active: refresh rotates the token pair
  Active --> Ended: sign-out, device revoked, 30 days without refresh, or refresh token reused
  Locked --> Ended: sign-out, device revoked, or expiry
  Ended --> [*]
```

A locked session answers 401 `session_locked` on owner routes and its streams close with 4423; an ended one closes them with 4401. Credential changes also need a sign-in or unlock in the last 10 minutes (step-up).

## Task status (process)

How a roadmap task moves; the statuses and their evidence are in [docs/15](../15-roadmap-and-tasks.md#task-status) and [engineering standards §9](../engineering/engineering-standards.md#9-task-lifecycle).

```mermaid
stateDiagram-v2
  [*] --> Proposed
  Proposed --> Approved: owner accepts
  Proposed --> Cancelled
  Approved --> Ready: dependencies Done, decisions settled
  Approved --> Deferred
  Deferred --> Approved
  Ready --> InProgress: branch or pull request open
  InProgress --> Blocked: cannot continue
  Blocked --> InProgress: unblocked
  InProgress --> Implemented: merged
  Implemented --> Verified: every criterion has evidence
  Verified --> Done: docs and diagrams match
  Implemented --> NeedsRework: found wrong
  Verified --> NeedsRework
  Done --> NeedsRework
  NeedsRework --> InProgress: the fixing task starts
  Approved --> Superseded: replaced by another task
  NeedsRework --> Superseded
  Done --> [*]
  Cancelled --> [*]
  Superseded --> [*]
```

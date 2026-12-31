# Lifecycles

**[Supervision target](../diwan/supervision.md#task-transitions).** A target task spans attempts. Keep diagnosis, uncertain outcome, rework and verification distinct from the beta run state.

The planned [component lifecycle](../diwan/lifecycle.md) covers managed service startup, idle draining, updates and recovery independently of a run or user session.

**Baseline reference.** The run below is the beta attempt lifecycle. [Logical runs](../diwan/runtime.md) can span attempts.

> See `node/internal/runs` and `node/internal/api` for the beta projection and commands. The work item and approval diagrams describe the target in [04 §3](../04-domain-model.md#3-state-machines).

## Run

```mermaid
stateDiagram-v2
  [*] --> starting: owner starts a run, or resumes one
  starting --> failed: definitive refusal or offline before send
  starting --> starting: missing reply, reconcile without redispatch
  starting --> running: first progress event
  queued --> running: first progress event
  running --> waiting: question
  waiting --> running: progress event
  starting --> rate_limited: rate_limited event
  running --> rate_limited: rate_limited event
  waiting --> rate_limited: rate_limited event
  running --> paused: owner pause, runner stopping, outbox full, machine lost or removed
  waiting --> paused
  starting --> paused: pause during authorization or preparation
  starting --> cancelled: stop before launch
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
| `handed_off`, `succeeded`, `failed` and `cancelled` are ended; late events cannot change a terminal outcome | `runs.IsEnded` |
| Progress (`started`, `activity`, `tool_call`, `command`, `file_changed`) moves `queued`, `starting` or `waiting` to `running` | `runs.Apply` |
| `question` moves to `waiting` and `rate_limited` to `rate_limited`, unless the run is ended or paused | `runs.Apply` |
| `paused` sets the reason (`requested`, `runner_stopping`, `outbox_full`, `rate_limited`, `machine_lost`, `machine_revoked`) and marks the machine done; the machine's reason replaces a server-side `machine_lost` | `runs.Apply`, `node/internal/runs/reconcile.go` |
| If a Pause or Stop misses the runner before its first event, the server returns `runner_unavailable`. Keep tracking the same run. A missing reply cannot confirm cancellation. | `runs.Service` |
| Resume reuses a branch only after a recorded start or checkpoint in that handoff chain. Earlier refusals and pauses require a fresh branch and the original prompt. | `runs.Service.Resume` |
| `finished` records the outcome of an active run. Owner Stop cancels an active run, and a concurrent Pause or Stop preserves a recorded outcome and the runner's confirmation that it saved its checkpoint | `runs.Apply`, `runs.Service` |
| Identical redelivery is idempotent. Reject conflicting replay and withhold ACK after any sequence gap. | Runner channel and outbox |
| Outbox writes sync file contents on every platform. Windows uses NTFS journaling for directory changes | `node/internal/runner/outbox` |
| On shutdown the runner drains queued acknowledgements and waits for outbox removals before it can reopen the same data | `Connection.Stop`, `Outbox.Release` |
| On recovery the Go runner checks that each outbox folder agrees with its run metadata. A mismatch stops the load and preserves the queued events for repair | `outbox.Open`, `readMeta` |
| Resume or retry needs the machine to be done with the run, and is refused on a removed machine (`run_machine_removed`) | `runs.Service.Resume` |
| Resume preserves the checkpoint and hands off the parent. A refused child is the only retryable leaf. An uncertain child stays held. | Go run control and reconciliation |
| `queued` exists for the planned dispatcher; nothing creates a queued run yet | `runs.Store.Create` starts at `starting` |

The planned [provider handoff](scenarios.md#9-a-provider-limit-and-handoff-planned) requires reconciled effects, a fenced predecessor and a current grant. A cooldown ending cannot authorize a new attempt.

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
  QA --> AwaitingYou: protected action or approval required
  QA --> Done: permitted non-protected action completes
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
  Expired --> [*]
  Pending --> Escalated: deadline with escalation policy
  Escalated --> [*]: issue a new request
  Approved --> [*]
  Denied --> [*]
```

Specified in [04 §3.3](../04-domain-model.md#33-approval) and [07](../07-settings-and-policies.md); approvals need the policy engine in the run path first (P03, DIW-403).

## Provider account (planned transitions)

The [provider contract](../../proto/app/domain/v1/provider_account.proto) describes account state. A signed-in CLI can appear as a candidate when its runner has a local authorizer. Losing that capability or signing out removes eligibility. Scanning cannot authorize execution or re-enable a disabled account.

```mermaid
stateDiagram-v2
  [*] --> active: eligible candidate with device authorization gate, or account added
  active --> cooling: rate_limited, until resetAt
  cooling --> active: reset reached and eligibility verified
  active --> exhausted: monthly cap reached
  exhausted --> active: new period
  active --> error: authentication failed
  cooling --> error: authentication failed
  error --> active: eligibility restored, new consent still required
  active --> disabled: owner, or machine removed
  cooling --> disabled
  exhausted --> disabled
  error --> disabled
  disabled --> active: owner enables it
```

An `active` account is eligible for selection. Execution still requires current authorization on the destination.

## Runner connection (built)

See `node/internal/runner/connection`, `node/internal/api` and [ADR-0015](../adr/0015-runner-identity-and-channel.md).

```mermaid
stateDiagram-v2
  [*] --> Enrolled: private key saved, token used, public key registered
  Enrolled --> offline
  offline --> Authenticating: outbound WebSocket opens
  Authenticating --> offline: signature wrong or no answer
  Authenticating --> online: welcome and protocol v1 hello with inventory and active runs
  Authenticating --> offline: unsupported protocol
  online --> offline: silent for 60 s, socket closed, or server restart
  online --> Revoked: owner removes the machine
  offline --> Revoked: owner removes the machine
  Revoked --> [*]
```

On `hello` the server reconciles runs ([scenario 5](scenarios.md#5-a-machine-comes-back-without-the-run-built)). Removing a machine closes its channel with 4401, disables its accounts and pauses its runs as `machine_revoked`. `draining` is in the contract for a planned graceful stop; nothing sets it yet. `Enrolled`, `Authenticating` and `Revoked` describe the channel and the `runners` row, not values of `RunnerState`.

The offline state and its `runner.updated` event commit together. If the write fails after a disconnect, the channel sweeper retries it. A new connection supersedes a pending disconnect.

When the runner stops, it cancels the reconnect loop before taking the current socket for shutdown. A handshake completed before cancellation is included in shutdown. A later handshake closes its own socket. The closing deadline covers sending the close frame and receiving the reply.

When the desktop receives an offline `runner.updated` event, it reloads the machine inventory through the generated `RunnerService.ListRunners` method. An enrolled machine stays in the response while disconnected, and a revoked machine disappears even if its event arrives after an inventory refresh.

## Session (built)

`node/internal/auth`; rules in [03 §2.1a](../03-architecture.md#21a-auth) and [14 §3](../14-security-and-privacy.md#3-owner-authentication).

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

Connect ends a locked stream with `session_locked` and an ended session with `unauthorized`. The API checks on opening and every heartbeat interval, including during continuous traffic and replay. Credential changes require recent sign-in or unlock.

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

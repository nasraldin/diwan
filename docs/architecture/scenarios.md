# Scenarios

**[Supervision target](../diwan/supervision.md#a-21-day-acceptance-exercise).** Exercise an absent member, planner outage, rework, budget pressure and locked release in one mission.

**Baseline reference.** Use the [transfer sequence](../diwan/transfer.md) for current recovery design.

> How the built containers work together, step by step. Sources: the code paths named in each heading, [03 §2.4](../03-architecture.md#24-runner-appsrunner), [17](../17-first-run-and-project-lifecycle.md). The planned end-to-end task flow (dispatcher, review, QA, approval, merge) is [03 §3.1](../03-architecture.md#31-task-execution).

## Scenario index

Every primary journey, where it is drawn, and whether it works today. Planned journeys are specified; none of their code exists.

| Journey | Drawn in | State | Requirement and tasks |
|---|---|---|---|
| Install and first run | [§1](#1-first-run-on-one-mac-built); steps in [17 §2](../17-first-run-and-project-lifecycle.md#2-journey-overview) | Built | US-13, US-14; DIW-106, 107, 111 |
| Detect installed agent CLIs; register a machine | [§2](#2-enrolling-a-machine-built) | Built (the S14 checklist around it is DIW-112) | FR-53, FR-54; DIW-108 |
| Choose the agent and account for a run | [§3](#3-starting-a-run-on-a-local-folder-built) | Built for `localCli` accounts; profiles and fallback chains planned | [06](../06-agents-and-providers.md); DIW-213 |
| Start, watch, pause, resume, retry and stop a run | [§3](#3-starting-a-run-on-a-local-folder-built), [§4](#4-pause-and-resume-built) | Built | DIW-113 |
| A machine or the server restarts | [§5](#5-a-machine-comes-back-without-the-run-built) | Built for runs; workflow resumption needs DIW-210 | [03 §6](../03-architecture.md#6-failure-modes) |
| An agent asks a question | [§6](#6-an-agent-asks-a-question-partial) | Partial | DIW-216 |
| Create or import a project | [§7](#7-creating-a-project-planned); steps in [17 §6.3](../17-first-run-and-project-lifecycle.md#63-provisioning-projectprovisionworkflow) | Planned | US-15, US-16; DIW-205, 206; P24 |
| Plan work: the supervisor proposes, the owner accepts | [target architecture](target-architecture.md#supervision-components-planned) | Planned | DIW-405; P04, P05 |
| Deliver a task end to end: assign, implement, review, QA, approve, merge | [03 §3.1](../03-architecture.md#31-task-execution) | Planned | DIW-210, 404, 406 |
| Approve a protected action | [§8](#8-approving-a-protected-action-planned) | Planned | DIW-403; P03 |
| A provider limit: hand off to another agent | [§9](#9-a-provider-limit-and-handoff-planned) | Planned; the machine-side pause and checkpoint are built | DIW-213 |
| Work offline or with a local model | [§10](#10-offline-and-local-models-planned) | Planned | DIW-509; P30 |
| Run in an isolated environment; several nodes and members | [platform features](platform-features.md#execution-environments) | Planned | P07–P15 |
| Test, promote and release | [platform features](platform-features.md#delivery-and-releases) | Planned | P16–P18, P31–P34 |
| Sync with or migrate from a work system | [platform features](platform-features.md#connectors-sync-and-migration) | Planned | P35–P39 |

## 1. First run on one Mac (built)

`apps/desktop/src/node`, `node/cmd/appnode`

```mermaid
sequenceDiagram
  actor Owner
  participant App as Desktop app
  participant Node as appnode
  participant DB as PostgreSQL
  App->>Node: install or start (A2 "On this Mac")
  Node->>DB: start PostgreSQL and migrate
  Node-->>App: answers on the local socket
  Owner->>App: name, email, password (B1)
  App->>Node: create owner (local socket: no setup code)
  Node->>DB: owner, device, session
  Node-->>App: session tokens
  Owner->>App: set up passkey or skip (B1b)
  Owner->>App: confirm recovery codes are saved (B1c)
  Owner->>App: choose timezone and working hours (B2)
  App->>Node: save profile preferences
  Owner->>App: create workspace (B3)
  App->>Node: save workspace
  App->>App: quit
  Note over Node: the node and the API keep running
```

## 2. Enrolling a machine (built)

`routes/runners.ts`, `apps/runner/src/identity.ts`, `connection.ts`, ADR-0015

```mermaid
sequenceDiagram
  actor Owner
  participant App as Desktop app
  participant API as API server
  participant R as diwan-runner
  participant KC as Keychain
  Owner->>App: add this machine
  App->>API: create enrollment token
  API-->>App: dwe_… token (short-lived, single use)
  Owner->>R: diwan-runner enroll --server URL --token dwe_…
  R->>KC: create and keep Ed25519 private key
  R->>API: register public key with the token
  Note over API: Save the runner and its update event in one transaction
  API-->>R: runner id
  API-->>App: registered runner is offline
  Note over App: Hide used code and keep waiting
  R->>API: connect (WebSocket)
  API-->>R: challenge (nonce)
  R->>API: auth (signature over the nonce)
  API-->>R: welcome
  R->>API: hello (capabilities, tool scan, active runs)
  API-->>App: runner is online
```

## 3. Starting a run on a local folder (built)

`node/internal/api/contract.go`, `node/internal/runs`, `node/internal/runner/{channel,runmgr,outbox}`

```mermaid
sequenceDiagram
  actor Owner
  participant App as Desktop app
  participant API as API server
  participant Hub as RunnerHub
  participant R as Runner
  participant A as Agent CLI
  Owner->>App: folder, prompt, agent
  App->>API: POST start run
  API->>API: authenticate owner, validate absolute folder and account on this machine
  API->>API: create run (starting), publish run.updated
  API->>Hub: startRun(runner, spec)
  Hub->>R: run.start
  R->>R: check Git, capacity, read secrets, make worktree
  R-->>Hub: command.result ok
  API-->>App: 201 run
  R->>A: spawn in the worktree
  loop while the agent works
    A-->>R: output
    R->>R: event, redact, append to outbox (fsync)
    R->>Hub: run.events batch
    Hub->>Hub: verify and lock the assignment until commit
    Hub->>API: EventLog.append + applyRunEvent
    Hub-->>R: run.ack
    API-->>App: run.updated over the event stream
  end
  A-->>R: exit
  R->>R: checkpoint commit, check HANDOFF.md
  R->>Hub: checkpoint, finished
```

Invalid requests create no run. If the machine refuses a valid start, the API marks the run `failed` and returns HTTP 409 with a translation key for a known reason. It omits the machine’s raw text. An unreachable machine leaves a failed run and returns HTTP 502.

## 4. Pause and resume (built)

`Pause` and `Resume` in `node/internal/runs/control.go`

```mermaid
sequenceDiagram
  actor Owner
  participant API as API server
  participant R as Runner
  Owner->>API: pause
  Note over API,R: The Go hub checks for request cancellation before sending
  API->>R: run.pause
  R->>R: stop the agent, checkpoint
  R->>API: paused (requested), machine done
  Owner->>API: resume
  API->>API: refuse unless the machine is done and not removed
  API->>API: new run (handoffFrom = old), old run handed_off
  API->>R: run.start (continues from the checkpoint)
  Note over API,R: if the new run cannot be sent, the old run goes back to how it was
```

## 5. A machine comes back without the run (built)

`node/internal/runs/reconcile.go`

```mermaid
sequenceDiagram
  participant R as Runner
  participant API as API server
  R->>API: hello (active runs: none)
  API->>API: runs the server thinks are active there become paused (machine_lost)
  Note over API: the owner can resume them. A removed machine's runs become paused (machine_revoked) and can only be stopped
```

## 6. An agent asks a question (partial)

```mermaid
sequenceDiagram
  participant A as Agent CLI
  participant R as Runner
  participant API as API server
  actor Owner
  A-->>R: question
  R->>API: question event
  API-->>Owner: run is waiting (Needs you)
  Owner--xAPI: answer: no route yet (DIW-216)
  Note over API,R: RunnerHub.sendToRun and run.send exist, the API route and UI do not
```

## 7. Creating a project (planned)

[17 §6](../17-first-run-and-project-lifecycle.md#6-part-d--project-lifecycle), `ProjectProvisionWorkflow` (DIW-206). Starts when the owner finishes the wizard (S15); needs a workspace, a machine and, unless the project is local-only, a code host connection.

The desktop edits a project draft in the renderer. Review opens the provisioning walkthrough with the current draft and returns to Review when closed. Draft data stays in memory while its workspace stays selected. The sequence below describes the planned submission and provisioning path.

```mermaid
sequenceDiagram
  actor Owner
  participant App as Desktop app
  participant WF as ProjectProvisionWorkflow
  participant Pol as Policy engine
  participant Host as Code host
  participant R as Runner
  Owner->>App: wizard D1–D7, review, create
  App->>WF: start (project spec)
  WF->>WF: step P1 validate name, key, folder
  WF->>Pol: decide(repo.create)
  Pol-->>WF: mode
  WF->>Host: steps P2–P7 repository, first commit, protection, labels, webhooks
  WF->>R: step P8 clone into the home folder
  R-->>WF: clone ready
  WF->>R: step P9 detect the stack, dry-run install and test
  WF->>WF: steps P10–P11 board, policies, budgets, suggestion
  WF-->>App: each step's status, live
  alt a step fails
    WF-->>Owner: stops at that step with a fix-it action
    Owner->>WF: retry (resumes from the failed step)
  end
  WF-->>App: project ready (D8)
```

Each step is idempotent. A created repository is never deleted automatically. The steps `P1`–`P11` here are provisioning steps; plan tasks are written with two digits (`P01`–`P44`).

## 8. Approving a protected action (planned)

[07 §7](../07-settings-and-policies.md#7-approvals), `ApprovalWorkflow` (DIW-403), grants (P03). Starts when `decide()` answers Ask.

```mermaid
sequenceDiagram
  participant TW as TaskWorkflow
  participant Pol as Policy engine
  participant AW as ApprovalWorkflow
  participant N as Notification service
  actor Owner
  TW->>Pol: decide(git.merge, branch main)
  Pol-->>TW: ask (locked at Global), risk high
  TW->>AW: request approval (action, exact input, revision, evidence)
  AW->>N: approval.created
  N-->>Owner: card on every client, with push only up to the allowed risk
  alt approved (biometrics for high risk)
    Owner->>AW: approve
    AW-->>TW: approved
    TW->>TW: re-check the grant against the current revision and policy version
  else denied
    Owner->>AW: deny with a note
    AW-->>TW: denied, the task returns to In Progress
  else timeout
    AW->>AW: apply the timeout behaviour: deny, auto-approve or escalate
  end
```

An approval covers the exact input it showed. If the revision or the policy changed while it waited, it is stale and a new one is requested; it is never treated as an allow.

## 9. A provider limit and handoff (planned)

[03 §3.2](../03-architecture.md#32-rate-limit--handoff), [06 §6](../06-agents-and-providers.md#6-failover), DIW-213. The first three steps are built: the adapter reports the limit, the runner checkpoints, and the run is paused with reason `rate_limited`. Today the owner resumes it by hand.

```mermaid
sequenceDiagram
  participant A as Agent CLI
  participant R as Runner
  participant TW as TaskWorkflow
  participant CW as ProviderCooldownWorkflow
  participant Pol as Policy engine
  participant R2 as Runner (next account)
  A-->>R: limit message
  R->>R: checkpoint commit, update HANDOFF.md
  R->>TW: rate_limited (resetAt), paused
  TW->>CW: account cooling until resetAt
  TW->>Pol: decide(provider.fallback)
  alt auto or notify
    TW->>R2: new run, same branch, handoffFrom the old run
    R2->>R2: read HANDOFF.md first
  else ask
    TW->>TW: request approval, as in scenario 8
  else off
    TW->>TW: the task waits
    CW-->>TW: reset time reached, account active
  end
```

Fallback takes the next active account in the profile's chain; a Reviewer skips the Builder's provider while another remains. The old run ends as `handed_off` ([lifecycles](lifecycles.md#run)).

## 10. Offline and local models (planned)

[01](../01-vision-and-principles.md), [06 §9](../06-agents-and-providers.md#9-working-styles-and-offline-intelligence), [18 §4.5](../18-diwan-assistant.md#45-basic-mode-no-ai-available), DIW-509.

```mermaid
flowchart TB
  need["A step needs a model"]
  local{"Local model<br/>installed and compatible?"}
  cloud{"Cloud account<br/>active and reachable?"}
  runlocal["Run on the local model<br/>nothing leaves the machine"]
  runcloud["Run through the agent CLI<br/>with the owner's account"]
  basic["Assistant: basic mode<br/>deterministic grammar"]
  wait["Task waits, reason shown:<br/>no model available"]
  core["Board, policy, approvals, event log,<br/>exact search: no model needed"]

  need --> local
  local -->|"yes, and the owner chose it"| runlocal
  local -->|"no"| cloud
  cloud -->|"yes, and the owner and policy allow it"| runcloud
  cloud -->|"no, Assistant request"| basic
  cloud -->|"no, agent run"| wait
  core -.-|"always available"| need
```

Deterministic controls never depend on a model or a hosted service. Diwan never switches to a paid provider or downloads a model without the owner's choice. A missing capability is reported as missing; it is never presented as a result.


## 11. Trying desktop workflows with example data

The desktop shell exposes each walkthrough from the corresponding product area. Workflow links use their product path and stay in the walkthrough as the user moves between its screens. The regular pages continue reading the node through the Desktop API. Drafts, simulated approvals, edits, and other walkthrough actions stay in memory in the renderer. Device theme and language controls use the existing UI preferences.

```mermaid
flowchart LR
  workspace[Regular desktop pages] --> api[Desktop API]
  api --> node[Node]
  workspace --> links[Workflow links]
  palette[Command palette] --> links
  links --> workflow[Product walkthrough route]
  workflow --> state[Example data and local UI state]
  workflow --> workspace
  review[New project Review] --> provision[Provisioning walkthrough with current draft]
  provision --> review
  palette --> references[Design references and the original audit index]
```

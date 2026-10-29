# 03 · Architecture

## 1. Three planes

```mermaid
flowchart TB
  subgraph Clients
    D[Desktop app<br/>Electron + React]
    I[iOS app<br/>SwiftUI]
    W[Web<br/>React]
    C[CLI<br/>diwan]
    T[Telegram / WhatsApp / Email]
  end

  subgraph CP[Control plane · self-hosted]
    API[API server<br/>Fastify · REST + WebSocket]
    WF[Workflow engine<br/>Temporal]
    POL[Policy engine]
    NOTI[Notification service]
    DB[(PostgreSQL<br/>state + events)]
  end

  subgraph RUN[Execution plane · runners]
    R1[Runner · MacBook]
    R2[Runner · VPS]
    R3[Runner · Work PC]
  end

  GH[(GitHub<br/>repos · PRs · CI)]
  APNS[APNs]

  D & I & W & C <--> API
  T <--> NOTI
  API <--> DB
  API <--> WF
  WF <--> POL
  WF --> NOTI
  NOTI --> APNS --> I
  R1 & R2 & R3 <-- outbound WebSocket --> API
  WF <-- activities --> R1 & R2 & R3
  R1 & R2 & R3 <--> GH
  API <-- webhooks --> GH
```

| Plane | Responsibility | Holds secrets? | Holds code? |
|---|---|---|---|
| **Clients** | Views and controls. No business logic beyond presentation. | Device token only | No |
| **Control plane** | Source of truth: board, runs, events, policies, approvals, notifications, usage. Orchestrates workflows. | Channel tokens (Telegram, APNs, SMTP), GitHub App key | No (only diffs/summaries for review) |
| **Execution plane** | Runs agent CLIs/SDKs in isolated worktrees, enforces runtime policy, streams events. | Provider API keys, git credentials (OS keychain) | Yes |

**Rule:** desktop, iOS and web never talk to each other. They all talk to the control plane, which is why they always show the same thing.

## 2. Components

### 2.1 API server (`apps/server`)
- REST (OpenAPI generated from Zod schemas in `packages/contracts`) + WebSocket stream of events.
- Auth: device pairing tokens (single user). All traffic over Tailscale.
- Publishes every state change as an event on the WebSocket (`task.updated`, `run.event`, `approval.created`, `notification.created`, …).
- Sends APNs pushes and exposes webhooks for GitHub and Telegram.

### 2.2 Workflow engine (`apps/workflows`, Temporal)
- One **TaskWorkflow** per work item that enters Ready: `assign → implement → review → qa → gate → merge → done`, with retries, timers and signals.
- One **DispatcherWorkflow** per project: watches dependency-ready tasks and capacity; starts TaskWorkflows.
- **ApprovalWorkflow**: waits on a signal (approve/deny) or a timer (timeout behaviour).
- **ProviderCooldownWorkflow**: timer until reset time, then marks account Active and nudges dispatcher.
- **PlannerWorkflow**: invokes the planner agent, validates its JSON proposal, waits for user acceptance.
- Activities run on runners (`agent.run`, `git.*`) or on the server (`policy.decide`, `notify.send`, `github.*`).

### 2.3 Policy engine (`packages/policy`)
- Pure function `decide(action, context) → { mode, reason, matchedRule, lockedAt }`.
- Used by workflows before every step and compiled into runner-side rules (see [07](07-settings-and-policies.md)).

### 2.4 Runner (`apps/runner`)
- Node daemon per machine, connects outbound to the server; registers capabilities (adapters installed, OS, max concurrency, repos available).
- Creates a **git worktree per run** (`.diwan/worktrees/<task-key>-<run-id>`), compiles skills, injects secrets, starts the adapter, streams normalised events, enforces command/path rules via agent hooks and its own wrapper.
- On finish/limit/pause: checkpoint commit + `HANDOFF.md` update + push branch.

### 2.5 Adapters (`packages/adapters/*`)
Uniform interface, one per agent:

```ts
interface AgentAdapter {
  id: 'claude-code' | 'codex' | 'opencode' | 'gemini-cli' | string;
  detect(): Promise<AdapterInfo>;             // installed? version? auth ok?
  start(run: RunSpec): AsyncIterable<RunEvent>; // headless execution
  send(runId: string, message: string): Promise<void>; // answer / redirect
  pause(runId: string): Promise<void>;
  stop(runId: string): Promise<void>;
}
```

Normalised `RunEvent` types: `started`, `activity` (plain-language summary), `tool_call`, `file_changed`, `command`, `question`, `usage`, `rate_limited { resetAt }`, `checkpoint`, `finished { outcome }`, `error`.

### 2.6 Notification service (`apps/server/notifications`)
Subscribes to domain events, applies routing rules, renders per-channel templates (EN/AR), delivers through channel adapters, records delivery log, handles inbound replies (Telegram callbacks, email links). See [08](08-notifications.md).

### 2.7 Clients
- **Desktop** (`apps/desktop`): Electron + React. Can also host a local runner, so a single MacBook works without a VPS.
- **Web** (`apps/web`): the same React app (shared `packages/ui`) built for the browser; no terminals.
- **iOS** (`apps/ios`): SwiftUI; generated Swift client from OpenAPI; APNs; ActivityKit; WidgetKit.
- **CLI** (`apps/cli`): thin client over the same API.

## 3. Key flows

### 3.1 Task execution

```mermaid
sequenceDiagram
  participant Disp as Dispatcher
  participant TW as TaskWorkflow
  participant Pol as Policy
  participant Run as Runner+Adapter
  participant GH as GitHub
  participant U as You

  Disp->>TW: start(task) when dependency-ready & capacity
  TW->>Pol: decide(agent.run.start)
  Pol-->>TW: auto
  TW->>Run: implement(task, profile=Builder)
  Run-->>TW: events… checkpoint, finished(success)
  TW->>Run: git.push + open PR
  TW->>Run: review(task, profile=Reviewer, other provider)
  Run->>GH: PR review comments
  GH-->>TW: CI status (webhook)
  TW->>Run: qa(task, profile=QA) → criteria evidence
  TW->>Pol: decide(git.merge, branch=main)
  Pol-->>TW: ask (locked at Global)
  TW->>U: Approval card (all clients + push/Telegram)
  U-->>TW: approve (Face ID)
  TW->>GH: merge
  TW-->>Disp: task Done → unblock dependants
```

### 3.2 Rate limit & handoff
1. Adapter emits `rate_limited { resetAt }`.
2. Runner checkpoints: commit WIP, update `HANDOFF.md`, push branch.
3. Workflow marks provider account **Cooling until resetAt** (ProviderCooldownWorkflow).
4. Policy `provider.fallback` decides: Auto/Notify → next provider in chain; Ask → approval; Off → task waits.
5. New run starts on the same branch with the handoff note as its first context.
6. Notification (Info by default): *"Claude limit reached — Codex took over AJR-142."*

### 3.3 Question from an agent
Adapter emits `question` → run status *Waiting* → task shows **Needs you** → notification with inline answer (iOS, Telegram) → answer delivered via `adapter.send` → run resumes. Other tasks keep running.

## 4. Data & storage

| Store | Content | Retention |
|---|---|---|
| PostgreSQL | Workspaces, projects, work items, runs, approvals, policies, settings (versioned), notifications, usage, audit events | Forever (small) |
| PostgreSQL `events` table | Append-only event log (source for projections and audit) | Forever; run logs compacted after 90 days |
| Object storage (local disk / MinIO) | Full run logs, screenshots, artifacts | 90 days default |
| Temporal | Workflow histories | Per Temporal retention (30 days) |
| Runner disk | Worktrees, local logs | Cleaned after merge |

## 5. Deployment (personal)

```
homelab / VPS (Docker Compose)
├─ postgres
├─ temporal + temporal-ui
├─ diwan-server   (API, workers for server-side activities, notifications)
└─ minio          (optional, artifacts)

each dev machine
└─ diwan-runner  (launchd service) — or embedded in the desktop app

network: Tailscale tailnet (server, runners, iPhone, laptop)
```

Backups: nightly `pg_dump` + Temporal persistence to the existing homelab backup target.

## 6. Failure modes

| Failure | Behaviour |
|---|---|
| Runner machine sleeps/offline | Runs on it pause (heartbeat timeout); dispatcher may resume on another runner from the last checkpoint if the repo is available there |
| Server restarts | Temporal resumes workflows; runners reconnect and replay buffered events |
| Provider outage / limit | Cooling + fallback per policy |
| Planner output invalid | Rejected by schema validation; retried with a different provider; never applied partially |
| GitHub unavailable | PR/merge steps retry with backoff; task shows *Waiting on GitHub* |
| Phone offline | Approvals wait; escalation to the next channel per routing |

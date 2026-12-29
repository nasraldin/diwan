# Target architecture

[Communication target](../diwan/communication.md) · Use local IPC or an authorized remote service. Enroll runners outbound and fence leadership on failover.

[ADR-0034](../adr/0034-knowledge-graph.md) settles graph selection. See the [current projection diagram](../diwan/graph.md#data-flow) for both placements.

[ADR-0033](../adr/0033-diwan.md) supersedes the previous target. Use [current diagrams](README.md) for new implementation decisions.

<details>
<summary>Earlier design and beta reference · retained for traceability only</summary>

> C4 levels 2 and 3 for the **approved target**. Almost everything on this page is **planned**: it shows where the built containers ([containers](containers.md)) are going, so a task can be placed before its code exists. Sources: [03 §2](../03-architecture.md#2-components), [03 §8](../03-architecture.md#8-approved-platform-ownership), [ADR-0002](../adr/0002-temporal-for-orchestration.md), [ADR-0003](../adr/0003-deterministic-dispatcher.md), [ADR-0005](../adr/0005-policy-engine.md), [ADR-0017](../adr/0017-platform-data-and-orchestration.md)–[0019](../adr/0019-evidence-and-platform-automation.md). Related tasks: DIW-201–221, DIW-301, DIW-401–409 and plans P03–P44 ([traceability](traceability.md)).

Solid boxes exist in the source today; dashed boxes are planned. Nothing here is a new service that the documents above do not already name.

## Target containers

```mermaid
flowchart LR
  subgraph clients["Clients: present state, request typed actions"]
    desktop["Desktop app<br/>built"]
    mobile["iOS, iPadOS, web, CLI<br/>planned"]
    channels["Telegram, email, push<br/>planned"]
  end

  subgraph control["Control plane: the authority for work, policy and approvals"]
    server["API server<br/>built"]
    wf["Workflow worker<br/>product workflows planned"]
    temporal["Temporal service<br/>started, no workflows"]
    policy["Policy engine<br/>packages/policy · built, not yet called"]
    assistant["Assistant service<br/>planned"]
    notify["Notification service<br/>planned"]
    hosts["Code host connectors<br/>packages/codehosts · scaffold"]
    pg[("PostgreSQL<br/>work, policy, approvals,<br/>assignments, event log<br/>built")]
    objects[("Artifact store<br/>local disk or MinIO<br/>planned")]
    neo[("Neo4j<br/>rebuildable knowledge graph<br/>planned")]
  end

  subgraph exec["Execution plane: every machine or node"]
    runner["Runner daemon<br/>built"]
    env["Isolated environment<br/>VM or container<br/>planned (P07–P13)"]
    agent["Agent CLI<br/>built for Claude Code, Codex"]
  end

  ext["Code hosts, work systems,<br/>delivery targets<br/>planned"]

  desktop --> server
  mobile -.-> server
  channels -.-> notify
  server --> pg
  server -.-> wf
  wf -.-> temporal
  temporal --> pg
  wf -.-> policy
  wf -.-> notify
  wf -.-> hosts
  server -.-> assistant
  assistant -.->|"typed tools, under policy"| server
  server -.-> objects
  pg -.->|"outbox, idempotent projection"| neo
  runner -- "outbound WebSocket" --> server
  runner --> agent
  runner -.-> env
  env -.-> agent
  hosts -.-> ext
  runner -.->|"scoped credentials stay on the node"| ext

  classDef planned stroke-dasharray: 5 5
  class mobile,channels,wf,assistant,notify,hosts,objects,neo,env,ext planned
```

| Container | Responsibility | Technology | Owns | Talks to | If it fails |
|---|---|---|---|---|---|
| API server | Accepts every authoritative change; serves clients and runners | Fastify, Zod contracts | Nothing itself: state is in PostgreSQL | Clients (HTTPS, WebSocket), runners (WebSocket), PostgreSQL | Clients reconnect and replay the event log from their last `seq`; runners replay their outbox |
| Workflow worker | Runs the durable workflows: task, dispatcher, approval, cooldown, provisioning | Go engine in `node/internal/flows/temporal` | Workflow code; history is in Temporal | Temporal, policy engine, `RunnerHub` in the server, connectors | Temporal resumes workflows from history after a restart |
| Temporal service | Durable timers, retries and workflow history | Temporal open-source server; `start-dev` on the desktop | Workflow history, in its own PostgreSQL databases | Workflow worker | Workflows wait; no state is lost. Production operation still needs evidence (P01, P44) |
| Policy engine | Decides Off, Ask, Notify or Auto for an action | Pure TypeScript | Nothing: rules are stored in PostgreSQL | Called in process by the worker, the server and the runner | Cannot fail open: an invalid input is a refusal |
| PostgreSQL | The one operational authority | PostgreSQL, Drizzle | Work, runs, policies, approvals, assignments, the event log | Server, Temporal | Nothing is accepted; health turns 503 |
| Neo4j | Architecture and project knowledge | Neo4j Community baseline or lightweight relational placement | A projection that can be rebuilt from PostgreSQL and source | Projection jobs only | Intelligence is stale or unavailable; work and security are unaffected ([ADR-0017](../adr/0017-platform-data-and-orchestration.md)) |
| Artifact store | Run logs, screenshots, evidence | Local disk or MinIO | Immutable content by digest (P26) | Server, runners | Evidence cannot be attached; gates that need it stay closed |
| Runner daemon | Executes authorised work on one machine | Node | The home folder, worktrees, the outbox | Server (outbound only), agent CLIs, environments | Runs pause as `machine_lost` and can be resumed |
| Isolated environment | The sandbox an agent works in | Tart, QEMU, KVM by capability ([ADR-0018](../adr/0018-node-authority-and-isolated-execution.md)) | A disposable checkout; work is exported before cleanup | Runner only | The attempt fails; exported work survives (P08) |

Open decisions that keep parts of this diagram **proposed**: the Neo4j version and packaging (P01, P28); the semantic search store, where pgvector is proposed and not selected (P30); production Temporal operation (P01, P44); the artifact store's backend (P26).

## Supervision components (planned)

How the control plane assigns and verifies work. Sources: [03 §2.2](../03-architecture.md#22-workflow-engine-temporal), [05 §5](../05-agentic-scrumban.md#5-who-picks-the-next-task), [06 §6](../06-agents-and-providers.md#6-failover), [07 §6](../07-settings-and-policies.md#6-policy-engine). Tasks: DIW-210, DIW-213, DIW-401–406; P03–P06.

```mermaid
flowchart TB
  board["Board and work items<br/>PostgreSQL · DIW-209, P04"]
  dispatcher["DispatcherWorkflow<br/>one per project · deterministic<br/>DIW-404"]
  task["TaskWorkflow<br/>one per work item<br/>assign, implement, review, QA, gate, merge<br/>DIW-210, DIW-406"]
  planner["PlannerWorkflow<br/>model proposes, schema validates,<br/>the owner accepts · DIW-405"]
  decide["decide()<br/>packages/policy · built"]
  approval["ApprovalWorkflow<br/>signal or timeout<br/>DIW-403"]
  cooldown["ProviderCooldownWorkflow<br/>timer until reset<br/>DIW-213"]
  hub["RunnerHub<br/>apps/server · built"]
  codehost["CodeHost connector<br/>DIW-201–203"]
  notify["Notification service<br/>DIW-301"]

  board -->|"ready and unblocked"| dispatcher
  planner -.->|"accepted items"| board
  dispatcher -->|"capacity, WIP, path overlap"| task
  task -->|"before every step"| decide
  decide -->|"ask"| approval
  approval --> notify
  task -->|"start, send, pause, stop"| hub
  task --> codehost
  task -->|"rate_limited"| cooldown
  cooldown -->|"account active again"| dispatcher
  task -->|"done: unblock dependants"| board

  classDef planned stroke-dasharray: 5 5
  class board,dispatcher,task,planner,approval,cooldown,codehost,notify planned
```

- The dispatcher and every gate are code, never a model's judgement ([ADR-0003](../adr/0003-deterministic-dispatcher.md)). The planner is the only model call here, and its output is a proposal.
- Runners are not Temporal workers: workflows reach them through `RunnerHub` ([ADR-0015](../adr/0015-runner-identity-and-channel.md)).
- Today the desktop calls `RunnerHub` directly from the run routes, with no workflow and no `decide()` call ([security](security.md)).

## Assistant and notifications (planned)

Sources: [18](../18-diwan-assistant.md), [08](../08-notifications.md), [ADR-0009](../adr/0009-assistant-with-basic-mode.md). Tasks: DIW-217–220, DIW-301–308, DIW-409; P05.

```mermaid
flowchart LR
  user(["Owner"])
  panel["Assistant panel S16<br/>and channels"]
  router["Per-message routing<br/>quick or deep, account,<br/>mid-turn fallback"]
  basic["Basic mode<br/>deterministic grammar,<br/>no model"]
  tools["Typed tools<br/>diwan.query, form fill,<br/>actions as cards"]
  decide["decide()"]
  api["API server"]
  events[("Event log")]
  rules["Routing rules<br/>severity, quiet hours"]
  deliver["Channel adapters<br/>in-app, APNs, Telegram, email"]

  user --> panel
  panel --> router
  router -->|"no account available"| basic
  router --> tools
  basic --> tools
  tools -->|"every action"| decide
  decide -->|"allowed or confirmed"| api
  api --> events
  events --> rules
  rules --> deliver
  deliver --> user

  classDef planned stroke-dasharray: 5 5
  class panel,router,basic,tools,rules,deliver planned
```

The Assistant has no path around the policy engine: a model proposes through a typed tool, and deterministic code commits ([ADR-0019](../adr/0019-evidence-and-platform-automation.md)). A policy change is always Ask.

</details>

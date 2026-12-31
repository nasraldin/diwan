# 03 · Architecture

[Workflow automation](diwan/workflows.md) · Keep one authority per run.

[Interaction Engine](diwan/interaction.md) · Start workers on demand.

[Infrastructure Engine](diwan/infrastructure.md) · Use event-driven Rust modules and lazy adapters.

[Delivery Engine](diwan/devops.md) · Use modular Rust and one authoritative writer per resource.

[Quality Engine](diwan/quality.md) · Coordinate trusted verification in the modular Rust core.

[Execution environments](diwan/environments.md) · Load provider adapters on demand.

[Project architecture](diwan/projects.md) · Use modular Rust for the target. The Go runner notes below describe beta behavior.

[Session architecture](diwan/sessions.md) · Treat device attachments as disposable.

[Workspace architecture](diwan/ui-design.md) · Separate semantic views, shared state and renderers.

[Identity architecture](diwan/identity.md) · Separate personal identity, server account, organization and team membership.

[Recovery architecture](diwan/recovery.md) · Use one verified recovery boundary across participating stores.

[Distribution architecture](diwan/distribution.md) · Install units independently with a single authority per component.

[Reliability architecture](diwan/observability.md) · Use independent service supervision and offline diagnostics.

[Communication architecture](diwan/communication.md) · ADR-0042 governs new work. Older REST and WebSocket descriptions below apply only to their named implementations.

[Extension architecture](diwan/extensions.md) · Use versioned public boundaries for optional contributions.

[AI engine and provider boundary](diwan/ai-providers.md) · ADR-0040

[Scoped ordering replaces the beta global sequence for independent streams](diwan/storage.md) · ADR-0039

[Global reservations and local admission](diwan/resources.md) · ADR-0038

[Security boundaries](diwan/security.md) separate scheduling authority from local device control. The credential broker and network gateway enforce scoped effects outside the planner.

[ADR-0036](adr/0036-supervision.md) assigns decisions to a replaceable planner and durable control to Rust. Use the [supervisor diagrams](architecture/README.md#supervisor-and-task-orchestration) for target execution and the existing node diagrams for beta behavior.

## Architecture in force

[ADR-0033](adr/0033-diwan.md) separates project authority, agent identity, execution and presentation. Each project has one writer authority. Each attempt has a fenced lease. Each person controls their layout and device grants.

| Concern | Target specification |
|---|---|
| Setup and managed components | [Preset selection](diwan/setup.md) and [lifecycle engine](diwan/lifecycle.md) |
| Components, transports and data ownership | [System diagram and contracts](diwan/system.md) |
| Supervision and autonomous recovery | [Team operations](diwan/teams.md) |
| Persistent identity and runtime | [Agent runtime](diwan/runtime.md) and [transfer sequence](diwan/transfer.md) |
| Organizational intelligence | [Knowledge lifecycle](diwan/memory.md) and [Neo4j primary, Relational Graph lightweight](diwan/graph.md) under [ADR-0034](adr/0034-knowledge-graph.md) |
| Extensible client | [Presentation architecture](diwan/workspaces.md) |
| Rollout | [Parity gates](diwan/delivery.md) and [performance protocol](diwan/performance.md) |

## Running implementation

The current desktop and Compose service use one generated Connect API. [Protobuf](../proto/AGENTS.md) defines authentication, profiles, devices, workspaces, usage, event streaming, runner enrollment and run control. The health probe, authenticated runner channel and explicit external integrations have separate roles. Prior first-party REST routes are removed. Use [ADR-0062](adr/0062-clean-cutover.md) and the [register](diwan/cutover.md) for cutover.

### 2.4 Runner

Discovery reports availability only. Configure `diwan runner start --authorize-run /absolute/path/to/program` or set `DIWAN_RUN_AUTHORIZER` in the device runner environment. Without a locally chosen program the device reports tools but refuses launches. The program receives one JSON object on standard input with `serverUrl`, `runnerId`, `runId`, `providerAccountId`, `adapter`, `workspace`, `project` and canonical `folder`. It must independently verify the current signed-in identity, valid entitlement, explicit device owner consent and permitted project and destination. Return zero only for the exact authorized attempt. Missing evidence, errors, timeouts or revocation deny. Never trust an allow-all executable or a program from a project checkout. The current single-owner enrollment has no cross-tenant grant. Team delegation is gated at G3.

The runner signs the server challenge and advertises protocol version 1. A matching enrollment, active account and device authorization are required to start or resume. A refusal before dispatch can end the leaf attempt. Lost responses leave the existing attempt unsettled. An empty hello alone cannot make an unacknowledged start safe to retry. Only a contiguous, committed event prefix may be acknowledged. Identical redelivery is harmless. Reject conflicts and gaps. A usage event must explicitly supply `costUsd`, including null for unpriced usage.

```mermaid
flowchart TD
  A["Authenticated owner"] --> B{"Eligible binding"}
  B -->|No| C["Refuse"]
  B -->|Yes| D["Persist attempt"]
  D --> E{"Device authorizes now"}
  E -->|No| C
  E -->|Yes| F["Start once"]
  F --> G{"Receipt known"}
  G -->|No| H["Hold and reconcile"]
  G -->|Yes| I["Commit contiguous events"]
  H --> I
  I --> J["Acknowledge durable prefix"]
```

## 1. Three planes

[Presentation](diwan/ui-design.md) submits scoped requests. The [core](diwan/system.md) owns durable decisions. Enrolled [runners](diwan/runtime.md) enforce machine policy and return evidence. No client or model writes authoritative rows directly.

## 2. Components

Use the [current component diagram](architecture/components.md) and [deployment topology](architecture/deployment.md). Compare future replacements offline against the [cutover register](diwan/cutover.md).

### 2.1 API server (`apps/server`)

This historical path is retired. The only live API host is the Go node. Generate each operation from [the schema](../proto/AGENTS.md) and use its declared access requirement. Owner creation, step-up, devices, sessions, people, workspaces, runs, events and usage use Connect. Origin, host and credential checks apply before execution. Return stable issue codes and bounded retry information. The former TypeScript proxy setting is unsupported.

### 2.1a Auth

The current [security contract](14-security-and-privacy.md) requires current credentials and step-up for sensitive changes. Revalidate authority during busy streams as well as idle waits. Never expose provider tokens through diagnostics.

### 2.2 Workflow engine

[Workflow authority](diwan/workflow-authority.md), [scheduling](diwan/workflow-scheduling.md) and [recovery](diwan/workflow-recovery.md) govern all engine candidates. The prior Temporal experiment has no runtime consumer.

### 2.3 Policy engine

[Mandatory restrictions](07-settings-and-policies.md) intersect the ordinary decision at both boundaries. Hold a protected action until current authenticated approval for the exact inputs exists.

### 2.5 Adapters

The Go CLI adapters under `node/internal/adapters` report explicit usage, typed progress, checkpoint and completion evidence. Preserve one stable attempt across redelivery. Secrets are selected locally and redacted before durable publication.

### 2.7 Clients

Use [the client architecture](diwan/workspaces.md) for new work. The beta receives server projections through the generated client. Its renderer has no provider credentials or direct database access.

#### 2.7a Embedded control plane (`apps/desktop/src/control-plane`, DIW-107)

Retired. The [node service](platform/node-service.md) has its own lifecycle. Desktop exit does not end running work. The installer refuses a conflicting old installation before creating new state. Follow the [clean install instructions](user-guide/update-and-uninstall.md).

## 3. Key flows

### 3.1 Task execution

[Run control](architecture/scenarios.md#3-starting-a-run-on-a-local-folder-built) verifies account, device and current state. At the target boundary commit the intended change and outbox in one transaction under the [assigned writer](diwan/review-ownership.md#record-writers). Serialize conflicting effects across definitions by target.

### 3.2 Rate limit & handoff

[Recovery](diwan/network-recovery.md) keeps the original cost hold, evidence and attempt ID across uncertain delivery. A fresh lease cannot cancel an earlier provider write. Respect cooldown and recheck destination, consent, rate and budget before continuing.

### 3.3 Question from an agent

An agent can request a decision while independent tasks continue. [Approval expiry](architecture/lifecycles.md#approval-planned) cannot authorize a tool or consume a fresh grant.

## 4. Data & storage

Use [the current schema](architecture/data.md) for beta maintenance. [Storage](diwan/storage.md) assigns local SQLite WAL and shared PostgreSQL authority to the respective installation profiles. Graph and search are rebuildable, permission-filtered projections.

## 5. Deployment (personal)

Follow the [deployment guide](../deploy/README.md) and [service documentation](platform/node-service.md) for current binaries. The [personal presets](diwan/setup.md) define target provisioning. Do not install an unselected workflow engine.

## 6. Failure modes

| Failure | Required response |
|---|---|
| Lost start or effect reply | Park the attempt until reconciliation establishes a safe outcome. |
| Gap or conflicting event replay | Withhold ACK beyond the durable prefix. Request only missing evidence. |
| Expired access, sign-out or stale epoch | Refuse work and seal dependent records until reauthorized. |
| Backup without current trust journal | Quarantine restored content and measure actual usable recovery. |
| Failed cutover | Fence writers, restore the independently verified release and reconcile before reopening. |

## 7. Community platform direction

[ADR-0016](adr/0016-community-and-enterprise.md) extends the personal control plane into a complete Community engineering platform. The three-plane separation remains useful: clients present work, the control plane accepts authoritative changes, and runners execute authorised work. The single-owner API and storage boundaries described above are the current foundation, not the final collaboration design.

| Concern | Ownership and next design |
|---|---|
| Collaboration | Project membership, human roles and authority across nodes: [collaboration](platform/collaboration-and-authority.md). A runner is not a second project authority. |
| Intelligence and databases | Revision-aware code graphs/search and scoped database access: [intelligence and Database Studio](platform/intelligence-and-databases.md). Define index locations and data access before implementation. |
| Execution, QA and delivery | Isolated runtime adapters, test cases/evidence and environment-specific deployments: [quality and environments](platform/quality-and-environments.md). Worktree isolation alone does not satisfy OS isolation. |
| External systems | Versioned authority mappings, connector state, sync and migration: [integrations](platform/integrations-sync-and-migration.md). External task state cannot overwrite Git/CI evidence. |
| Files and evidence | Editors/viewers and permission-checked artifacts: [documents](platform/documents-and-artifacts.md). Declare storage, preview and export boundaries. |
| Enterprise | Optional modules through public APIs; no private imports in Community: [extensions and distributions](24-extensions-and-distributions.md). |

Follow the [current stack](13-tech-stack.md) and the [cutover register](diwan/cutover.md). Keep the core modular and activate optional infrastructure only for a selected capability.

Community must function as a standalone installation without a vendor cloud. Team use adds authenticated access and explicit project authority, not an assumption that every installation replicates everything. Resolve node identity, conflicts, authority transfer and revocation before distributed writes ship. Enterprise adds organisation-wide control without replacing Community's project-level permissions or execution path.

## 8. Approved platform ownership

The project core commits authoritative work to its selected transactional store. The scheduler alone writes assignments and execution leases. Runtime settles fenced attempts. Graph and search remain rebuildable views. Qualify workflow persistence against the same effect and recovery model.

See [execution](platform/execution-environments.md), [collaboration](platform/collaboration-and-authority.md), [architecture graph](platform/architecture-intelligence.md), [QA](platform/quality-engine.md), [delivery](platform/deployment-and-releases.md) and [sync](platform/connector-sync-and-migration.md) for domain contracts and evidence. These extend the architecture above without claiming its scaffold workflows are implemented.

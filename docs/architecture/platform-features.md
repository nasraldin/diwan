# Platform feature scope

[FR-504–523](../diwan/workflows.md) cover durable workflows and event-driven automation.

[FR-484–503](../diwan/interaction.md) cover authorized browser, desktop and visual tasks.

**Graph decision.** [ADR-0034](../adr/0034-knowledge-graph.md) establishes Neo4j as primary and Relational Graph as lightweight. See [placement and operations](../diwan/graph.md). The workflow choice remains open.

> One diagram per approved platform domain, showing its boundary, the components involved and what it depends on. **Everything here is planned**: each specification in [`docs/platform/`](../platform/) is an approved target with no runtime code. Sources: those specifications, [ADR-0017](../adr/0017-platform-data-and-orchestration.md)–[0019](../adr/0019-evidence-and-platform-automation.md) and the [platform plan](../superpowers/plans/2026-11-10-platform-expansion/README.md). The specification wins where a diagram differs.

Each diagram names the plan tasks that build it. The [traceability map](traceability.md#platform-plan-tasks) lists every task.

## Policy, grants and native work

Specification: [07](../07-settings-and-policies.md#automation-presets-and-mandatory-restrictions), [05](../05-agentic-scrumban.md), [18](../18-diwan-assistant.md#engineering-supervisor-tools). Tasks: P03–P06.

```mermaid
flowchart TB
  request["Action request<br/>person, supervisor tool or workflow"]
  roles["Membership and role<br/>P14"]
  mandatory["Mandatory constraints<br/>node and project · P03"]
  decide["decide()<br/>scope rules and locks · built"]
  approval["Approval<br/>bound to exact input and revision"]
  grant["Execution grant<br/>action, input digest, policy version,<br/>authority epoch, expiry"]
  dispatch["Server dispatch"]
  runner["Runner check<br/>at the side effect"]
  work[("Work items and readiness<br/>P04")]

  request --> roles
  roles --> mandatory
  mandatory -->|"not prohibited"| decide
  decide -->|"ask"| approval
  decide -->|"auto or notify"| grant
  approval -->|"approved"| grant
  grant --> dispatch
  dispatch --> runner
  work -->|"ready items only"| request
  mandatory -->|"prohibited"| denied["Denied, with the rule"]
  decide -->|"off or refusal"| denied
  runner -->|"grant stale or wrong revision"| denied
```

A mandatory constraint intersects with the scope rules; a lower scope or a preset can never weaken it. The grant is checked twice: when the server dispatches and when the runner is about to act.

## Execution environments

[FR-404–423](../diwan/environments.md) extend this scope with per-operation isolation, optional Marsa, verified export and [cross-provider evidence](../diwan/environment-benchmarks.md).

Specification: [execution environments](../platform/execution-environments.md), [devices and toolchains](../platform/devices-and-toolchains.md). Tasks: P07–P13, P19, P20.

```mermaid
stateDiagram-v2
  [*] --> Discovered: host capabilities scanned
  Discovered --> Planned: provider chosen for the required guest and isolation
  Planned --> Unavailable: no provider meets the request
  Planned --> Provisioning: grant covers mounts, network and secrets
  Provisioning --> Validating: guest channel answers
  Validating --> Ready: command, transfer and evidence paths proven
  Validating --> Failed: readiness not proven
  Ready --> Executing: attempt starts in its own checkout
  Executing --> Exporting: attempt ends or is interrupted
  Exporting --> Preserved: changes and evidence verified outside the guest
  Exporting --> Recovering: export not verified
  Recovering --> Exporting: retry after restart
  Preserved --> CleanedUp: only resources Diwan owns
  Unavailable --> [*]
  Failed --> [*]
  CleanedUp --> [*]
```

There is no transition from Executing to CleanedUp: an environment is never destroyed while it holds the only copy of work (P08). Unavailable is reported honestly and never replaced by a weaker isolation class.

## Collaboration and project authority

Specification: [collaboration and authority](../platform/collaboration-and-authority.md), [ADR-0018](../adr/0018-node-authority-and-isolated-execution.md). Tasks: P14, P15.

```mermaid
sequenceDiagram
  participant M as Member's node
  participant A as Project authority
  participant R as Runner on the member's node
  M->>A: claim work item (membership, node identity)
  A->>A: check role, work version and that no live assignment exists
  A-->>M: assignment (attempt, authority epoch, fencing token, lease)
  M->>M: local node policy must also allow it
  M->>R: start with the grant
  Note over M,A: connection lost
  R->>R: continue inside the grant and lease, buffer bounded events
  M--xA: new shared claims wait
  Note over M,A: connection restored
  M->>A: buffered progress with epoch and fencing token
  alt assignment still current
    A-->>M: accepted
  else lease expired and work reassigned
    A-->>M: rejected as stale
    M->>M: keep the isolated output for reconciliation, never discard it
  end
```

One authority accepts shared changes for a project. There is no automatic promotion of a participant and no multi-master write. The identity schema, role names and the authority transfer protocol are open decisions that P14 must settle in an ADR before code.

## Quality engine

[FR-424–443](../diwan/quality.md) extend independent verification and [GQ-01–20](../diwan/project-integration.md#twenty-quality-gates).

Specification: [quality engine](../platform/quality-engine.md), [quality and environments](../platform/quality-and-environments.md). Tasks: P16–P20, P26.

```mermaid
erDiagram
  REQUIREMENT ||--o{ TEST_CASE : "verified by"
  TEST_PLAN ||--o{ TEST_CASE : groups
  TEST_CASE ||--o{ EXECUTION : "run as"
  EXECUTION ||--o{ ATTEMPT : "retried as"
  ATTEMPT ||--o{ EVIDENCE : produces
  ATTEMPT ||--o| DEFECT : raises
  EVIDENCE }o--|| ARTIFACT : "stored as"
  GATE }o--o{ EVIDENCE : requires
  GATE }o--|| REVISION : "bound to"
  ATTEMPT }o--|| REVISION : "ran against"
  ATTEMPT {
    string outcome "passed, failed, skipped, cancelled, timed_out, not_run, unsupported"
    string environment
    string tool_version
  }
  GATE {
    string policy_version
    string test_selection
  }
```

A gate binds the exact revision, environment, test selection, evidence and policy version. A missing, stale or skipped required test keeps it closed unless a scoped waiver allows it. These are target concepts, not exported schemas: field names are settled in P16.

## Files, documents and Database Studio

Specification: [documents and artifacts](../platform/documents-and-artifacts.md), [Database Studio](../platform/database-studio.md), [intelligence and databases](../platform/intelligence-and-databases.md). Tasks: P21–P27.

```mermaid
flowchart LR
  user(["Member"])
  ui["Viewers and editors<br/>code, PDF, media, grids"]
  access["Access check<br/>membership, revision, scope<br/>P21"]
  files[("Workspace files<br/>local, guest or remote node")]
  artifacts[("Artifact store<br/>immutable, by digest · P26")]
  office["LibreOffice worker<br/>isolated, no network · P23"]
  conn["Registered connection<br/>scoped: introspect, browse,<br/>query, write, migrate · P25"]
  node["Eligible node or tunnel"]
  db[("Project database")]
  snapshots[("Schema snapshots<br/>declared, observed, historical · P27")]

  user --> ui
  ui --> access
  access --> files
  access --> artifacts
  access -->|"office formats"| office
  office --> artifacts
  access --> conn
  conn --> node
  node -->|"read-only role, limits, cancel"| db
  db --> snapshots
  files -->|"migrations and models · P24"| snapshots
```

Active content is never executed in a viewer. A saved connection grants nothing to an agent by itself, and a private database is reached through a node that already has the route, never by opening a port.

## Architecture intelligence and retrieval

Specification: [architecture intelligence](../platform/architecture-intelligence.md), [knowledge and retrieval](../platform/knowledge-and-retrieval.md). Tasks: P24, P28–P30.

```mermaid
flowchart LR
  repo["Repository at an exact revision"]
  indexers["Indexers<br/>Tree-sitter, SCIP: under evaluation"]
  jobs[("Indexing jobs and outbox<br/>PostgreSQL or SQLite")]
  project["Idempotent projection<br/>cursor and lag recorded"]
  kgraph[("Neo4j primary or Relational Graph<br/>scoped evidence and revision")]
  vectors[("Embeddings<br/>pgvector: proposed")]
  search["Exact and full-text search"]
  query["Permission-aware query<br/>bounded traversal"]
  report["Impact report<br/>confirmed, potential, unknown,<br/>with stale or truncated coverage"]
  supervisor["Supervisor<br/>explains evidence, proposes a plan"]

  repo --> indexers
  indexers --> jobs
  jobs --> project
  project --> kgraph
  jobs -.-> vectors
  kgraph --> query
  search --> query
  vectors -.->|"candidates only, never edges"| query
  query --> report
  report --> supervisor

  classDef proposed stroke-dasharray: 2 4
  class vectors proposed
```

**Proposed element:** pgvector remains a separate semantic indexing candidate. Graph implementation proceeds independently. If the chosen projection is unavailable, report that state and omit unverified impact claims.

## Delivery and releases

[FR-464–483](../diwan/infrastructure.md) cover ongoing fleet health and authorized operations.

[FR-444–463](../diwan/devops.md) define project delivery and [verified recovery](../diwan/devops-recovery.md).

Specification: [deployment and releases](../platform/deployment-and-releases.md). Tasks: P31–P34.

```mermaid
flowchart LR
  build["Build once"]
  release["Release<br/>immutable digest, source,<br/>signing identity"]
  gate["Gate<br/>test evidence, schema compatibility,<br/>policy version, approvals"]
  binding["Binding<br/>component, stage, target,<br/>connection, strategy"]
  gitops{"Target managed<br/>by GitOps?"}
  desired["Reviewed change to desired state in Git"]
  apply["Adapter applies<br/>through a node with the route"]
  observe["Observe and verify rollout"]
  record[("Promotion history<br/>verified, QA passed, deployed,<br/>rollout verified, accepted")]

  build --> release
  release --> gate
  gate -->|"open for this stage"| binding
  binding --> gitops
  gitops -->|"yes"| desired
  gitops -->|"no"| apply
  desired --> observe
  apply --> observe
  observe --> record
  observe -->|"uncertain outcome"| reconcile["Reconcile before any retry"]
  reconcile --> observe
  record -->|"same digest, next stage"| gate
```

The same digest is promoted; stage configuration and secrets stay separate. A credential that can change a target directly is not permission to compete with its GitOps controller.

## Connectors, sync and migration

Specification: [connector sync and migration](../platform/connector-sync-and-migration.md), [integrations](../platform/integrations-sync-and-migration.md). Tasks: P35–P39.

```mermaid
sequenceDiagram
  participant X as External system
  participant C as Sync coordinator (one per connection, fenced)
  participant DB as PostgreSQL inbox, outbox and cursors
  participant W as Diwan work item
  X-->>C: change (poll or optional webhook)
  C->>DB: store in the inbox, deduplicate
  C->>C: compare common baseline, external and local fields
  alt field owned by one side
    C->>W: apply by the authority rule
  else both changed a shared field
    C->>W: raise a conflict, keep both values
  end
  W->>DB: local change to the outbox
  C->>X: write (through the node that holds the credential)
  alt write confirmed
    C->>DB: advance the cursor, mark the echo to ignore
  else outcome unknown
    C->>X: verify the record before any retry
  end
```

Authority is per field and per mode (read-only, external-managed, collaborative, Diwan-managed, migrated). Last-write-wins is never used. Migration ends with a reconciled, approved cutover and never deletes the source.

## Editions and extensions

Specification: [23](../23-editions-and-commercial-boundary.md), [24](../24-extensions-and-distributions.md), [ADR-0016](../adr/0016-community-and-enterprise.md). Tasks: P40–P44.

```mermaid
flowchart LR
  subgraph community["This repository · Apache-2.0"]
    core["Community product<br/>complete on its own"]
    api["Public, versioned extension API"]
  end
  subgraph commercial["Separate repository · commercial"]
    modules["Enterprise modules<br/>identity, fleet, governance,<br/>compliance, reporting"]
    licence["Offline licence check"]
  end
  core --> api
  modules -->|"public API only"| api
  licence --> modules
  core -.-x|"never imports"| modules
```

Community builds, runs and scales with Enterprise absent. A licence that expires turns off the modules and leaves Community data readable and exportable. The extension loading and versioning model is an open decision in P40.

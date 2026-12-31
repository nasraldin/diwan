# System boundaries

[Workflow automation](workflows.md) · One execution authority per run. Central engine selection remains open.

[Interaction Engine](interaction.md) · Choose an eligible method and preserve denial across fallback.

[Infrastructure operations](infrastructure.md) · Distinguish external fleet operations from task sandboxes and host budgeting.

[Project delivery](devops.md) · Separate project stages from build sandboxes and installation of Diwan.

[Quality target](quality.md) · Preserve independent verification across transfers, authorship changes and reviewer assignments.

[Environment target](environments.md) · Resolve the boundary for each operation. A worktree cannot provide OS isolation.

[Project target](projects.md) · Keep task state independent of views and reserve eligible work transactionally.

[Session target](sessions.md) · Separate logical session, provider run, runner attempt and device attachment.

[Identity target](../diwan/identity.md) · Separate local account associations from independently authenticated server memberships.

[Recovery target](../diwan/recovery.md) · Require coordinated capture and verified object coverage.

[Distribution target](../diwan/distribution.md) · Keep device role separate from preset and startup policy.

[Reliability target](../diwan/observability.md) · Keep lifecycle, liveness, readiness and trust separate. Assign one restart owner per component.

[Rust AI engine and replaceable provider bindings](ai-providers.md) · ADR-0040

[Authority placement, scoped ordering and durable commits](storage.md) · ADR-0039

[Resource contract](resources.md) · Co-located authority and runner share one physical device budget.

**[Supervision target](../diwan/supervision.md).** Keep project assignment, elected scheduling leadership and managed process supervision separate. The project authority owns the durable journal.

[Diwan](README.md) · FR-120 · Target

```mermaid
flowchart TB
    Desktop["GPUI desktop"] --> API["Versioned commands and subscriptions"]
    Web["Web and mobile clients"] --> API
    CLI["CLI and automation"] --> API
    API --> Core["Rust project authority"]
    Core --> Policy["Policy and budgets"]
    Core --> Plan["Supervision and scheduling"]
    Core --> Data["Journal, projections and artifacts"]
    Data --> Graph["Neo4j primary or lightweight relational projection"]
    Personal["Member runner"] -->|Outbound channel| Core
    Pool["Dedicated runner pool"] -->|Outbound channel| Core
    Personal --> Work["Isolated workspaces"]
    Pool --> Work
```

## One authority per project

| Installation | Authority and storage | Disconnection |
|---|---|---|
| Personal | Personal Balanced, Lite and Local AI default to SQLite WAL. Personal Pro defaults to PostgreSQL. One local authority manages work and files. | Local tasks continue with local dependencies. Remote services report loss of connectivity. |
| Team | Self-hosted service owns PostgreSQL, artifacts and the scheduling epoch. Desktop caches authorized projections. | Queue drafts with base revisions. Stop privileged effects on lease or permission expiry. Never elect a laptop as a second authority. |
| Distributed | PostgreSQL authority, fenced leadership and scoped worker pools | Disconnected workers obey lease expiry. Preserve one writer per effect scope. |

Enterprise adds tenant governance independently of deployment. See [presets](setup.md) and the [lifecycle engine](lifecycle.md) for explicit settings and migration.

Promotion from personal to team freezes source writes, exports a versioned project manifest, maps principals, checks artifact digests and counts and imports into a staging namespace. Verify access and replay before switching the authority pointer. Abort to the old authority on mismatch. Revoke old writers before enabling the new authority. Keep private memory out of the export.

## Replaceable components

| Boundary | Owns | Contract and failure behavior |
|---|---|---|
| Client | Navigation, input, local drafts and display cache | Send typed commands with operation ID, expected revision and scope. Reconnect from cursor or fetch a scoped snapshot on a gap. |
| Project core | Tasks, dependencies, plans, approvals | Validate actor and revision. Commit change, journal event and outbox atomically. Reject stale writes. |
| Scheduler | Execution leases, assignments, retry timers | Persist intent before dispatch. A successor replays outstanding work after leader change. |
| Runtime | Checkpoints, attempts | Create and settle under the current lease epoch. Reject late evidence. |
| Runner | Enrollment, capabilities, local policy, resources and isolated execution | Authenticate outbound, advertise expiring availability, refuse unsupported work and report structured outcomes. |
| Intelligence | Model routing, retrieval, profiles and proposals | No direct writes to tools or policy. Fail closed on unavailable authorization. |
| Infrastructure adapters | Storage, queues, model APIs, tools and sandboxes | Negotiate versions and capabilities. Keep provider IDs and secrets behind adapters. |

Follow the [record writers](review-ownership.md#record-writers) for every revision. Start as modular Rust libraries plus separately restartable service, UI and runners. Modules expose version, capabilities, permissions, resource requirements, health, cancellation and cleanup. Resolve dependency cycles before activation. Lazy-load optional modules. Unload by draining jobs and releasing watchers, handles and caches. Reject incompatible extensions without failing unrelated features.

## Technology direction

- Rust, Tokio for bounded asynchronous work, Rayon for CPU jobs, Axum for network endpoints, Reqwest for HTTP, Serde for data formats, tracing with OpenTelemetry export. Avoid blocking UI and async executor threads.
- Follow [ADR-0042](../adr/0042-communication.md) and the [communication contract](communication.md). Use Protobuf/Connect commands and server streams, direct calls or local IPC, and outbound secure runner WebSockets. Keep gRPC and QUIC behind qualification. All entry points share authorization.
- React and TypeScript for web. Native desktop via GPUI. Use SwiftUI on iOS and Kotlin with Jetpack Compose on Android under the [presentation contract](ui-design.md). Keep mobile, messaging and companion clients independently deliverable. Evaluate alacritty_terminal, portable-pty and Tree-sitter behind terminal and syntax interfaces.
- Follow [graph placement](graph.md) from the first implementation. The authority manages the Neo4j connection for team clients. Managed Neo4j wakes on demand by default. Personal Lite uses SQLite graph tables unless customized. Provision remote access only by explicit configuration.
- PostgreSQL transactional outbox first. Evaluate NATS JetStream for measured fan-out pressure. Store artifacts in scoped local storage or S3-compatible storage. Derived indexes are rebuildable. No mandatory Redis, Kafka, Kubernetes or separate vector database.
- Support a single-machine install, Docker Compose for teams and optional Kubernetes for fleets. Test encrypted backup and restore including policy, audit, artifact references, schema and keys under separate custody. Restore into isolation, verify integrity, revoke stale sessions and fence all old leases before serving traffic.

## Reliability boundary

Use one fenced scheduling leader per shard with durable timers. Reconnect using monotonic per-stream cursors and deduplicate operation IDs. On database loss suspend dispatch and privileged operations. On provider loss keep deterministic scheduling and unrelated jobs running. On UI exit keep the service and eligible tasks alive. Track queue age, stale leases, outbox lag, restore failures and budget reservations. Restrict diagnostics by tenant and exclude prompts, personal paths and secrets by default.

## Changing the application without coupling it to a layout

A team can add a review queue as a module. It declares a read projection for pending reviews, commands to request or submit a review, subscriptions for decision changes and a semantic view. The desktop, CLI and web clients discover the same capabilities. Studio can dock the queue next to a diff. Majlis can expose it as a lane. Neither layout gets to determine who can approve.

| Change requested from an agent | Allowed extension path | Required checks |
|---|---|---|
| Replace the navigation and move review into tabs | Personal style revision | Validate the layout, preview it and retain the previous revision |
| Add a review visualization | Reviewed view extension using typed read models | Check permission scope, compatibility, accessibility, rendering budget and fallback |
| Add a new review provider | Provider adapter with explicit grants | Probe real capabilities and run contract fixtures including timeout and cancellation |
| Change how review decisions affect task completion | Versioned domain change through normal repository review | Replay old events, test policy and migration, preserve rollback |
| Replace the workflow or storage engine | Approved adapter and data migration | Compare deterministic outputs without issuing shadow writes, freeze old writers, validate restore and roll back on mismatch |

Separate manifests, preferences and domain data. Style reset must never delete a project. Module removal must retain owned records or provide a reviewed export and migration. Preserve unknown module references as disabled placeholders. An agent allowed to customize its user's workspace gains no permission to edit the running application, install a provider or change another user's view.

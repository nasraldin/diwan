# Installation, Configuration & Component Lifecycle Engine

[Distribution target](../diwan/distribution.md) · Keep device role separate from preset and startup policy.

[Extension contract](extensions.md) · Stage reviewed packages, account for idle release and preserve scoped state through reversible upgrades.

[Verified authority promotion and rollback](data-lifecycle.md) · ADR-0039

[Resource contract](resources.md) · Apply the five pressure states and recovery delays within the approved installation limits.

[Architecture index](README.md) · [ADR-0035](../adr/0035-installation-presets.md) · DIW-1016 · FR-116, FR-129–135

**Planned component and operational flows.** Sources are the [preset catalogue](setup.md), [component manifest](../platform/modules.md), [resource controls](../platform/system-resources.md), [graph operations](graph.md) and [authority rules](system.md). These are responsibilities behind shared interfaces, not twelve separate processes.

## Who owns a change?

```mermaid
flowchart TB
    Preset["Preset Manager"] -.-> Config["Configuration Manager"]
    Hardware["Hardware Analyzer"] -.-> Resolver["Dependency Resolver"]
    Registry["Component Registry"] -.-> Resolver
    Config -.-> Resolver
    Resolver -.-> Preview["Validated plan and approval"]
    Preview -.-> Backup["Backup and Rollback"]
    Backup -.-> Installer["Installation Manager"]
    Updates["Update Manager"] -.-> Resolver
    Installer -.-> Migration["Migration Engine"]
    Migration -.-> Supervisor["Service Supervisor"]
    Budget["Resource Manager"] -.-> Supervisor
    Supervisor -.-> Health["Health Monitor"]
    Health -.->|Verified| Config
    Health -.->|Failed| Backup
    classDef default stroke-dasharray: 4 3
```

| Module | Responsibility |
|---|---|
| Preset Manager | Version templates, provenance, defaults, user forks and organization recommendations. |
| Hardware Analyzer | Discover capabilities locally and report missing, unknown or unsupported features. |
| Component Registry | Resolve trusted manifests, installed versions, placement support and health probes without loading every component. |
| Dependency Resolver | Validate versions, architecture, conflicts, policy, licences, ports, storage and dependency order. Reject cycles. |
| Installation Manager | Stage verified artifacts, record ownership, install or remove only managed resources and retain data by default. |
| Configuration Manager | Persist desired and effective settings, overrides, revisions, scope, consent and a redacted audit history. |
| Resource Manager | Reserve capacity, enforce supported limits and reduce optional work under pressure. |
| Service Supervisor | Own managed process identity, readiness, idle timers, restart backoff and graceful shutdown. |
| Migration Engine | Plan dry runs, copy compatible state, translate references, fence writers and verify cutover. |
| Backup & Rollback | Keep a verified recovery point and the prior working revision until activation succeeds. |
| Health Monitor | Observe actual readiness, lag, pressure, degradation, failed dependencies and recovery. |
| Update Manager | Stage independent, pinned component updates through the same resolver, approvals and rollback checks. |

## Component configuration

| Dimension | Choices | Rule |
|---|---|---|
| Enabled | Enabled, disabled | Blocking removal of a required component must explain its dependents and alternatives. |
| Placement | Local process, local container, remote endpoint | Require a compatible host. Remote endpoints are contacted only under approved network policy. |
| Ownership | Managed by Diwan, existing installation, external operator | Probe externally owned services. Never stop, upgrade, uninstall or resize them without an explicit management contract. |
| Activation | On demand, always running, scheduled, automatic | Scheduled policies include time zone and active-job handling. Automatic resolves to a visible supported policy inside owner limits. |
| Limits | Memory, CPU, GPU, disk, concurrency, idle interval | Show enforced, advisory or unsupported per platform and component. Never imply a hard cap where none exists. |

Example: a managed Neo4j container can start on the first graph request. The same component at a remote endpoint opens a connection on first use. Its server lifecycle remains external. SQLite is an embedded store, so it has no service start switch. Never schedule the sole operational authority to sleep while it must handle active work.

Persist a revisioned plan with operation ID, project or device scope, expected configuration revision, resolved component versions, dependencies, secret references, placement, activation, resource limits, approvals and rollback reference. Keep observed state separate. Validate again at apply time. Reject stale edits with a diff. Resume interrupted operations from recorded steps. Repeated events and duplicate clicks must not provision another instance.

## When does Neo4j run?

```mermaid
flowchart TD
    Open["Launch Balanced with Majlis"] -.-> Idle["Managed Neo4j stopped"]
    Idle -.->|Ordinary navigation| Idle
    Idle -.->|Authorized graph work| Start["One shared startup request"]
    Start -.-> Ready{"Healthy and current?"}
    Ready -.->|Yes| Active["Serve scoped queries and projection jobs"]
    Ready -.->|No| Limited["Report unavailable or incomplete"]
    Limited -.->|Bounded retry| Start
    Active -.->|Last lease released| Timer["Start idle timer"]
    Timer -.->|New demand| Active
    Timer -.->|Expired| Drain["Drain jobs and persist cursor"]
    Drain -.->|Demand returned| Active
    Drain -.->|Safe to stop| Idle
    classDef default stroke-dasharray: 4 3
```

Startup, catalogue discovery, idle health polling and opening the default view must not wake Neo4j. Only explicit graph-dependent operations or authorized maintenance demand may acquire a lease. Coalesce concurrent requests at the supervisor. Buffer incremental work in the outbox while asleep. Batch wakeups under a declared freshness policy so every event does not restart the service. A client closing releases its own requests only. A shared supervisor checks all clients and workers before draining.

Provisioning, readiness and replay happen off the UI thread. Expose starting, catching up, ready, degraded and stopped states, revision lag, retry deadline and last error. Do not report a sleeping service as crashed. On unexpected exit recover with bounded backoff and preserve operational work. No silent switch to another graph. See [authorized replay](graph.md#operations).

## Hardware and resource pressure

```mermaid
flowchart TD
    Probe["Local capability scan"] -.-> Fit{"Fits with system headroom?"}
    Fit -.->|Yes| Show["Show recommendation and preview"]
    Fit -.->|No| Revise["Explain constraint and suggest edits"]
    Revise -.-> Probe
    Show -.->|User accepts| Normal["Run within approved budgets"]
    Normal -.->|Pressure or battery| Reduce["Throttle optional work"]
    Reduce -.->|Still constrained| Hold["Defer new work and protect writes"]
    Hold -.->|Capacity returns| Restore["Restore gradually"]
    Reduce -.->|Stable recovery| Restore
    Restore -.-> Normal
    classDef default stroke-dasharray: 4 3
```

Detect OS and version, CPU architecture and cores, total and available RAM, GPUs and VRAM or unified memory, free disk, virtualization support and authorized existing installations. Discover provider availability without copying credentials. Unknown values remain unknown. No upload by default. Explain recommendations and let the user override soft guidance. Reject incompatible binaries, missing mandatory isolation and unsafe capacity. A more powerful machine can suggest Pro without changing the Balanced first-use default.

Reserve room for the OS and interactive UI. Avoid counting shared GPU memory twice. Display estimated steady and peak costs, including first download, migration scratch space, guest memory and startup spikes. Let users set per-component and total budgets. Under pressure reclaim unused caches, limit new agent concurrency, defer indexing and downloads, reduce battery-intensive work and stop eligible idle services. At low disk preserve journals, checkpoints and backups before accepting new work. Use cooldowns to avoid repeated churn. Never discard confirmed work or weaken isolation to fit. Re-propose sizes after hardware changes. Record effective limits and the reason for each automatic adjustment.

## Change configuration without starting over

```mermaid
flowchart TD
    Request["Change preset, engine or placement"] -.-> Dry["Dry run and compatibility report"]
    Dry -.->|Incompatible| Keep["Keep current configuration"]
    Dry -.->|Approved| Backup["Verify backup and recovery plan"]
    Backup -.-> Stage["Stage target and copy state"]
    Stage -.-> Verify{"Integrity and policy checks pass?"}
    Verify -.->|No| Abort["Discard staged changes"]
    Abort -.-> Keep
    Verify -.->|Yes| Lock["Drain and fence old writers"]
    Lock -.-> Sync["Apply final deltas and verify"]
    Sync -.->|Failure| Return["Restore one verified authority"]
    Sync -.->|Success| Activate["Activate new revision"]
    Activate -.->|Healthy| Done["Retain rollback point"]
    Activate -.->|Failure| Return
    classDef default stroke-dasharray: 4 3
```

| Transition | Preconditions and checks |
|---|---|
| Lite → Balanced → Pro or a custom change | Show added and removed components, data effects, downloads, restarts, expected downtime and required secrets. Apply only the delta. No mandatory intermediate presets. |
| SQLite ↔ PostgreSQL | Map schemas, IDs, timestamps, constraints, membership and event cursors. Verify counts, references and integrity. Block downgrade when shared writers, unsupported features or capacity make it unsafe. |
| Relational Graph ↔ Neo4j | Rebuild a staged projection from authorized source revisions. Verify evidence, lag, deletions and scope before atomic generation switch. No database authority move is implied. |
| Local ↔ remote | Validate destination identity, data residency, network policy and credentials. Transfer only authorized records. Disconnect old endpoints without uninstalling them. |
| Personal → Team Server | Map owners and roles, preserve work and confirmed attempts, exclude private memory and require fresh runner grants. |
| Team Server → Distributed | Verify shared authority, leadership epochs, storage reachability, worker compatibility, health and recovery before routing work. |

A preference-only edit needs no database migration. Before destructive, stateful or incompatible changes verify a recoverable backup, drain affected operations and journal each transition. If no consistent live copy is supported, quiesce writes before copying. Verify artifact digests, permissions, identities, checkpoints, revocations and the final cursor. Recheck configuration revision before activation. Only one authority may accept effects.

Before cutover leave the original intact. After cutover fence the target and reconcile any new writes before rollback. If reverse migration cannot preserve newer work, keep writes paused and present a recovery plan. Never restore an old backup over newer work blindly. Preserve old files until authorized cleanup. Cancel early without changing the active configuration.

## Delivery checks

| Fixture | Evidence required |
|---|---|
| Fresh setup and upgrade | Preselected Balanced and Majlis on new personal profiles. No graph process before demand. Saved profiles and workspace choices survive upgrade. |
| Lite customization | Enable Neo4j on first install and after creating data. SQLite remains authoritative. Reset only the graph override. |
| Service lifecycle | Simultaneous demand starts one process. New demand cancels idle shutdown. A remote endpoint receives no lifecycle commands. |
| Platform matrix | macOS, Windows and Linux with low memory, unavailable GPU, missing virtualization, exhausted disk, battery and offline scenarios. Verify advisory limits are labeled. |
| Profile and package flows | Exercise all [six features](setup.md#six-configuration-features), including revoked or incompatible packages and cancelled changes. |
| Fault injection | Interrupt staging, final sync and activation. Reject stale writes, preserve acknowledged work and demonstrate restore or explicit safe pause. |

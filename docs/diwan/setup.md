# Install Diwan and choose a starting configuration

[Environment target](environment-providers.md) · Marsa is optional. Verify provider controls, device consent and scoped placement.

[Project target](project-operations.md) · Execution profiles never expand authority.

[Session target](session-operations.md) · Use the Session Center across styles and keep Balanced independent of installation.

[Workspace target](ui-operations.md) · Preserve independent style preferences across devices, memberships and installation presets.

[Identity target](../diwan/identity.md) · Separate local account associations from independently authenticated server memberships.

[Recovery target](../diwan/recovery-profiles.md) · Keep protection objectives independent of installation and performance settings.

[Distribution target](../diwan/distribution.md) · Keep device role separate from preset and startup policy.

[Reliability target](../diwan/observability.md) · Keep lifecycle, liveness, readiness and trust separate. Assign one restart owner per component.

[Communication target](../diwan/communication.md) · Use local IPC or an authorized remote service. Enroll runners outbound and fence leadership on failover.

[Extension contract](extensions.md) · Stage reviewed packages, account for idle release and preserve scoped state through reversible upgrades.

[Discovery and authorization are separate steps](ai-providers.md) · ADR-0040

[Adaptive Sync is the independent default for team clients](synchronization.md) · ADR-0039

[Resource contract](resources.md) · Every preset starts with Adaptive. The resource policy row describes workload constraints within the selected performance profile.

**[Security target](../diwan/isolation.md).** Resolve the security profile by topology and risk. Local AI adds Local Only. Changing a preset cannot expand a device grant.

**[Supervision target](../diwan/supervision.md).** Installation does not grant unattended authority. Balanced is the independent automation default.

[Architecture index](README.md) · [ADR-0035](../adr/0035-installation-presets.md) · DIW-1016 · FR-47, FR-129–135

**Planned product flows.** All nodes and transitions below describe the target. See [beta setup](../user-guide/first-run.md) for the released path. Sources include [first run](../17-first-run-and-project-lifecycle.md), [graph placement](graph.md), [workspace styles](workspaces.md) and the [lifecycle engine](lifecycle.md).

## First launch

```mermaid
flowchart TD
    Start["Choose language and direction"] -.-> Where{"Where will work run?"}
    Where -.->|This device| Personal["Personal Balanced preselected"]
    Where -.->|Join a team| Join["Authenticate to an existing authority"]
    Where -.->|Host for others| Host["Team Server or Distributed"]
    Personal -.-> Plan["Review hardware and components"]
    Join -.-> Profile["Review organization policy and local options"]
    Host -.-> Plan
    Profile -.-> Plan
    Plan -.-> Edit{"Customize?"}
    Edit -.->|Yes| Parts["Edit services, limits and placement"]
    Edit -.->|No| Check["Validate and preview changes"]
    Parts -.-> Check
    Check -.->|Blocked| Parts
    Check -.->|Approved| Apply["Install and verify"]
    Apply -.-> Ready["Finish account and workspace setup"]
    Ready -.-> UI["Open Majlis or chosen style"]
    classDef default stroke-dasharray: 4 3
```

A new personal user can accept the defaults without choosing a database or model provider. Show a short summary of what starts now, what wakes later, expected downloads, storage and privacy. Explain that first use of an on-demand service may take longer. Prepare approved dependencies during installation so first offline use needs no download. Ask for provider authentication only when needed. No device sharing or paid inference follows from selecting a preset.

Joining a team enrolls a client. It never provisions another authority. Authorize the server before receiving policy. Offer runner enrollment and the device owner's explicit sharing controls separately. New local identities complete account setup before project access. Returning users see their saved configuration, including an explicit choice of a different style.

## Choose a preset

![Lite can use Neo4j while retaining SQLite. Balanced wakes it only when needed.](visuals/presets.svg)

**Illustration** · Lite can use Neo4j while retaining SQLite. Balanced wakes it only when needed.

```mermaid
flowchart TD
    Need{"What matters most?"}
    Need -.-> Solo{"Personal work"}
    Need -.-> Shared{"Hosting work"}
    Need -.-> Manual["Custom"]
    Solo -.-> Small["Personal Lite"]
    Solo -.-> Everyday["Personal Balanced · default"]
    Solo -.-> Heavy["Personal Pro"]
    Solo -.-> Private["Local AI"]
    Shared -.-> One["Team Server"]
    Shared -.-> Many["Distributed"]
    classDef default stroke-dasharray: 4 3
    classDef chosen fill:#d7f4e8,color:#134e40,stroke:#15856b,stroke-dasharray:4 3
    class Everyday chosen
```

| Preset | Best fit | Operational authority | Initial graph | Background behavior |
|---|---|---|---|---|
| Personal Lite | Small footprint and basic local work | SQLite WAL | Relational Graph in SQLite | Minimal services. Neo4j is selectable during setup. |
| Personal Balanced | Everyday personal use, default | SQLite WAL | Managed Neo4j on demand | Adaptive limits and idle reclamation |
| Personal Pro | Several concurrent engineering tasks | Managed PostgreSQL | Managed Neo4j on demand | Higher concurrency within measured limits |
| Local AI | Local inference and private retrieval | SQLite WAL | Managed Neo4j on demand | Local models and embeddings. No implicit cloud fallback. |
| Team Server | Central authority for multiple members | PostgreSQL | Central Neo4j on demand | Persistent API, scheduler and runner channel. Operator can pin graph uptime. |
| Distributed | Multi-node execution and high availability | Shared PostgreSQL | Shared Neo4j, activated on demand if managed | Persistent coordination, worker pools, fenced leadership and failover |
| Custom | Explicit component choices or a saved profile | Validated against topology | Explicit selection | Only approved policies and compatible combinations |

**On demand** describes a managed process. For an externally managed endpoint Diwan opens a connection when needed and never controls the server's uptime. A self-hosted user can select PostgreSQL for a personal project, use lightweight graph tables on its authority, or configure an authorized remote graph. SQLite on a team client is a policy-bound cache. Personal Pro is a workload preset available in Community.

### Component defaults

| Capability | Lite | Balanced | Pro | Local AI | Team Server | Distributed |
|---|---|---|---|---|---|---|
| Text and vector search | Local text, lightweight vectors when configured | Text and vectors | Text and vectors | Local embeddings | Shared index | Scoped shared indexes |
| Local inference | Optional | Optional | Optional | Enabled | Optional | Eligible workers |
| Containers | On demand | On demand | Enabled, start for work | On demand | Enabled, start for work | Worker pools |
| Virtual machines | Optional | Optional | On demand | Optional | On demand | Eligible isolated workers |
| AI supervisor | Available | Available | Available | Local model | Shared | Recoverable shared supervision |
| Remote runners | Opt in | Opt in | Supported | Explicit private scope | Supported | Multiple pools |
| Resource policy | Minimal | Adaptive | Adaptive | Model-aware | Shared budgets | Per-node and fleet budgets |

Custom resolves each row explicitly. Availability never bypasses missing hardware, credentials, provider terms, approved isolation or policy. A model-dependent feature waits for a compatible provider. Keep deterministic controls and text search available. Never silently use another provider, download a model or move private data off-device.

## What a preset actually changes

```mermaid
flowchart TD
    Edition["Edition · Community or Enterprise"] -.-> Rules["Allowed capabilities and policy"]
    Mode["Deployment · personal, team or distributed"] -.-> Rules
    Base["Versioned preset"] -.-> Draft["Draft configuration"]
    Overrides["User component overrides"] -.-> Draft
    Draft -.-> Check{"Compatible with rules and hardware?"}
    Rules -.-> Check
    Check -.->|No| Explain["Explain conflicts and return to editor"]
    Check -.->|Yes| Effective["Preview effective configuration"]
    Effective -.->|Consent| Saved["Save a new revision"]
    classDef default stroke-dasharray: 4 3
```

Resolve defaults, organization suggestions and explicit overrides. Then enforce mandatory policy, authority requirements, device-owner grants, dependency constraints and hard platform limits. Show the source of each effective value and why a locked field cannot change. Distinguish suggested values from enforced ceilings. No setting silently expands permission. Store preset ID and version separately from user overrides, active revision and actual runtime state. Upgrading a preset offers a diff. Resetting one component removes only its override.

**Example.** Choose Personal Lite → Customize components → Knowledge Graph → Neo4j → Managed local → On demand. The preview shows SQLite unchanged, Neo4j dependencies and resource needs, and no new team server. Save as Personal Lite (customized) or create a named preset. For an existing project, rebuild the projection from authorized evidence before changing the active graph. The project authority stays put.

## Six configuration features

```mermaid
flowchart TD
    Personal["Saved personal preset"] -.-> Review["Inspect source, permissions and changes"]
    Transfer["Imported configuration"] -.-> Review
    Org["Organization preset"] -.-> Review
    AI["AI suggestion"] -.-> Review
    Market["Marketplace manifest"] -.-> Review
    Offline["Offline installation bundle"] -.-> Review
    Review -.-> Plan["One validated installation plan"]
    Plan -.->|Approve| Activate["Apply, verify and record revision"]
    Plan -.->|Reject| Keep["Keep existing installation"]
    classDef default stroke-dasharray: 4 3
```

| Feature | User workflow | Acceptance and failure case |
|---|---|---|
| Custom presets | Save the current configuration as a named, versioned preset. Duplicate, edit, reset individual overrides or delete a template. | Applying a saved setup twice creates no duplicate service. Deleting a template preserves running installations. |
| Configuration export and import | Export a portable manifest with versions, settings, resource preferences and logical credential slots. Map paths, identities and secret references at the destination. | Move between OS architectures with a dry run. Never export plaintext credentials, machine keys, raw sessions or private project content. Reauthorize missing credentials. Project data travels via backup or migration. |
| Organization presets | An authorized operator publishes a scoped revision. After sign-in the user receives allowed settings, locked policy and editable recommendations. | Verify origin, audience and revision. Reconcile local overrides and policy changes. Joining never shares personal tools automatically. Handle offline expiry and withdrawal. |
| AI Configuration Assistant | Ask to reduce RAM while preserving graph access. The assistant proposes on-demand startup, bounded caches and lower concurrency with reasons, expected impact and uncertainty. | Show exact diff, risks and undo path. Reject unauthorized actions. Cancel leaves the installation unchanged. No direct access to secrets or privileged commands. |
| Component Marketplace | Browse providers, engines, plugins and workspace styles. Inspect publisher, versions, permissions, compatibility, dependencies, licence and footprint. | Verify origin, integrity and authorization before activation. Quarantine untrusted packages. Declarative styles cannot install native code. Support a private catalogue and offline import. |
| Portable installation | Prepare an OS and architecture-specific bundle containing the pinned installer, component manifests, approved dependencies, integrity metadata, notices and optional redistributable model assets. | Verify signatures and completeness offline. Reject tampering, wrong platforms and missing artifacts before changes. Never require a public registry, embed credentials or fetch missing content silently. |

Organization-managed deployment can use preapproved policy within its recorded scope. The personal owner retains control of device sharing. A preset is configuration. A portable installation carries binaries. A project backup carries authorized data. Keep the three formats distinct.

# Registry catalogue

[Diwan](README.md) · FR-126 · Logical contracts, planned

These 1,056 views (36 memory, 48 agent, 48 supervisor, 60 security, 48 resource, 48 storage, 48 AI, 48 extension, 48 communication, 48 reliability, 48 distribution, 48 recovery, 48 identity, 48 UI, 48 session, 48 project, 48 environment, 48 quality, 48 delivery, 48 infrastructure, 48 interaction and 48 workflow) describe responsibilities. They need no separate service or table per row. A shared catalogue can project several views from one authoritative object. Reuse existing policy, skills, manifest and provider contracts. Never duplicate an authorization decision or credential.

| Memory group | Six entries in ID order |
|---|---|
| M01–06 · Ownership | Memory Scope, Memory Type, Knowledge Schema, Knowledge Source, Knowledge Ownership, Knowledge Classification |
| M07–12 · Providers | Memory Provider, Embedding Provider, Vector Index, Search Backend, Graph Backend, Storage Adapter |
| M13–18 · Retrieval | Retrieval Strategy, Ranking Strategy, Context Template, Token Budget, Context Compression, Cache Policy |
| M19–24 · Privacy | Access Policy, Privacy Policy, Redaction Rule, Retention Policy, Data Residency, Knowledge Sharing |
| M25–30 · Quality | Validation Rule, Trust Policy, Conflict Resolution, Knowledge Lifecycle, Knowledge Promotion, Feedback Strategy |
| M31–36 · Operations | Memory Event, Benchmark, Migration, Synchronization, Knowledge Export, Memory Extension |

| Agent group | Six entries in ID order |
|---|---|
| A01–06 · Identity | Agent Identity, Agent Profile, Agent Template, Agent Role, Agent Ownership, Agent Version |
| A07–12 · Execution | Runtime Provider, Runtime Adapter, Execution Backend, Agent Lifecycle, Runtime Compatibility, Runtime Extension |
| A13–18 · Routing | Model Provider, Model Catalog, Model Routing, Model Fallback, Model Pricing, Model Compatibility |
| A19–24 · Discovery | Capability, Skill, Tool, MCP Server, Capability Requirements, Capability Discovery |
| A25–30 · Continuity | Execution State, Checkpoint, Snapshot, Migration Strategy, Recovery Strategy, State Schema |
| A31–36 · Placement | Device, Runner, Environment, Sandbox, Resource Pool, Hardware Capability |
| A37–42 · Authority | Agent Permission, Delegation Policy, Autonomy Policy, Credential Reference, Approval Policy, Execution Lease |
| A43–48 · Operations | Agent Performance, Agent Health, Agent Event, Agent Benchmark, Agent Communication, Agent Audit |

## Supervisor views

![36 memory, 48 runtime, 48 supervision and 60 security views share authoritative records.](visuals/catalogue.svg)

**Illustration** · 36 memory, 48 runtime, 48 supervision and 60 security views share authoritative records.

[ADR-0036](../adr/0036-supervision.md) · FR-149. Use the S prefix within this catalogue. Screen IDs belong to a separate namespace. Each row lists six consecutive IDs from left to right.

| Supervisor group | Six entries in ID order |
|---|---|
| S01–06 · Supervision | Supervisor, Supervisor Role, Hierarchy, Delegation, Substitute, Leadership |
| S07–12 · Planning | Mission, Goal, Milestone, Plan, Dependency, Planning Strategy |
| S13–18 · Scheduling | Task, Priority, Assignment, Queue, Capacity, Scheduling Strategy |
| S19–24 · Decisions | Decision, Decision Policy, Risk, Confidence, Escalation, Approval |
| S25–30 · Recovery | Blocker, Failure Pattern, Retry Policy, Recovery Playbook, Fallback, Intervention |
| S31–36 · Quality | Quality Gate, Acceptance Criteria, Evidence, Reviewer, Verification, Regression |
| S37–42 · Economics | Budget, Reservation, Cost Rate, Usage, Forecast, Optimization |
| S43–48 · Continuity | Checkpoint, Execution Lease, Timer, Progress Signal, Audit Event, Handoff |

| Views | Authority and reuse | Required invariant |
|---|---|---|
| S01–06 | Supervisor assignments reference A01 and A04. Resolve delegation through A38 and the leadership epoch at the scheduler | Neither substitution nor delegation increases authority |
| S07–12 | Project authority owns [mission and plan revisions](supervision.md). Planning strategies are pinned descriptors | Reject stale diffs and cyclic dependency edges |
| S13–18 | [Scheduler](review-ownership.md#record-writers) queues reference tasks, A19 requirements and A31–36 capacity | An ineligible candidate cannot win a score tie |
| S19–24 | [Decision journal](controls.md) references A37, A39 and A41 for permission, autonomy and approval policy | S24 displays the scoped approval committed by [Project core](review-ownership.md#record-writers) |
| S25–30 | [Incident history](continuity.md) references A29 and A16 for recovery and model fallback | Preserve task-level retry limits across substitutions |
| S31–36 | Gate records reference the existing QA engine, immutable artifacts and independent identities | Reject stale evidence or a reviewer alias of the author |
| S37–42 | One ledger owns reservations and usage. S39 references A17 for model prices and pinned infrastructure rates | Forecasts and optimizations cannot spend or mint funds |
| S43–48 | S43 reads A26, S44 reads A42, S46 reads A44–45, S47 references A48. Durable timers and handoffs follow the workflow cursor | Reject an expired epoch, duplicate timer and cross-tenant handoff |

Verify unique namespaced IDs, contiguous ranges and all eight ownership tests. Exercise the [supervisor benchmark](supervisor-benchmarks.md) through the shared harness. Never provision 48 daemons or independent policy stores.

## Security views

[ADR-0037](../adr/0037-security.md) · FR-166. Read each row in ascending SEC ID order. Security events use severity S0–S4, distinct from supervisor catalogue S01–48. Resolve all views under current tenant, project and owner policy. Never copy credentials into descriptors.

| Security group | Six entries in ID order |
|---|---|
| SEC01–06 · Identity | Principal, Device Identity, Workload Identity, Service Identity, Session, Enrollment |
| SEC07–12 · Trust | Trust Domain, Trust Level, Trust Evidence, Attestation, Trust Relationship, Trust Revocation |
| SEC13–18 · Authorization | Role, Permission, Capability Grant, Policy, Policy Binding, Authorization Decision |
| SEC19–24 · Credentials | Secret Provider, Credential Reference, Credential Scope, Rotation Policy, Temporary Credential, Credential Revocation |
| SEC25–30 · Isolation | Isolation Provider, Sandbox Profile, Runtime Restriction, Resource Limit, Environment Template, Cleanup Policy |
| SEC31–36 · Network | Network Profile, Destination Policy, Egress Rule, Ingress Rule, Network Gateway, Transfer Policy |
| SEC37–42 · Data protection | Data Classification, Data Ownership, Encryption Policy, Redaction Policy, Retention Policy, Data Residency |
| SEC43–48 · AI security | Input Trust, Content Provenance, Injection Detection, Context Isolation, Output Validation, Memory Trust |
| SEC49–54 · Supply chain | Publisher, Artifact Integrity, Extension Permission, Dependency Policy, Update Trust, Quarantine |
| SEC55–60 · Operations | Security Event, Incident, Audit Policy, Recovery Policy, Emergency Stop, Compliance Check |

| Views | Authority and cross-check |
|---|---|
| SEC01–06 | Enrollment authority binds A01 and A31–32. A replaced device cannot reuse a prior workload session |
| SEC07–12 | Evidence verifier expires claims. A tier cannot override an owner veto |
| SEC13–18 | Existing action service resolves A37–39 and A41, linking S19 and S24. A role cannot mint a grant |
| SEC19–24 | Broker owns secrets. SEC20 resolves A40 references only. Rotation invalidates previously scoped use |
| SEC25–30 | A33–36 expose environment capacity. A failed cleanup excludes the instance from reuse |
| SEC31–36 | Network gateway enforces exact destinations at use. Revalidate redirects and transfers |
| SEC37–42 | M04–06 and M19–24 retain ownership and privacy. A summary cannot expand its audience |
| SEC43–48 | M25–30 keep evidence and promotion checks. A detector verdict cannot authorize an operation |
| SEC49–54 | Package registry pins A12 and A19–24 descriptors. A changed permission suspends activation |
| SEC55–60 | Join A48 and S47 through a scoped audit reference. Verify stop remains available during a recording failure |

## M11 · Graph Backend

Register Neo4j as primary and Relational Graph as lightweight under the existing M11 entry. Advertise placement, schema support, traversal bounds, health, projection lag, rebuild and lifecycle controls. Distinguish managed services from external endpoints. M19 enforces policy, M23 restricts residency and M34 tracks synchronization. Keep M09 vector indexing independent. See the [graph contract](graph.md).

## Installation integration

The [lifecycle engine](lifecycle.md) consumes component manifests and existing registry views. Resolve platform and service capabilities before activation. M11 identifies the graph implementation independently of activation policy. A31–36 expose device and placement constraints. Do not create separate registries per preset, duplicate secret values or load optional services just to list them.

## Resource views

[RM-01–48](resource-registry.md) · FR-182 · [ADR-0038](../adr/0038-resources.md). Governance (01–06), memory (07–12), compute (13–18), agent lifecycle (19–24), storage and I/O (25–30), UI (31–36), distributed resources (37–42) and diagnostics (43–48) reuse the contract below. Reference existing leases, permissions and costs by ID. Count a reservation once across projections.

## Storage views

[DS-01–48](storage-registry.md) · FR-202 · [ADR-0039](../adr/0039-storage.md). Database governance, queries, artifacts, lifecycle, synchronization, events, retrieval and operations each have six views. Link to RM charging records, security policy and memory evidence without duplicating authority.

## AI views

[AI-01–48](ai-registry.md) · FR-221 · [ADR-0040](../adr/0040-ai-routing.md). Six views each for providers, models, routing, context, cost, reliability, local inference and evaluation. Reuse authorized source records by ID. A new view cannot grant access, alter pricing history or duplicate a reservation.

## Extension views

[EXT-01–48](extension-registry.md) · FR-241 · [ADR-0041](../adr/0041-extensions.md). Six views each for governance, tools, MCP, skills, lifecycle, trust, distribution and engineering. Join A19–24 and SEC49–54 by revision. Invalidate scoped projections on revocation.

## Communication views

[NET-01–48](network-registry.md) · FR-261 · [ADR-0042](../adr/0042-communication.md). Six views each for governance, connections, messaging, events, recovery, transfers, security and operations. Reference the existing execution lease, effect receipt, transfer artifact, policy, cursor and budget. Reconnect never grants authority.

## Reliability views

[OBS-01–48](reliability-registry.md) · FR-281 · [ADR-0043](../adr/0043-observability.md). Six views each for governance, metrics, tracing, health, diagnosis, incidents, recovery and learning. Reuse resource and network evidence. Keep audit and restart ownership independent of optional monitoring.

## Distribution views

[DIST-01–48](distribution-registry.md) · FR-301 · [ADR-0044](../adr/0044-distribution.md). Six views each for distribution routes, installation, components, releases, updates, deployment, trust and continuity. Preserve one update authority per component.

## Recovery views

[DR-01–48](recovery-registry.md) · FR-320 · [ADR-0045](../adr/0045-recovery.md). Six views each for backup governance, execution, storage, data protection, verification, restore, disaster recovery and business continuity. Reuse DS manifests and DS-X9.

## Identity views

[IAM-01–48](identity-registry.md) · FR-341 · [ADR-0046](../adr/0046-identity.md). Six views each for identity, organizations, teams, authorization, agent sharing, sessions and devices, administration and governance. Keep account associations local and reuse existing security and runtime authority.

## Workspace views

[UI-01–48](ui-registry.md) · FR-361 · [ADR-0047](../adr/0047-workspace.md). Six views each for workspaces, layouts, components, widgets, design system, navigation, rendering and governance. Reuse command authority, subscriptions and evidence.

## Session views

[SES-01–48](session-registry.md) · FR-381 · [ADR-0048](../adr/0048-sessions.md). Six each for sessions, conversations, presentation, streams, terminals, interactive execution, continuity and governance. Preserve canonical ownership of access, receipts, budgets and recovery.

## Project views

[PM-01–48](project-registry.md) · FR-401 · [ADR-0049](../adr/0049-projects.md). Six views each for projects, work, workflow, scheduling, repositories, worktrees, collaboration and governance. Reuse grants, leases, scoped task state and receipts.

## Environment views

[ENV-01–48](environment-registry.md) · FR-421 · [ADR-0050](../adr/0050-environments.md). Six views each for management, providers, toolchains, provisioning, storage, networking, remote execution and governance. Reuse scoped authority and durable operation receipts.

## Quality views

[QA-01–48](quality-registry.md) · FR-441 · [ADR-0051](../adr/0051-quality.md). Six views each for test management, execution, data, verification, review, regression, reliability and governance. Reuse GQ-01–20 and authoritative receipts.

## Delivery views

[CD-01–48](devops-registry.md) · FR-461 · [ADR-0052](../adr/0052-delivery.md). Six views each for environments, infrastructure, pipelines, builds, releases, deployment, recovery and governance. Reuse scoped authority, immutable artifact identity and durable receipts.

## Infrastructure views

[INF-01–48](infrastructure-registry.md) · FR-481 · [ADR-0053](../adr/0053-infrastructure.md). Six views each for inventory, connections, compute, Kubernetes, network and storage, topology, operations and reliability. Project existing grants and receipts.

## Interaction views

[INT-01–48](interaction-registry.md) · FR-501 · [ADR-0054](../adr/0054-interaction.md). Six views each for core, browser, desktop, vision, security, workflows, verification and operations. Reuse existing grants, sessions and receipts.

## Workflow views

[WF-01–48](workflow-registry.md) · FR-520 · [ADR-0055](../adr/0055-workflows.md). Six views each for definition, logic, scheduling, events, execution, recovery, governance and operations. Reuse session, event, financial and effect records.

[Cross-domain ownership audit](review-ownership.md) · Resolve shared labels before introducing a writer.

## Registration contract

Each descriptor declares a namespaced ID, immutable revision, API range, owner, scope, input/output schema, required permissions, dependencies, resource ceilings, provenance, compatibility and migration hooks. Secrets are references only. Discover metadata without activating providers. Authorize reads before exposing inventory. Validate dependencies and compatibility at install. Record activation, failure, deprecation and retirement in an audit stream.

A19 advertises a tool, A24 probes it, A23 declares its constraints, A37 resolves permissions through the policy service and A42 enforces the [scheduler’s fenced assignment](review-ownership.md#record-writers). M19 reads that same policy. A26 references scoped M07 storage. M32 and A46 use one benchmark harness. The presentation catalogue maps semantic views to styles separately. It never edits A37.

Test duplicate IDs, missing dependencies, dependency cycles, unsupported versions, revoked permissions, stale probes, cross-tenant lookups, safe unload with active references and rollback after a failed upgrade. Retain old revisions until pinned attempts drain. Implement a registry view only when a feature consumes it.

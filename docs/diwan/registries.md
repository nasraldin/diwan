# Registry catalogue

[Diwan](README.md) · FR-126 · Logical contracts, planned

These 132 views (36 memory, 48 agent and 48 supervisor) describe responsibilities. They need no separate service or table per row. A shared catalogue can project several views from one authoritative object. Reuse existing policy, skills, manifest and provider contracts. Never duplicate an authorization decision or credential.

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

![36 memory, 48 runtime and 48 supervision views share authoritative records.](visuals/catalogue.svg)

**Illustration** · 36 memory, 48 runtime and 48 supervision views share authoritative records.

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
| S13–18 | Dispatcher queues reference tasks, A19 requirements and A31–36 capacity | An ineligible candidate cannot win a score tie |
| S19–24 | [Decision journal](controls.md) references A37, A39 and A41 for permission, autonomy and approval policy | S24 records a scoped approval result. No new approval engine |
| S25–30 | [Incident history](continuity.md) references A29 and A16 for recovery and model fallback | Preserve task-level retry limits across substitutions |
| S31–36 | Gate records reference the existing QA engine, immutable artifacts and independent identities | Reject stale evidence or a reviewer alias of the author |
| S37–42 | One ledger owns reservations and usage. S39 references A17 for model prices and pinned infrastructure rates | Forecasts and optimizations cannot spend or mint funds |
| S43–48 | S43 reads A26, S44 reads A42, S46 reads A44–45, S47 references A48. Durable timers and handoffs follow the workflow cursor | Reject an expired epoch, duplicate timer and cross-tenant handoff |

Verify unique namespaced IDs, contiguous ranges and all eight ownership tests. Exercise the [supervisor benchmark](supervisor-benchmarks.md) through the shared harness. Never provision 48 daemons or independent policy stores.

## M11 · Graph Backend

Register Neo4j as primary and Relational Graph as lightweight under the existing M11 entry. Advertise placement, schema support, traversal bounds, health, projection lag, rebuild and lifecycle controls. Distinguish managed services from external endpoints. M19 enforces policy, M23 restricts residency and M34 tracks synchronization. Keep M09 vector indexing independent. See the [graph contract](graph.md).

## Installation integration

The [lifecycle engine](lifecycle.md) consumes component manifests and existing registry views. Resolve platform and service capabilities before activation. M11 identifies the graph implementation independently of activation policy. A31–36 expose device and placement constraints. Do not create separate registries per preset, duplicate secret values or load optional services just to list them.

## Registration contract

Each descriptor declares a namespaced ID, immutable revision, API range, owner, scope, input/output schema, required permissions, dependencies, resource ceilings, provenance, compatibility and migration hooks. Secrets are references only. Discover metadata without activating providers. Authorize reads before exposing inventory. Validate dependencies and compatibility at install. Record activation, failure, deprecation and retirement in an audit stream.

A19 advertises a tool, A24 probes it, A23 declares its constraints, A37 resolves permissions through the policy service and A42 owns the fenced assignment. M19 reads that same policy. A26 references scoped M07 storage. M32 and A46 use one benchmark harness. The presentation catalogue maps semantic views to styles separately. It never edits A37.

Test duplicate IDs, missing dependencies, dependency cycles, unsupported versions, revoked permissions, stale probes, cross-tenant lookups, safe unload with active references and rollback after a failed upgrade. Retain old revisions until pinned attempts drain. Implement a registry view only when a feature consumes it.

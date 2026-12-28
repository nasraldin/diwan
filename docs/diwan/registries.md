# Registry catalogue

[Diwan](README.md) · FR-126 · Logical contracts, planned

These 84 views describe responsibilities. They need no separate service or table per row. A shared catalogue can project several views from one authoritative object. Reuse existing policy, skills, manifest and provider contracts. Never duplicate an authorization decision or credential.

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

## M11 · Graph Backend

Register Neo4j as primary and Relational Graph as lightweight under the existing M11 entry. Advertise placement, schema support, traversal bounds, health, projection lag, rebuild and lifecycle controls. Distinguish managed services from external endpoints. M19 enforces policy, M23 restricts residency and M34 tracks synchronization. Keep M09 vector indexing independent. See the [graph contract](graph.md).

## Installation integration

The [lifecycle engine](lifecycle.md) consumes component manifests and existing registry views. Resolve platform and service capabilities before activation. M11 identifies the graph implementation independently of activation policy. A31–36 expose device and placement constraints. Do not create separate registries per preset, duplicate secret values or load optional services just to list them.

## Registration contract

Each descriptor declares a namespaced ID, immutable revision, API range, owner, scope, input/output schema, required permissions, dependencies, resource ceilings, provenance, compatibility and migration hooks. Secrets are references only. Discover metadata without activating providers. Authorize reads before exposing inventory. Validate dependencies and compatibility at install. Record activation, failure, deprecation and retirement in an audit stream.

A19 advertises a tool, A24 probes it, A23 declares its constraints, A37 resolves permissions through the policy service and A42 owns the fenced assignment. M19 reads that same policy. A26 references scoped M07 storage. M32 and A46 use one benchmark harness. The presentation catalogue maps semantic views to styles separately. It never edits A37.

Test duplicate IDs, missing dependencies, dependency cycles, unsupported versions, revoked permissions, stale probes, cross-tenant lookups, safe unload with active references and rollback after a failed upgrade. Retain old revisions until pinned attempts drain. Implement a registry view only when a feature consumes it.

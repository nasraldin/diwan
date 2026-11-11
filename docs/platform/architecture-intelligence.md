# Architecture intelligence and impact analysis

**Status:** approved target requirements; not implemented. Community scope. This specification does not claim runtime support.

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#architecture-intelligence-and-retrieval). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

## Knowledge ownership

Neo4j is the selected architecture/project graph backend. PostgreSQL remains authoritative for tasks, policies, approvals, assignments, events and indexing jobs. Project code and evidence are the basis for rebuildable knowledge; a graph does not control task locks. See [ADR-0017](../adr/0017-platform-data-and-orchestration.md).

The graph connects repositories/packages/modules/symbols, service/API/event contracts, tables/models/migrations, tests/requirements, infrastructure/releases, ownership and ADRs. Every relationship carries source evidence, repository/revision, extraction configuration and a verification class: static evidence, observed runtime, declared or inferred. Record unresolved links, skipped files and coverage. No dependents found is not proof that none exist when extraction is incomplete.

## Indexing and projection

Use Tree-sitter/SCIP indexers as selected evaluation paths; Enola remains an evaluation candidate. Language syntax alone does not prove full symbol/type resolution. Index exact revisions and maintain separate private/unmerged deltas from the accepted project baseline. Refresh incrementally and invalidate removed source/relationships.

Commit durable indexing/projection work and outgoing events in PostgreSQL, then project idempotent batches to Neo4j. Persist cursor/lag and revision identity. Replay, retry, deletion, revocation and full rebuild must be safe; no best-effort dual-write success claim. Graph outage delays intelligence and produces unavailable/stale responses while operational work and security remain intact.

Local installations need a local Neo4j service with managed readiness, credentials, data directories, resource budgets and offline packaging. Hosted installations use an explicitly scoped connection. Exact edition/version, redistribution and HA topology remain deployment decisions; no paid-only clustering feature is implicitly promised for Community.

## Impact and explorer

Deterministic bounded traversal identifies direct/transitive dependencies, API/schema compatibility, relevant tests and deployment risks. Reports distinguish confirmed, potential and unknown impact and disclose stale/truncated coverage. The supervisor interprets source-backed paths and proposes a plan. It must not invent edges from vector similarity.

The explorer uses hierarchical/query-driven subgraphs rather than rendering every function at once. Users can navigate a service to its API, table, test, ADR and exact source revision. Runtime telemetry enriches the graph only when authorised. Recorded verified fixes/outcomes inform future retrieval; this is project memory, not automatic model training.

## Acceptance evidence

A fixture API/schema change identifies known downstream services/tests with exact source links. Private changes do not replace baseline; deleted source disappears; replay adds no duplicate nodes; revoked members cannot traverse/cache restricted relationships; Neo4j failure does not alter authoritative work. Tasks: DIW-728/729.

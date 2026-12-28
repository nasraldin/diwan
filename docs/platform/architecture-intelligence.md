# Architecture intelligence and impact analysis

**Status:** approved target requirements; not implemented. Community scope. This specification does not claim runtime support.

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#architecture-intelligence-and-retrieval). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

## Knowledge ownership

Use [Neo4j as the primary graph](../adr/0034-knowledge-graph.md) from the first implementation. The lightweight Relational Graph supports the same scoped evidence contract. The project authority owns source records, permissions, locks and approvals. Either projection can be discarded and rebuilt.

The graph connects repositories/packages/modules/symbols, service/API/event contracts, tables/models/migrations, tests/requirements, infrastructure/releases, ownership and ADRs. Every relationship carries source evidence, repository/revision, extraction configuration and a verification class: static evidence, observed runtime, declared or inferred. Record unresolved links, skipped files and coverage. No dependents found is not proof that none exist when extraction is incomplete.

## Indexing and projection

Use Tree-sitter/SCIP indexers as selected evaluation paths; Enola remains an evaluation candidate. Language syntax alone does not prove full symbol/type resolution. Index exact revisions and maintain separate private/unmerged deltas from the accepted project baseline. Refresh incrementally and invalidate removed source/relationships.

Commit indexing jobs and events in the authority transaction. Apply projection batches idempotently. Persist cursor, lag and source revision. Support retry, deletion, revocation and full rebuild. A stale index must disclose incomplete coverage.

Follow the [placement and operations matrix](../diwan/graph.md). Personal Lite keeps graph tables inside SQLite. Personal Advanced can activate local Neo4j on demand or connect remotely. Teams use central Neo4j by default. Keep the agent independent of storage and return unavailable or partial coverage explicitly.

## Impact and explorer

Deterministic bounded traversal identifies direct/transitive dependencies, API/schema compatibility, relevant tests and deployment risks. Reports distinguish confirmed, potential and unknown impact and disclose stale/truncated coverage. The supervisor interprets source-backed paths and proposes a plan. It must not invent edges from vector similarity.

The explorer uses hierarchical/query-driven subgraphs rather than rendering every function at once. Users can navigate a service to its API, table, test, ADR and exact source revision. Runtime telemetry enriches the graph only when authorised. Recorded verified fixes/outcomes inform future retrieval; this is project memory, not automatic model training.

## Acceptance evidence

A fixture API/schema change identifies known downstream services/tests with exact source links. Private changes do not replace baseline; deleted source disappears; replay adds no duplicate nodes; revoked members cannot traverse/cache restricted relationships; projection failure does not alter authoritative work. Apply the [delivery cases](../diwan/graph.md#evidence-required-for-delivery) to DIW-992, DIW-728 and DIW-729.

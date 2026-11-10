# ADR-0017 · Platform data and orchestration

**Status:** Accepted target decision — owner approved the implementation plan on 10 November 2026. Runtime implementation remains planned.

## Context

Retain the existing foundation and support a shared local/server model. SQLite/local-executor and AGE/JanusGraph/ArcadeDB default selections are superseded proposals, not past accepted ADRs. This complements ADR-0002; it does not rewrite it.

## Decision

PostgreSQL remains the operational database in local and hosted deployments. Temporal remains the orchestration engine; open-source self-hosted production needs no paid Temporal licence. The current embedded start-dev service is a development configuration, not a production licence tier. Neo4j is selected for architecture/project knowledge as a rebuildable, permission-aware projection.

## Consequences

Do not introduce a SQLite operational migration or replace Temporal with a new local executor. PostgreSQL controls tasks/approvals/assignments/events; outbox-backed idempotent jobs project source evidence to Neo4j. Graph failure returns stale/unavailable intelligence without changing operational authority. Local Neo4j packaging/resource limits and exact edition/version/terms remain explicit implementation decisions; pgvector is proposed.

## Alternatives considered

Keep the earlier narrow control-room scope, place core engineering features behind Enterprise, or treat model output/tool success as authoritative completion. These conflict with the approved Community scope and evidence requirements. See [platform requirements](../02-product-requirements.md) and the [implementation plan](../superpowers/plans/2026-11-10-platform-expansion/README.md).

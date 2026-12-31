# ADR-0034 · Neo4j as the primary knowledge graph

Accepted target · 28 December 2026 · DIW-1016 · FR-84, FR-124, FR-126

## Decision

The owner selected **Neo4j from the first graph milestone**. Use Neo4j Community as the baseline implementation for team installations and the default graph engine for Enterprise. Offer the **Relational Graph** as a supported lightweight alternative. Personal Lite starts with SQLite graph tables and requires no separate database service. Personal Advanced can opt into managed or remote Neo4j. The [operating contract](../diwan/graph.md) defines placement, recovery and access.

This supersedes only the relational-first graph sequence in [ADR-0033](0033-diwan.md). It restores the Neo4j direction of [ADR-0017](0017-platform-data-and-orchestration.md) and the replaceable graph interface of [ADR-0026](0026-replaceable-engines.md). The shared PostgreSQL and standalone SQLite authorities remain in force. The separate workflow engine decision stays open.

## Why

Dependency impact, links between decisions and incidents, test selection, experience discovery and evidence-backed context all need bounded multi-hop traversal. Building those paths against Neo4j immediately keeps the primary deployment represented in the first implementation. Small offline installations still need a low-overhead path. This decision makes no comparative speed claim.

## Consequences

- Deliver the Neo4j adapter with the graph contract. Do not implement a relational-only phase or condition Neo4j on a comparative benchmark. No backend selection study is requested.
- Both adapters consume authorized, revisioned evidence through the same projection boundary. Neither owns operational state. A graph outage must leave scheduling, approvals, checkpoints and project records intact.
- Maintain a local service lifecycle for managed Neo4j and support remote connections. Do not require a graph server on every team member's machine. Avoid running two projections by default.
- Verify correctness, privacy, replay, resource limits and degradation. Keep historical measurements as scoped evidence. Packaging, version pinning, distribution review and deployment-specific sizing remain implementation work.

This records the approved design. It does not change the beta, install a service, or make any Enterprise feature a prerequisite for Community.

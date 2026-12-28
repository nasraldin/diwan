# ADR-0039 · Database, storage, lifecycle and synchronization

Accepted target · 28 December 2026 · DIW-1016 · FR-184–203

## Decision

Bound interactive work by the active working set. History still affects capacity, index depth, maintenance, broad searches, export and recovery. Quantify that cost separately. Adopt these Community contracts in the Rust core alongside [ADR-0038](0038-resources.md).

- [Storage engine](../diwan/storage.md) owns typed operations, a single authority per project, current state, scoped append-only journal, projections, snapshots and transactional outbox. Preserve ordering where consumed. Measure the transition from the beta global sequence before cutover.
- [Lifecycle](../diwan/data-lifecycle.md) governs four storage tiers, immutable objects, retention, verified erasure, portable packages and recovery. Automatic tier changes cannot destroy required history.
- [Synchronization](../diwan/synchronization.md) exchanges authorized application deltas. Adaptive Sync starts team clients. An offline cache never becomes a second authority.
- [Retrieval](../diwan/retrieval.md) combines bounded text, semantic and graph queries with evidence-based context assembly. Preserve [Neo4j](0034-knowledge-graph.md) as primary graph.
- [Operations](../diwan/storage-operations.md), [DS-01–48](../diwan/storage-registry.md) and [qualification](../diwan/storage-benchmarks.md) specify controls, ten features, cost, failure and acceptance.

## Consequences

Full event sourcing would require replay for ordinary reads. Maintain current rows atomically and allow derived views to lag visibly. Scope removes unnecessary serialization across projects at the cost of explicit coordination across streams. Direct database replication to member devices would couple storage layout to clients and complicate field-level withdrawal. One database per project would multiply files, pools and maintenance at 10,000 projects. Keep separation logical unless measured placement needs justify physical isolation.

This decision supersedes global ordering as a requirement for unrelated operations and full-history loading as a client contract. Historical beta descriptions remain evidence. Inventory consumers, prove replay equivalence at their required scope and retire superseded paths together. No additional mandatory infrastructure, working migration, deployed checks or capacity claim follows from accepting this design. See [delivery](../diwan/delivery.md#storage-evidence-across-gates).

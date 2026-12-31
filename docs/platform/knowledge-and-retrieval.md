# Hybrid knowledge retrieval

[Neo4j](../diwan/graph.md) is the primary traversal backend from the first delivery. The same Knowledge API exposes Relational Graph in lightweight deployments. Authorization covers intermediate paths and candidate expansion. An unavailable projection cannot prove that no dependencies exist.

**Status:** approved target requirements; not implemented. Community scope. This specification does not claim runtime support.

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#architecture-intelligence-and-retrieval). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

Exact/full-text search, semantic retrieval and graph traversal answer different questions. Exact search finds symbols/paths; vectors retrieve related concepts; bounded edge traversal follows evidence-backed relationships. All results name project/repository/revision and source permissions. The supervisor explains evidence and uncertainty rather than treating similarity as dependency proof.

Keep embeddings linked to canonical source/graph entities and model/configuration versions. Changing models invalidates incompatible vectors and schedules a rebuild. pgvector on PostgreSQL is the proposed semantic backend, not an installed dependency. Use FTS5 with SQLite and PostgreSQL FTS where the [preset](../diwan/setup.md) uses PostgreSQL. Apply [memory scope and deletion rules](../diwan/memory.md) to every derivative.

Support prepared local embedding models for offline semantic search and explicitly optional external providers. No model available means exact search and available graph queries still work; do not claim semantic results exist. Imported documents and private branches enter retrieval only under their own access scope.

Query limits, incremental indexes and caches must preserve coverage/freshness. Revocation removes retrieval access and invalidates derived caches. A vector candidate can seed a bounded graph expansion; the returned path still needs source evidence. An unavailable graph index means graph-based impact is unavailable/stale, not replaced by a confident guess.

Acceptance: exact queries open indexed sources; similarity does not create confirmed edges; mixed embedding versions are refused; revoked projects cannot appear through caches; offline absence is explicit. Tasks: DIW-705/730.

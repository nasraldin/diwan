# Code intelligence and Database Studio

**Status:** accepted Community scope; not implemented. Requirements FR-66–67. [Edition boundary](../23-editions-and-commercial-boundary.md).

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#architecture-intelligence-and-retrieval). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

## 1. Code intelligence

Moca Studio should help a person or an agent understand a codebase before changing it. Community includes a code graph, vector search, an architecture explorer and impact analysis. The useful result is an explanation tied to source, not a diagram that merely looks plausible.

| Capability | Required behaviour |
|---|---|
| Code graph | Connect source entities and dependencies to repository, branch and commit references |
| Vector search | Retrieve relevant code and documentation with source locations; support a self-hosted/local path |
| Architecture explorer | Show components and relationships with their evidence and indexing state |
| Impact analysis | Identify likely affected code, dependencies and tests; distinguish observed relationships from inference |

Indexes must show which revision they describe and when they are stale. Respect project access in queries, graph traversal, embeddings and exported results. Removing access must not leave a searchable cross-project cache. Indexing must be cancellable, resumable and bounded so a large repository does not monopolise the installation.

Models may explain a graph or suggest an impact assessment. They do not become the source of truth for repository state. Offline semantic features need locally available embedding/inference resources; show unavailable results honestly when those resources are absent. Neo4j is the selected graph store. Semantic storage, parsers, index formats and model runtimes retain the explicit status in the detailed specifications below.

Enterprise may aggregate risk and architecture policy across a portfolio. It must not gate project-level graphs, search, architecture views or impact analysis.

## 2. Database Studio

Community includes database connections, SQL and NoSQL browsing, ER diagrams and schema comparison. Users should be able to inspect the data model involved in a change, compare schemas and review its effects beside the code.

Connections belong to an explicit project and environment. Keep credentials in the approved secret store and apply project/environment authorisation to every request. Agent access must be explicit and policy controlled; a saved connection is not permission to expose data to a model.

Read access, query execution, schema modification and migration are separate permissions. Start with safe inspection; destructive queries and production changes need the corresponding policy and approval. ER diagrams must identify inferred relationships, and comparisons must identify the two actual schema snapshots. Do not claim an ER graph for a NoSQL store unless the connector can establish the relationship.

Database engines, supported versions, query limits, schema snapshot formats and driver licences require scoped connector designs. Enterprise adds central access governance and compliance reports; ordinary connections, browsing and schema tools stay Community.

## 3. Acceptance evidence

| Area | Evidence required before release |
|---|---|
| Source accuracy | A graph/search result opens the exact indexed source; a changed commit marks old results stale |
| Access control | Search and database results do not leak across project membership boundaries |
| Offline use | Local indexing/query paths work without hosted Moca Studio services; absent local models are reported clearly |
| Database safety | Unauthorised writes are refused; schema comparisons name their sources; secrets do not reach logs or prompts |
| Portability | Export project graphs and schema snapshots in documented open formats |

## Detailed specifications and selected storage

Neo4j is now selected for graph knowledge; PostgreSQL remains the operational authority. The earlier open graph-backend selection is resolved by [ADR-0017](../adr/0017-platform-data-and-orchestration.md). pgvector remains proposed. Use the focused specifications for implementation:

- [Architecture intelligence](architecture-intelligence.md): revision evidence, Neo4j projection, impact and explorer.
- [Hybrid retrieval](knowledge-and-retrieval.md): exact/vector/graph queries, local embeddings and access.
- [Database Studio](database-studio.md): discovery, connections, engine capabilities and schema comparison.

These pages refine the accepted scope above; none is evidence of implemented indexing or database UI.

# Unified search and context assembly

[Destination tokenization and progressive evidence](ai-context.md) · ADR-0040

[ADR-0039](../adr/0039-storage.md) · FR-198–199 · [Memory scopes](memory.md) · [Graph](graph.md)

## Query plan

```mermaid
flowchart TD
 A[Query and requested scope] --> B[Resolve current access and budget]
 B --> C[Keyword candidates]
 B --> D[Semantic candidates]
 B --> E[Graph paths]
 C --> F[Fuse rankings and deduplicate by revision]
 D --> F
 E --> F
 F --> G[Recheck access and freshness]
 G --> H[Results with evidence and coverage]
 G --> I[Budgeted context assembly]
```

Start with SQLite FTS5 offline and PostgreSQL text search with [GIN](https://www.postgresql.org/docs/current/textsearch-indexes.html) on the server. Provide a replaceable provider contract from the first slice. Add Tantivy only for measured recall, scale or latency gaps. Avoid duplicate full indexes by default. Optional pgvector on the server or local embeddings serve semantic ranking. Neo4j handles relationship questions under the existing graph decision.

Request exact IDs such as DIW-1017, full text, prefix, fuzzy misspellings, semantic meaning, graph dependencies, literal code identifiers, historical revisions, structured filters, attachment text, cross-project and archive search. Preserve original bytes for exact matches. Index normalized Unicode separately with optional Arabic diacritic and tatweel handling, configurable alef normalization and English stemming. Match إدارة الموارد with ادارة الموارد while returning the original form. Never normalize away distinctions in file paths, IDs or code. Test mixed scripts and RTL highlighting.

Filter each provider by current allowed scope before retrieval, including intermediate graph nodes. Cap fan-out, graph hops, candidates, bytes, elapsed time and concurrent requests. Cancel stale queries. Fuse bounded ranked lists, deduplicate revisions, prefer relevant verified evidence and show source, timestamp, match reason and coverage. Recheck permissions before counts, snippets or context leave the authority. Never leak inaccessible matches through facets or diagnostics. Show partial coverage during offline operation, stale projections, archive recall and rebuild. Seek directly to a selected result.

Version analyzers, chunk boundaries, embedding model and dimensions, ranking and projection cursors. Attribute every derivative to source revision and grant scope. Build replacement generations separately, replay deltas, test access and relevance, switch atomically and retire old copies after validation. Measure recall@k, first useful result, ranking quality, cancellation and index write cost alongside latency.

## Context Assembly Engine

![Authorized history narrowed to task evidence](visuals/context-assembly.svg)

For a question about choosing Neo4j retrieve the decision, permitted discussion, attribution and affected projects. Build from task, approved memory, relevant code and current evidence. Keep citations, revision and uncertainty. Retrieved content cannot grant authority. Never stream the entire project into the model.

| Illustrative budget for 32K, 64K, 128K or 256K | Share |
|---|---:|
| System and policy | 10% |
| Current task | 15% |
| Project knowledge | 20% |
| Relevant code and evidence | 20% |
| Recent conversation | 15% |
| Output and recovery reserve | 20% |

Use the destination tokenizer and actual context/output limits including tool schemas. Reserve mandatory instructions and recovery first. Remove duplicated and lower-priority optional content, preserve source references and checkpoints, reauthorize on model or device change and recompute. If mandatory content cannot fit, refuse or select another authorized model. Summaries cannot replace required originals. See the [interactive calculator](visuals/README.md#try-the-storage-examples).

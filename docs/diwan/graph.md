# Knowledge graph operations

[Quality target](quality-regression.md) · Expand test scope on incomplete impact and compare with full runs.

[Project target](project-conflicts.md) · Use scoped impact analysis without weakening required tests.

[Session target](session-chat.md) · Resolve scoped evidence and retokenize permitted context on model change.

[Identity target](../diwan/identity-access.md) · Enforce tenant scope and current authority before reads, delivery, billing and effects.

[Authorization during ranking and index rebuild](retrieval.md) · ADR-0039

[Resource contract](resource-lifecycle.md) · Include heap, page cache, rebuild peaks and idle shutdown in local budgets.

**[Security target](../diwan/data-trust.md#knowledge-integrity).** Impact queries must hide inaccessible nodes and return incomplete coverage explicitly. Use the authorized dependency journal when needed.

[Diwan](README.md) · [ADR-0034](../adr/0034-knowledge-graph.md) · FR-84 · Target contract

A supervisor asks what changing token refresh could break. The graph traces the affected API, callers, past incidents, fixes and tests at a specified revision. Each path carries evidence. The answer distinguishes confirmed dependencies from inferences and discloses incomplete coverage. A missing result is never proof that a change is safe.

## Placement

[ADR-0035](../adr/0035-installation-presets.md) defines [editable presets](setup.md#choose-a-preset). Neo4j is primary from the first graph delivery. A preset selects initial settings independently of the edition.

| Starting profile | Authority | Initial graph | Choices |
|---|---|---|---|
| Personal Lite | SQLite WAL | Relational Graph | Choose managed Neo4j on demand or an approved endpoint even at first install. No authority change required. |
| Personal Balanced (default) | SQLite WAL | Managed Neo4j on demand | Retain offline startup. Wake for authorized graph work. |
| Personal Pro | Managed PostgreSQL | Managed Neo4j on demand | Allow explicit always-running mode within budget. |
| Local AI | SQLite WAL | Local Neo4j on demand | Keep evidence, embeddings and inference local by default. |
| Team Server | PostgreSQL | Central Neo4j on demand | Operators may pin uptime or configure a remote endpoint. Clients do not provision Neo4j. |
| Distributed | Shared PostgreSQL | Shared Neo4j | One coordinated activation policy. External operators own remote uptime. |
| Custom | Compatible with topology | Explicit selection | Relational Graph uses tables on the chosen authority. Validate privacy and hardware limits. |

Each project has one operational authority and a rebuildable graph. Use [the lifecycle flow](lifecycle.md#when-does-neo4j-run) to manage activation. Changing graph placement neither moves authority nor expands permissions. Clients retain only permitted cached evidence. Remote requests report connectivity loss.

## Data flow

```mermaid
flowchart TB
    Evidence["Authorized revisions and evidence"] --> Authority["PostgreSQL or SQLite authority"]
    Authority --> Journal["Transactional outbox"]
    Journal --> Worker["Checkpointed projector"]
    Worker --> Adapter["Selected graph adapter"]
    Adapter -->|Primary| Neo["Neo4j"]
    Adapter -->|Lightweight| Rel["Relational Graph"]
    Neo --> Query["Scoped graph queries"]
    Rel --> Query
    Search["Text and optional vector candidates"] --> Query
    Query --> Context["Evidence and coverage for the agent"]
```

Applications, agents, MCP tools and layouts request typed operations through the Knowledge API. Keep drivers and query languages behind the adapter. The application supplies authenticated scope and policy. The model cannot choose credentials, query an arbitrary target or widen scope.

### Projection and query contracts

- **Entities.** Link project, repository, revision, symbol, service, API, table, decision, task, run, test, incident, verified lesson and authorized role experience. Example paths include service → depends on → contract, test → verifies → change and lesson → resolves → incident. Distinguish declared, static, observed and inferred links. Vector similarity alone cannot establish a dependency.
- **Evidence.** Bind tenant, project, stable entity and edge IDs, source revision, extraction version, source reference, validity and policy references. Separate private branch deltas from the accepted graph. Only approved generalized knowledge may cross project boundaries. Never index credentials, raw personal conversations or private reasoning.
- **Writes.** Persist source revision and outbox event atomically. Process bounded batches by scope and ordered cursor. Deduplicate event IDs and reject older versions after updates or tombstones. Advance the durable cursor only after the adapter acknowledges the batch. A crash between write and cursor save must replay safely. Bound retries and quarantine malformed batches with coverage warnings.
- **Reads.** Require an allowed project and revision, permitted edge types, hop and result limits, deadline and cancellation. Check scope on every node and edge before expansion, including intermediate hops. Recheck current authorization before returning citations, counts, paths or model context. PostgreSQL row policies alone cannot protect Neo4j. Deny if current policy cannot be established.
- **Result.** Return permitted paths, source citations, indexed revision, cursor, age, coverage and explicit partial, truncated, unavailable or unsupported status. Bound graph fan-out and page the explorer. Rank full-text results and optional pgvector candidates separately. The [memory engine](memory.md) builds the final context under its own token budget.
- **Revocation.** Enforce current denial immediately even if projection lags. Invalidate scoped caches, drain unauthorized subscriptions and propagate tombstones to affected projections. Reapply current policy and deletion history before publishing any restore. A revoked intermediate node must not leak through reachability or result counts.

## Operations

For managed Neo4j under the default activation policy, start on first authorized graph demand outside the UI thread. Coalesce concurrent starts, check readiness and expose startup progress. Apply configured CPU, heap, page cache, total memory, disk, concurrency and query limits. Include process overhead in accounting. Let the managed service drain active readers and checkpoint pending writes before an idle shutdown. Cancel shutdown on renewed demand. Team operators control shared service uptime. Closing one desktop never stops a shared service.

For remote Neo4j, connect from the authority through authenticated encrypted transport to an approved endpoint. Store scoped credentials by reference, separate projection writes from query access and rotate credentials without exposing them to clients. Probe connectivity, compatibility and tenant isolation before activation. Never start, stop or reconfigure an externally managed server. Restrict managed listeners and require an explicit policy for remote data transfer.

Report active backend, health, projection lag, last successful cursor, backlog, denied requests, memory pressure and resource-limit errors. Exclude sensitive query content from diagnostics. If a graph becomes unavailable, stop graph-dependent claims. Continue authorized exact search, independent semantic retrieval and normal task processing. Block actions requiring verified impact until evidence is available. Never silently create a second graph or treat stale data as current.

On recovery, resume incrementally from the last acknowledged cursor. On corruption, version mismatch or operator-selected backend change, build a separate generation from a consistent source snapshot, then replay retained events and deletions. Verify scope, revision, required edges and source links. Atomically publish the verified generation and invalidate caches. Keep the previous generation quarantined for rollback until retention permits disposal. If rebuilding fails, preserve the prior configuration and disclose staleness. Never restore obsolete permissions.

## Evidence required for delivery

| Scenario | Required result |
|---|---|
| First graph slice | A real Neo4j fixture projects a change and returns a revision-linked dependency path through the Knowledge API. |
| Lite installation | An unmodified Lite setup works offline without installing or probing Neo4j. Explicitly selecting Neo4j retains SQLite authority. PostgreSQL graph tables support explicit lightweight server placement. |
| Long-running session | Concurrent requests share startup. A busy service stays alive, an idle personal instance drains and stops, then resumes from its cursor. |
| Resource exhaustion or remote disconnect | Queries cancel or return bounded partial results. Runs, approvals and writes remain durable. No unauthorized network fallback occurs. |
| Duplicate events, deletes and restart | No duplicate relationships or resurrected deletions. Rebuild and retry retain valid citations. |
| Offboarding or cross-tenant path | Revoked content, intermediate edges, cached counts and hidden relationships stay inaccessible even during replay. |
| Planned switch and failed cutover | Validate the target generation before activation. Retain recoverable source evidence and the previous configuration. |

Apply contract tests independently to supported adapters. There is no Neo4j-versus-relational benchmark, ranking or selection gate. Retain [DIW-951](../../spikes/graph-footprint/README.md) as historical evidence for one environment and follow [product reliability goals](performance.md). Validate actual distribution artifacts separately before shipping.

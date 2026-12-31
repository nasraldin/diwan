# Diwan Storage Engine

[Quality target](quality-review.md) · Validate trusted receipts and current approvals on the exact combined candidate.

[Environment target](environment-continuity.md) · Fence old writers, reconcile effects and preserve the last verified copy.

[Project target](project-git.md) · Reconcile durable receipts and field authority across repositories and providers.

[Session target](session-streams.md) · Commit contiguous authorized deltas and bound presentation independently of execution.

[Workspace target](ui-runtime.md) · Preserve scoped state and cursors through live activation and release obsolete resources.

[Identity target](../diwan/identity-access.md) · Enforce tenant scope and current authority before reads, delivery, billing and effects.

[Recovery target](../diwan/recovery.md) · Require coordinated capture and verified object coverage.

[Distribution target](../diwan/distribution-migration.md) · Require complete write coverage before cutover or recovery.

[Reliability target](../diwan/telemetry.md) · Keep bounded diagnostics private, reuse existing evidence and preserve independent mandatory audit.

[Communication target](../diwan/network-streams.md) · Commit only contiguous authorized deltas and keep control responsive under bulk load.

[Extension contract](extensions.md) · Stage reviewed packages, account for idle release and preserve scoped state through reversible upgrades.

[ADR-0039](../adr/0039-storage.md) · FR-184–189 · [Visual guide](visuals/README.md#try-the-storage-examples)

![Clients, Rust modules and physical stores](visuals/storage.svg)

## Authority and placement

Desktop, web, mobile, CLI, MCP, agents and modules use the same authorized command, query and subscription contracts. Rust modules share transaction, query, journal, sync, lifecycle, cache, search, artifact and backup facilities. No UI SQL or service per responsibility. Owner policy controls location. Keep caches bounded in process.

| Preset | Operational authority | Graph |
|---|---|---|
| Personal Lite | SQLite WAL | Relational by default, optional Neo4j from setup |
| Personal Balanced, personal default | SQLite WAL | Managed Neo4j on demand |
| Personal Pro | PostgreSQL | Neo4j on demand, optional pinned service |
| Local AI | SQLite WAL | Local Neo4j on demand |
| Team Server | PostgreSQL | Central Neo4j |
| Distributed | Coordinated PostgreSQL | Shared Neo4j |
| Custom | Validated topology | Compatible explicit choice |

[Setup](setup.md), Adaptive performance, Adaptive Sync, automation and access remain independent. Store many projects per authority with tenant, project and scope keys in lookups, foreign keys, uniqueness, indexes and cache identities. No idle project requires an open connection. Separate large placements only with evidence. Regional placement and shard moves must fence old writers.

Each persistent type declares its owner, schema version, scope, classification, read/write contract, index and storage budgets, migration, export, backup, retention and deletion tests. These are logical domains.

| Domain | Responsible owner | Authoritative content and boundary |
|---|---|---|
| Identity | Identity service | Principals, devices and credential references, secrets separately held |
| Organization | Membership service | Tenants, teams, grants and revisions |
| Projects | Project core | Settings, placement and archive state |
| Work management | Project core | Tasks, dependencies, plans and approvals |
| Conversations | Messaging | Threads, branches, messages and revisions |
| Scheduling | Scheduler | Execution leases, assignments |
| Agent runtime | Runtime | Attempts, checkpoints and effects |
| Event journal | Project authority | Committed domain facts and causal references |
| Knowledge | Memory service | Decisions, original evidence and permitted experience |
| Artifacts | Object manager | Verified objects, references and versions |
| Security | Policy service | Access policy, restricted audit and holds |
| Synchronization | Sync service | Device cursors, pending operations and acknowledgements |
| Operations | Resource manager | Scoped measurements, maintenance and expiring diagnostics |

## Database policy

SQLite uses a local file, WAL, a single write scheduler per database, bounded readers, short transactions, prepared statements and batches bounded by bytes, items and time. Cap pages per connection, cancel obsolete queries and keep I/O off UI threads. Measure WAL bytes, oldest reader and checkpoint progress. Long readers can prevent reset. Close cursors between pages, expire abandoned readers and checkpoint incrementally in the background. Reserve recovery space and throttle optional writes before exhaustion. See [SQLite WAL](https://www.sqlite.org/wal.html).

Recommend PostgreSQL when measured write waits, concurrent agents, server sharing, maintenance or recovery delays persist after tuning. Show cause, estimated space, downtime, rollback and dry run. Require owner consent. Row count alone never triggers conversion.

PostgreSQL starts with bounded pools, prepared bounded queries, deadlines, index and slow-plan monitoring, statistics and workload-aware vacuum. Scale from local SQLite to pooled PostgreSQL and shared objects, then measured partitioning, background indexing and optional replicas, then project placement and sharding. Read replicas must meet a required revision or route to authority. Keep authorization, reservations, approvals and leases authoritative.

| Relation | Candidate after measurement |
|---|---|
| Events | Time ranges for retention or project hash for concurrent load |
| Messages | Project or conversation hash matching common predicates |
| Audit / usage / telemetry | Retention-aligned ranges / monthly / short time ranges |
| Artifact metadata | Project and digest indexes |
| Tasks, users, projects | Ordinary indexed tables initially |

Check pruning and write amplification. [PostgreSQL partition constraints](https://www.postgresql.org/docs/current/ddl-partitioning.html) restrict global uniqueness. Keep a transactionally updated operation ledger outside time partitions or co-locate by the full uniqueness scope. Test the same operation across a partition boundary. No mandatory Redis, Kafka, Elasticsearch, Kubernetes or standalone vector service. Consider NATS JetStream only after measured outbox fan-out pressure.

## Paging and branches

![Visible messages and prefetch](visuals/messages.svg)

Fetch the latest 50 previews with a matching descending query omitting the cursor predicate. Older pages use a stable exclusive boundary. Bind typed values and authorize before reading. An illustrative PostgreSQL query follows.

```sql
CREATE UNIQUE INDEX messages_timeline
ON messages (tenant_id, project_id, conversation_id, seq);

SELECT message_id, seq, preview, created_at
FROM messages
WHERE tenant_id = $1 AND project_id = $2
  AND conversation_id = $3 AND seq < $4
ORDER BY seq DESC LIMIT 50;
```

Keep sequence immutable. For nonunique sort keys include a stable ID tie-breaker. Bind opaque cursors to scope, filter, order and snapshot generation. Pin the upper watermark for consistent paging while new events arrive. Seek around a result directly. Limit response bytes and row count. Apply to projects, agents, tasks, files, timelines, search, decisions, notifications and audit. No deep OFFSET or eager page loops.

Prefetch one nearby page when budget permits. Evict distant pages while preserving the scroll anchor and draft. Virtualize visible rows, fetch attachments lazily, parse changed Markdown blocks only and patch affected rows by ID. Test [DIW-1017](performance.md#run-history-evidence) with ordered appends, gaps and reconnects.

```mermaid
flowchart TD
 A[Shared immutable prefix] --> B[Revision 3]
 B --> C[Original reply]
 B --> D[Edited question]
 B --> E[Independent agent]
 C --> F[Original continuation]
 D --> G[New response]
 E --> H[Review]
```

Branch by parent revision and fork boundary. Read shared ancestors through bounded lineage indexes, page branch-local sequences independently and reject cycles. Re-evaluate permissions and retention on inherited nodes. Collect shared data only after every permitted reference and hold expires.

## Commit and ordering

The [beta head lock](https://github.com/nasraldin/diwan/blob/5a76bd623dd9e5024358afd19c793098db0a466f/node/internal/events/log.go#L191-L194) serializes appends through commit. This is a potential contention point. Compare scoped and global approaches under one hot project and many independent projects. Preserve every required ordering guarantee through cutover.

```mermaid
flowchart TD
 A[Command and operation ID] --> B{Authorized and current?}
 B -->|No| C[Reject with reason]
 B -->|Yes| D[Begin authority transaction]
 D --> E[Claim operation and validate revision]
 E --> F[State plus event plus outbox]
 F --> G{Committed?}
 G -->|No| H[Rollback or reconcile unknown outcome]
 G -->|Yes| I[Acknowledge durable result]
 G -->|Yes| J[Deliver outbox]
 J --> K[Client projections]
 J --> L[Search and graph]
 J --> M[Supervisor]
```

Recheck grants and revision at commit. A retry of the same scoped operation returns its permitted recorded result. Reject payload mismatch. Keep deduplication through the maximum retry and replay horizon. Expired unknown IDs require reconciliation. Consumers apply idempotently and advance their cursor with their writes. Retry with bounded jitter, isolate poison events and expose lag. Continue independent work during graph/search outage. Defer commands requiring fresh results.

Use UUIDv7 identities for new entities and events. Record `event_id, tenant_id, project_id, stream_id, stream_sequence, operation_id, correlation_id, causation_id, schema_version, occurred_at, committed_at, payload_reference`. Order by committed stream sequence, never clocks or UUID alone. Use run sequence, message sequence, task revision, project journal cursor, device operation sequence and scoped sync cursor. Assign commit-safe positions inside the authority transaction. No cursor may skip a later commit with a lower position. Coordinate cross-project effects explicitly with a durable coordinator, ordered claims and reconciliation. Never infer a total order across unrelated scopes.

Read current tables directly. Version snapshots with scope, schema, integrity manifest and stream watermarks. Rebuild projections into a separate generation, replay the retained tail, compare state and swap atomically. Preserve the prior generation until validation. Prune replay data only after validating snapshots, consumer recovery, audit, retention and holds.

## Streaming durability

| Channel | Guarantee |
|---|---|
| Live stream | Coalesced frame updates, bounded buffers, provisional text clearly marked |
| Recovery buffer | Durable numbered chunks flushed by time or bytes and at boundaries, acknowledge through the last persisted chunk |
| Domain journal | Message start/completion, tool request/completion, approval requirement, checkpoint, failure and task completion |

Persist effect intent and enforce policy before each external call. On crash recover confirmed chunks, label unconfirmed tails and reconcile external effects before retry. Never promise exactly-once delivery to an external system without deduplication or evidence. No durable domain event per token by default. See [volume model](visuals/README.md#try-the-storage-examples).

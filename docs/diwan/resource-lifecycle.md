# Bounded execution, memory and rendering

[Workflow automation](workflow-runtime.md) · Release workers on durable waits and pin running versions.

[Interaction Engine](interaction-surfaces.md) · Keep personal input separate and prove reset before reuse.

[Environment target](environment-resources.md) · Reserve host headroom and verify hard limits before admission.

[Project target](project-benchmarks.md) · Compare fixed visible work and account separately for Git processes and disk.

[Session target](session-streams.md) · Commit contiguous authorized deltas and bound presentation independently of execution.

[Workspace target](ui-runtime.md) · Preserve scoped state and cursors through live activation and release obsolete resources.

[Recovery target](../diwan/recovery-benchmarks.md) · Reserve journal capacity and measure recovery overhead separately.

[Temperature, archive and backup policy](data-lifecycle.md) · ADR-0039

[Resource management](resources.md) · FR-173–175, FR-178–179 · [Acceptance workloads](performance.md)

## Agent residency

An agent identity, experience and task record survive its process. Keep 100,000 registered identities searchable without starting 100,000 workers. Allocate process trees only when work is admitted.

```mermaid
stateDiagram-v2
    [*] --> Dormant
    Dormant --> Loading : Assignment
    Loading --> Running : Verified allocation
    Loading --> Dormant : Admission refused
    Running --> Waiting : External event
    Waiting --> Running : Signal while resident
    Waiting --> Hibernated : Safe checkpoint
    Running --> Hibernated : Pressure and safe boundary
    Hibernated --> Loading : Authorized wake
    Running --> Recovering : Failure
    Recovering --> Loading : Reconciled retry
    Recovering --> Waiting : Uncertain effect
    Running --> Completed : Verified result
    Completed --> Dormant : Resources released
```

| State | Resident cost and exit rule |
|---|---|
| Dormant | Indexed identity only. Fetch scoped references on assignment. |
| Loading | Short preparation hold. Cancel on expiry and release partial resources. |
| Running | Active context, measured process tree and bounded buffers. Stop at a verified boundary. |
| Waiting | Keep only necessary handles while a short wait is cheaper than restore. Persist deadline and wake condition. |
| Hibernated | Durable checkpoint and event subscription. Release eligible processes, model sessions, GPU allocations and slots. |
| Recovering | Reserve recovery space, reconcile effects, fence a failed writer and cap retries. |
| Completed | Verify outcome, persist results and release resources even on cancellation. |

**Posta waits 40 minutes for CI.** Record the last confirmed operation, durable event cursor, expected artifact digest, scoped references and wake predicate. Commit the checkpoint and wake subscription together or reconcile them from a durable outbox. Check again for an event that arrived during suspension. Close eligible resources after confirmation. A duplicate notification wakes only one attempt. Revalidate grants, budget, artifacts, lease and adapter before replay. If revoked, park the protected step. Expire stale waits with a recorded reason.

Each adapter, including Claude Code and Codex integrations, declares native resume, reconstruction from a checkpoint or non-resumable execution with evidence per version. Do not serialize arbitrary OS processes or transfer plaintext credentials. For non-resumable work drain, finish locally or pause for a decision. Keep unconfirmed side effects under [reconciliation](transfer.md).

## Memory tiers

![Active views, recent sessions, disk, durable state and archive](visuals/residency.svg)

| Tier | Keep | Eviction or restoration |
|---|---|---|
| L1 Active | Visible rows, live tasks, GPU textures | Pin only required state. Release off-screen assets and obsolete requests. |
| L2 Warm | Recent sessions and reusable handles | Byte ceiling plus expiry and recency. Shrink on pressure. Partition by scope and revision. |
| L3 Cold | Disk cache and checkpoint references | Evict reproducible cache first. Persist confirmed recovery data independently before removing a copy. |
| L4 Persistent | SQLite, PostgreSQL and verified artifacts | Transactional state, scoped indexes, backup and controlled retention. |
| L5 Archive | Compressed history and object storage | Restore lazily with integrity and access checks. Honor retention and holds. |

Track allocation owner, lifetime, high-water mark, eviction reason and remaining references. Bound caches by bytes and entries, including syntax highlighting, fonts, decoded images, pooled clients and GPU assets. Share immutable data only inside permitted boundaries. Cancel searches on revision changes. Close subscriptions, file watches, timers, temporary files, sockets and child groups on exit, permission changes and failed construction. Use reference counts, cancellation scopes and explicit shutdown. Detect cycles, stuck work and retained allocations even with Rust ownership.

## Rendering and event flow

![A large history stays on disk while the visible window remains bounded](visuals/window.svg)

```mermaid
flowchart TD
    A[Authorized batch] --> B{Expected sequence?}
    B -->|Duplicate| C[Discard duplicate]
    B -->|Gap| D[Bound pending range and recover]
    D -->|History expired| E[Scoped snapshot and cursor]
    D -->|Recovered| F[Apply ordered delta]
    B -->|Next| F
    E --> G[Commit projection and cursor]
    F --> G
    G --> H{Visible?}
    H -->|Yes| I[Invalidate affected rows next frame]
    H -->|No| J[Maintain summary only]
```

- Page by stable keys. Open at the newest bounded window with the matching cursor. Retrieve older rows on demand. Keep a bounded sequence index and scroll anchor. A request from a previous project or account cannot update the new view.
- Append ordered events without reconstructing the full map or sorting history. Update elapsed time, latest file changes, terminal lines, timeline and usage independently. Recover missing ranges with bounded retries. When the gap exceeds the buffer or the cursor expires, reconcile a fresh snapshot with concurrent arrivals before advancing the cursor. Keep durable acknowledgement separate from paint.
- Virtualize projects, agents, conversations, tasks, terminal logs, diffs, file trees, notifications, graph neighborhoods and timelines. Bound overscan by viewport and scroll speed. Parse Markdown incrementally. Never format every historical row to obtain a tail.
- At 30 agents × 100 tokens/s, coalesce 3,000 tokens/s into frame batches. Prioritize input, keyboard navigation, cancellation and approvals. Render visible chat at display cadence, dashboards in batches and hidden tabs as summaries. Stop continuous painting when minimized. Closing a window releases its bindings without stopping an authorized job.
- Enforce the same limits for Majlis, Rukn, Studio, Marsad and installed styles. On hot swap cancel obsolete work, release the prior GPU tree after a successful frame and fall back under the [style guard](resource-operations.md#ten-features). Test RTL, light and dark, resizing and multiple windows.

## Backpressure

Every queue specifies byte, item and age limits, a producer, a consumer, high and low watermarks, overflow behavior, cancellation and a recovery cursor. Keep control capacity separate from data streams. Advertise credits, pause producers at the high watermark and resume below the low watermark. Bound disk spill too. If a durable write cannot complete, withhold acknowledgement and stop unsafe production.

| Stream | Overflow contract |
|---|---|
| Progress | Coalesce latest per attempt. Keep terminal changes durable. |
| CPU and telemetry | Aggregate samples and label gaps. Limit label cardinality. |
| Token streams | Batch chunks and persist required content incrementally. Replay by cursor. |
| Task events | Durable ordered outbox. Slow producers and deduplicate by operation. |
| Approvals | Reserved priority lane and durable requests. Never infer consent from timeout. |
| Security events | Secure durable audit or refuse the sensitive effect. Preserve local stop. |
| Debug logs | Bounded ring plus rotation. Report discarded diagnostics. |
| File changes | Coalesce paths. Rescan safely on overflow with shared watchers. |
| Checkpoints | Reserved storage, atomic publication and integrity check before release. |

## Activation and idle shutdown

Manifests expose startup, steady, peak and restart cost, dependencies, idle window, cancellation support, outstanding writes, reference count and shutdown procedure. Reuse the [component supervisor](lifecycle.md). Collapse simultaneous starts. Keep a single readiness result, bounded retries and backoff. Drain references and durable writes before stopping. Adjust idle windows using measured restart cost and pressure. New demand during cooling cancels shutdown or queues one restart.

| Component | Activate and release |
|---|---|
| UI engine | Open on demand. Dispose window-local state on close. |
| Core service | Follow topology and outstanding work. Shared authority remains available. |
| Supervisor | Wake on durable event or deadline. Preserve scheduling, leases and revocation without busy polling. |
| SQLite | Embedded handles with bounded connections and page cache. |
| PostgreSQL | Preset and authority dependent. Never shut down a required shared or external database. |
| Neo4j | First authorized demand in Personal Balanced. Release eligible managed instances after idle drain. Remote endpoints only close local connections. |
| Vector search, embeddings and local LLM | Lazy index and weight loading, reference-count shared pages, evict unpinned sessions first. |
| Git analyzer and code indexer | Process relevant changes incrementally. Defer speculative rebuilds. |
| Sandbox, browser automation and external CLI | Start per authorized job. Tear down child trees and temporary storage or reset a verified isolated pool. |
| OCR, voice and plugins | Activate explicitly or through authorized use. Release models, streams and subscriptions at idle. |

## Storage and I/O

SQLite uses WAL, bounded pages, keyset pagination, incremental checkpoints and idle maintenance away from the UI thread. PostgreSQL uses bounded connection pools, query deadlines, slow-query and index monitoring, workload-aware vacuum planning and evidence-led partitioning. Budget Neo4j heap, page cache, transaction memory, traversal depth, concurrent queries and incremental projection lag separately. Preserve [graph selection](graph.md) and authorization during rebuilds.

Reserve disk and I/O for journals, checkpoints, restore and backup before downloads, indexing, compaction and migration scratch. Throttle network transfer and retry with jitter. Rotate and compress logs, deduplicate within a permitted scope and enforce storage quotas. Automatically clean only disposable, owned data. Project knowledge, required artifacts, active checkpoints, audit and holds need their retention authority. Test very large stores separately with one million conversations and 100 million events.

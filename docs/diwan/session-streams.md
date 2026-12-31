# Bounded streams, rendering and offline history

[Sessions](sessions.md) · [Transport](network-streams.md) · [Resource lifecycle](resource-lifecycle.md) · [Synchronization](synchronization.md)

## Separate ingest from paint

```mermaid
flowchart TB
    Agents["Model chunks"] --> Mux["Scoped multiplexer"]
    PTY["Terminal output"] --> Mux
    Tools["Tool events"] --> Mux
    Mux --> Order["Sequence and deduplicate"]
    Order --> Q["Bounded queues"]
    Q --> Writer["Durable writer"]
    Writer --> Replay["Replay by cursor"]
    Replay --> Project["Client projections"]
    Q --> Preview["Provisional display"]
    Preview --> Project
    Project --> Scheduler["Frame scheduler"]
    Scheduler --> Visible["Visible panels"]
    Scheduler --> Summary["Background summaries"]
```

Reuse the [communication layer](communication.md) across subscriptions. Isolate transport scopes and generations. Deduplicate by stable event or chunk identity. Commit ordered chunks and final message revision with exact coverage. Replace a provisional tail by ID on confirmation. Never acknowledge an uncommitted preview. Preserve a partial answer as interrupted on producer loss. A replacement attempt cannot silently splice output into the prior one.

| Lane | Admission and overflow |
|---|---|
| P0 | Reserve transport and worker capacity for stop, emergency and revocation. Enforce local expiry even if delivery fails. |
| P1 | Persist chat commits, approval requests and results. Retry with scoped operation IDs. Stop admission if durability fails. |
| P2 | Batch token and PTY ranges with sequence boundaries. Recover gaps from authorized journals or fresh snapshots. |
| P3 | Replace obsolete progress, metrics and presence. Preserve terminal state transitions. |

Bound item count, bytes and oldest age per producer, consumer, session and aggregate. Set high and low watermarks, advertise credits, pause and resume capable producers, schedule fairly and cancel expired work. Disconnect slow consumers before they exhaust shared capacity. If an unpausable producer outruns storage, mark missing optional output explicitly. Pause or stop affected execution if required evidence cannot be saved. Never let a noisy shell block Stop.

![Frame scheduling under load](visuals/ses-stream.svg)

50 agents × 100 tokens/s gives 5,000 tokens/s. Batch visible changes into at most 60 frame submissions per second in one 60 Hz window. Four visible panels can share that submission. Keep the other 46 as summaries. Rendering work still depends on changed content. Measure ingestion, persistence, queue delay, paint and input latency separately.

| Surface | Presentation cadence while changing |
|---|---|
| Active chat or terminal | Up to display refresh |
| Visible dashboard | 10–30 updates/s |
| Background tab | Summary every 1–5 seconds |
| Hidden window | No continuous painting |
| Minimized app | Notifications and compact state only |
| Archived session | No periodic updates |

## Six residency states

![Presentation residency independent of execution](visuals/ses-residency.svg)

| State | Resident resources |
|---|---|
| Hot | Visible nodes and bounded active buffers |
| Warm | Recent tail and navigation anchors |
| Cooling | Save anchors, cancel obsolete work and release subscriptions |
| Cold | Metadata and recovery references |
| Archived | Retained history and index on storage |
| Evicted | No per-session view tree or cache |

Adaptive governs aggregate budgets. Pressure may skip warm retention. Rehydrate through a verified cursor or snapshot. Account for the runner separately. Evicting presentation cannot terminate a process. Share schedulers, pools and connections. Avoid per-idle-session timers, workers, sockets and archive handles. Dispose GPU surfaces after fences. Cancel requests for an old device context before switching.

![A million rows with a 70-row window](visuals/ses-window.svg)

Open the latest 50 previews via [keyset paging](storage.md). With 10 rows of overscan on each side a mid-history view mounts 70. Bound bytes as well as rows. Use variable-height virtualization, background measurement, incremental Markdown and diffs, lazy highlighting and artifacts, progressive images, bounded layout caches and paged search. Preserve the top visible ID and pixel offset during prepends, late image sizing and branch changes where possible. When reading older content show **Jump to latest** and an unread count. Never force scroll. Update only changed projections on ordered append.

## Placement and retention

| Data | Placement |
|---|---|
| Personal history and offline projections | SQLite WAL with scoped caches |
| Shared conversations and session metadata | PostgreSQL authority for teams, relational records locally |
| Message revisions and stream events | Immutable revisions and segmented journals |
| Terminal screen and scrollback | Bounded runner state and permitted client windows |
| Retained terminal history | Policy-controlled compressed segments with sequence ranges |
| Attachments | Scoped content-addressed object storage |
| Search and knowledge | Preset full-text index, permitted vectors and Neo4j or relational projections |
| Checkpoints | Verified durable snapshots and artifact references |

Keep visible rows in memory, recent pages on local SSD, durable history and checkpoints in primary storage and compressed segments in archive. Rotate by size and time, compress cold segments with Zstandard, index incrementally, deduplicate within scope and enforce per-project quotas. Coalesce replaceable progress in derived output. Preserve required audit and held data separately. Reserve space for recovery. Report lost optional ranges and block unsafe writes under disk pressure.

Estimate raw GiB/day as `sessions × KiB/s × hours × 3600 / 1048576`. At 20 × 10 × 8 hours, 30 days yields 164.79 GiB raw and 41.20 GiB at assumed 4× compression. Measure real ratios, indexes, backups and storage overhead separately.

## Device synchronization

```mermaid
sequenceDiagram
    participant A as Mac
    participant S as Core
    participant B as Tablet
    A->>S: Submit scoped operation ID
    S->>S: Authorize and persist
    S-->>A: Commit receipt
    S-->>B: Authorized delta
    B->>B: Disconnect and retain draft
    A->>S: Continue conversation
    B->>S: Reconnect with own cursor
    S-->>B: Missing ranges or scoped snapshot
    B->>B: Commit data, IDs and cursor together
    B->>S: Submit pending message
    S->>S: Check grants, revision and deduplicate
    S-->>A: Committed update
```

Sync messages, branches, scoped pins, personal read position and permitted session references. Opt in to personal draft sync. Preserve both concurrent drafts and offer comparison or fork. Load attachments lazily. Keep search history and geometry local. The controller owns PTY dimensions. Recording requires policy and consent. Exclude credentials and never replay terminal input on reconnect.

A device cursor binds identity, device, scope, filter, policy and generation. Pause only the gapped stream. Recover from the last contiguous commit. On expiry quarantine stale projections, preserve permitted drafts and stage an authorized snapshot with a retained tail before atomic replacement. Recheck pending operations against tombstones and current grants. Do not share another device’s cursor or infer gaps from filtered global IDs.

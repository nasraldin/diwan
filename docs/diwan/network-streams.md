# Real-time events, agent messages and transfers

[Workflow automation](workflow-events.md) · Persist accepted events and isolate subscription cursors.

[Session target](session-streams.md) · Commit contiguous authorized deltas and bound presentation independently of execution.

[ADR-0042](../adr/0042-communication.md) · [Communication core](communication.md) · [Durable synchronization](synchronization.md) · [Benchmark](network-benchmarks.md)

## Subscribe by view

![Illustrative event funnel](visuals/net-filter.svg)

The 100,000 platform events per second in the diagram become 12,000 authorized workspace events, 800 active-project events and 80 relevant task events. Ten paint batches per second illustrate aggregation. Never reveal hidden counts. Durable transitions stay available at source. Critical control bypasses the paint timer.

| View | Data contract |
|---|---|
| Majlis | Project summaries, approvals and alerts |
| Rukn | Selected conversation and current task |
| Studio | Active files, execution deltas and visible terminal tail |
| Marsad | Aggregated health and incidents |
| Closed project | Summary changes and required notifications |
| Background window | Minimal authorized updates with lower sampling |
| Closed application | Release all view subscriptions. Service execution can continue |

Apply access filters on the server before matching view interests. Expire abandoned subscriptions. Share identical authorized feeds with reference counts. Release view-specific state on scope, account or style change. Use keyed deltas and virtualized windows. Do not merge, sort or render all history per event. A disconnected viewer must not pin the journal.

```mermaid
sequenceDiagram
 participant C as Client
 participant A as Authority
 participant L as Local store
 C->>A: Authenticate and request scope
 A-->>C: Snapshot at committed watermark
 C->>L: Stage and replace authorized projection
 C->>A: Subscribe after watermark
 A-->>C: Ordered scoped delta page
 alt Valid page
 C->>L: Commit data, IDs and cursor together
 C->>A: Acknowledge durable position
 else Gap or malformed event
 C->>L: Keep last good cursor
 C->>A: Bounded replay or scoped resnapshot
 end
```

Order within each authorized stream and generation. A filtered global sequence is insufficient to prove a gap. Bind opaque cursors to identity, device, scope, policy and generation. Retain the tail during bootstrap. Deduplicate repeated pages. A caught-up marker cannot advance past a failed required event. Quarantine poison data with redacted diagnostics and bound retries. Expired or ahead cursors require a fresh scoped snapshot. Refresh authorization and preserve permitted drafts before submission. Advance only after successful application. Never replay writes solely because the network recovered.

## Four traffic planes

| Plane | Traffic | Scheduling |
|---|---|---|
| Control | Cancellation, permission withdrawal, deadlines and assignments | Reserved urgent capacity and independent expiry checks |
| Events | Confirmed state, messages, progress and streaming | Durable replay plus bounded transient batches |
| Data | Files, artifacts, snapshots | Separate bulk connections when needed, resumable chunks |
| Telemetry | Health, metrics and diagnostics | Opt-in bounded sampling with retention limits |

An upload of 5 GB must not delay cancellation behind the file. Reserve resources across queues, scheduling and transport. Where one ordered connection cannot isolate blocking, separate control traffic physically. If control becomes unreachable, local grant expiry still stops restricted work.

![Connection pressure and actions](visuals/net-pressure.svg)

Bound bytes, item count and oldest age per connection, agent, workspace and server. Give P0 cancellation and revocation reserved capacity. Persist P1 commands and results before delivery. Batch P2 logs and streaming. Replace obsolete P3 presence and metrics. Use weighted fair scheduling, aging and admission limits. Replenish credits on consumption. Under overload pause the slow reader and resume from cursor. Release buffers on cancellation. The illustrated 25%, 55%, 80% and 98% occupancies are examples rather than fixed thresholds.

Send permission withdrawal, cancel, approval requests, completed tasks and committed chat messages promptly. Batch model tokens briefly. Batch terminal output with sequence boundaries. Sample CPU and memory. Keep the latest progress value, aggregate background statistics and fetch debug logs on request. Never coalesce away a required transition or audit record.

## Agent communication broker

![Seven peers compared with mediated messaging](visuals/net-broker.svg)

A full undirected mesh of 1,000 permanent peers needs 499,500 links. Use logical broker channels, multiplexed by runner, with recipient and sender authorization, correlation, expiry, quotas and loop limits. A channel name conveys no rights. Membership changes invalidate delivery. Rust handles operational messages deterministically without model inference by default.

| Message family | Semantics |
|---|---|
| Direct Message, Request / Response | Address one authorized agent and correlate a bounded reply |
| Group Channel, Task Channel, Project Channel | Scope discussion to membership, task or project |
| Broadcast, Event Subscription | Resolve permitted recipients at delivery and bound fan-out |
| Delegation, Handoff | Reference an assignment or portable checkpoint, never credentials |
| Review Request, Approval Request | Preserve independence, required human gate and expiry |
| Knowledge Exchange | Share reviewed evidence under source and receiving policy |

## Artifact transfer engine

```mermaid
flowchart TD
 A["Authorize direction and byte budget"] --> B["Pin manifest and chunk map"]
 B --> C{"Verified local ranges"}
 C -->|Available| D["Request missing ranges"]
 C -->|None| E["Start bounded parallel chunks"]
 D --> E
 E -->|Interrupted| F["Persist verified ranges"]
 F --> A
 E -->|Complete| G{"Verify full content"}
 G -->|Valid| H["Publish atomic artifact reference"]
 G -->|Mismatch| I["Quarantine and diagnose"]
```

Support upload, download, pause, resume, background scheduling and partial reads. Adapt chunk size, parallelism and compression to bandwidth, RTT, CPU, battery and metering. Bound decompression. Use deltas only against a verified base. Deduplicate within authorized storage scope. Enforce project and device bandwidth caps. Direct object storage transfers require expiring grants scoped to object, direction and limits. Reauthorize on renewal. Check range integrity and final content before publication. At 93% interruption reuse only verified matching ranges. Clean abandoned parts by retention policy. Do not advertise partial files as complete.

# Backup and disaster recovery

[ADR-0045](../adr/0045-recovery.md) · Accepted target · [Visual guide and offline lab](visuals/README.md#try-the-recovery-examples)

## Baseline and gap

The Compose [backup script](../../deploy/backup/backup.sh) takes sequential custom-format dumps of Diwan and both Temporal databases. Nightly default 02:30, 14 nightly and 14 labelled sets, a 26-hour freshness check, manual export, SHA-256 checksums and archive listing provide a baseline. Each dump has its own snapshot. A live set can straddle a workflow transition. Quiesce writers for a coordinated baseline. The [restore script](../../deploy/backup/restore.sh) checks sums, refuses active connections and takes a pre-restore copy. Preserve the expected digest outside the backup writer's control. The original server key must be separately recoverable for existing authentication material. See [deployment instructions](../../deploy/README.md).

A readable archive alone cannot demonstrate a working restore. Everything below describes the target. Do not infer coverage of devices, files, keys, point-in-time recovery or automatic failover from today's database sets.

## Twelve responsibilities

![Recovery architecture](visuals/dr-engine.svg)

Run the native Rust engine locally without AI, network or Neo4j. Ship an independently verifiable Recovery tool that can start without the normal UI or Core. Share libraries, bounded queues and existing storage and audit authorities across these logical units.

| Unit | Accountable outcome |
|---|---|
| Recovery Orchestrator | Coordinate scope, authority and one durable operation ID |
| Backup Engine | Stream protected snapshots to selected destinations |
| Snapshot Manager | Establish the cross-store recovery boundary |
| Incremental Engine | Track changed content and dependency chains |
| Backup Scheduler | Admit work against deadlines and resource reservations |
| Backup Storage Manager | Resolve adapters, quotas and retention |
| Integrity Verifier | Check manifests, chunks and restore evidence |
| Recovery Planner | Rank eligible points by coverage, time, cost and risk |
| Restore Engine | Materialize a resumable isolated candidate |
| Disaster Recovery Manager | Fence, promote, monitor and fail back |
| Continuity Manager | Recover task ownership and reconcile effects |
| Recovery Auditor | Preserve decisions, exclusions and verification evidence |

## What travels

![Recovery priorities](visuals/dr-priority.svg)

| Class | Default scope and conditions |
|---|---|
| P0 critical | Projects, workspaces, agent identities, permitted memory, task checkpoints, permission history, audit, key references, journals and execution receipts. Include authorized unpushed commits and working changes. Report excluded local edits. |
| P1 important | Conversations, history, artifacts, documents, skills, plugins, custom workspace styles, budgets, workflows and provider settings. Promote execution-critical dependencies to P0. Reverify executable content. |
| P2 rebuildable | Neo4j projections, search indexes, derived embeddings and previews only when complete, permitted inputs and compatible rebuild tools survive. Otherwise protect the unique source or report the gap. |
| P3 disposable | Temporary files, download and build caches and disposable logs. Preserve mandatory audit and unique evidence separately. |

Separate personal and organizational copies. Preserve identity and experience independently of model availability. Record model revisions and licenses. Make reproducible weights optional. Protect private or unavailable weights explicitly where authorized. Store credential references separately from [key recovery](recovery-trust.md).

## Twelve backup modes

| Mode | Recovery dependency |
|---|---|
| Full | Complete authorized scope at a verified boundary |
| Incremental | Base and every required change since the previous point |
| Differential | Base and cumulative changes since that base |
| Continuous Protection | Durable change stream with monitored gaps |
| Point-in-Time Recovery | Compatible base and uninterrupted logs through the selected instant |
| Project | Project closure including shared references and access boundaries |
| Workspace | Selected layout, settings and authorized worktree state |
| Agent | Identity, experience and portable checkpoint within the grant |
| Configuration | Validated settings and credential slots |
| Pre-Operation Snapshot | Prior state before a sensitive change |
| Disaster Recovery | System data, recovery dependencies, deployment inventory and separate key path |
| Portable | Validated cross-device package with explicit path and principal mapping |

A portable export cannot recreate missing journals. Combine scope and capture method explicitly. Default to incremental after a verified base.

## Publish one recoverable point

```mermaid
flowchart TD
  A[Authorize scope and pin objects] --> B{Common boundary available?}
  B -->|Yes| C[Record consistent snapshots and cursors]
  B -->|No| D[Quiesce participating writers]
  D --> C
  C --> E[Stream protected chunks]
  E --> F{Complete verified closure?}
  F -->|No| G[Keep partial and mark gap]
  G --> E
  F -->|Yes| H[Publish signed manifest atomically]
  H --> I[Schedule isolated drill]
```

Bind source, tenant, schema, parent, policy revision, database timeline, workflow and audit positions, checkpoint IDs, object versions, digests, key references and exclusions in the signed manifest. Use a coordinated barrier or proven replay to a common committed boundary. A wall clock cannot align three independent snapshots. Release quiescence after durable capture. Refuse publication if any required participant lacks coverage. Track last verified point per destination and disaster scope.

Use content-defined chunking, deduplication inside an authorized protection domain, Zstandard compression and client-side encryption before upload. Keep cross-tenant equality private. Bound parallel streaming, memory and retry traffic. Resume multipart transfers only from verified boundaries. Build synthetic full sets from verified content, then compact incremental chains. Test the replacement before releasing old references. Recheck retention, holds, readers and all dependent restore points before garbage collection.

![Seven-day storage comparison](visuals/dr-storage.svg)

With 100 GB, 2 GB daily changes and seven days, seven full sets cost 700 GB. A base and six increments cost 112 GB, saving 84% before compression. For D days, N destinations, starting size S, daily change fraction C and compression saving Z, estimate S × (1 + C × (D − 1)) × (1 − Z) × N. Add journal, scratch, retention overlap and periodic bases separately.

## Destination adapters

![Destination choices](visuals/dr-destinations.svg)

Support internal SSD, external HDD, USB and local directories, NAS, SMB/NFS, SFTP, WebDAV and another Diwan server. Qualify Amazon S3, Cloudflare R2, Backblaze B2, MinIO, Wasabi, Azure Blob Storage, Google Cloud Storage, Google Drive, OneDrive and Dropbox independently. Custom [plugins](extensions.md) declare capabilities. Probe versioning, immutable retention, multipart resume, consistency, authentication, quotas and restore throughput. Refuse unsupported guarantees. Allow fully local operation.

Recommend **3-2-1-1-0**. Keep three copies including the original, two media types, one off-site copy, one offline or immutable copy and zero unresolved verification errors. Count shared credentials and correlated storage failures when evaluating independence. Show unmet conditions even if the local backup succeeded.

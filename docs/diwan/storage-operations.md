# Storage operations and client parity

[Recovery target](../diwan/recovery.md) · Require coordinated capture and verified object coverage.

[ADR-0039](../adr/0039-storage.md) · FR-200–201 · [Lifecycle](data-lifecycle.md) · [Simulator](visuals/README.md#try-the-storage-examples)

## Ten features

| ID | Feature | Owner and acceptance |
|---|---|---|
| DS-X1 | Storage Inspector | Storage manager reconciles physical and logical bytes by permitted project, agent, member, conversation, model, plugin, database, index and backup without double counting. |
| DS-X2 | Project Time Machine | History reader opens a retained snapshot at a chosen date, replays permitted deltas read-only and compares decisions, tasks, conversations, cost and test outcomes. |
| DS-X3 | Smart Archiving | Tier manager moves eligible idle projects, verifies recall and keeps active approvals available. |
| DS-X4 | Portable Projects | Package manager round-trips a scoped .diwan bundle, denies tampering and remaps permissions. |
| DS-X5 | Selective Offline | Sync service pins chosen projects, chats or objects within policy, reports missing bytes and honors withdrawal. |
| DS-X6 | Conversation Branching | Messaging forks immutable history for another model or agent. Verify unchanged original and safe shared-reference deletion. |
| DS-X7 | Universal Historical Search | Retrieval opens authorized files, code, messages and decisions at source revision, including archived projects. |
| DS-X8 | Database Health Doctor | Diagnostics explains slow plans, index cost, WAL growth, bloat and sync lag. Offer bounded repairs with a plan. |
| DS-X9 | Data Integrity and Recovery Center | Recovery owner verifies object integrity, backup chains, isolated restore and missing-data reports. |
| DS-X10 | Predictive Storage Planning | Resource manager forecasts exhaustion and cost from measured growth and agent activity, shows assumptions and uncertainty and never purchases capacity automatically. |

Inspector exposes quotas, tiering, dry-run cleanup, pinned data, last verification and reclaimed bytes. Revalidate each item at execution. A remote archive frees local space only after verified transfer. Separate expired logs from audit, disposable cache from originals and inactive staging from live uploads.

In the Posta example compare 15 and 22 December. Test pass rate falls from 99% to 87%. Ask the supervisor to investigate intervening decisions, cite evidence and propose repairs. Temporal correlation alone cannot establish cause. An experimental fork needs a fresh identity, current grants and isolated execution. Never restore expired access, republish or re-execute past effects from the viewer.

## Maintenance scheduler

| Work | Trigger and bounds |
|---|---|
| SQLite checkpoints | WAL size, reader age and pressure, incremental work outside UI |
| Index maintenance and statistics | Measured plan drift, bounded cost windows |
| PostgreSQL vacuum | Monitor backlog, dead tuples and transaction age. Protect essential maintenance under load. |
| Cache cleanup and orphan checks | Pressure or scheduled batches with grace periods and reference rechecks |
| Integrity checks and backup verification | Progressive scans and periodic isolated restore drills |
| Archive migration and compaction | Policy, free scratch space, I/O budget and resumable checkpoints |
| Search rebuild and graph reconciliation | Corruption, incompatible generation or cursor lag, separate builds and replay |

Use [resource admission](resources.md) with disk reserves for journals, restore and recovery. Throttle optional jobs, resume by durable progress and expose stalled work. On index corruption quarantine the generation, offer safe partial reads, rebuild separately, validate output and policy, switch then retire. On primary corruption suspend affected writes and dispatch, preserve evidence and sound copies, enter recovery mode and require authorized recovery. No autonomous destructive repair.

## Planned CLI surface

Use the same typed operations, permissions and scoped audit across desktop, web, mobile where supported, CLI, MCP and agents. Support `--json`, progress, cancellation at safe points, dry runs for mutations and explicit authorization for destructive changes. Report unsupported operations and partial results. The following commands describe the target only.

```bash
diwan storage status
diwan storage inspect
diwan storage usage
diwan storage health
diwan storage quota
diwan storage cleanup --dry-run

diwan database status
diwan database inspect
diwan database verify
diwan database migrate --plan

diwan search status
diwan search explain "Neo4j"
diwan search rebuild --project posta

diwan sync status
diwan sync pause
diwan sync resume
diwan sync conflicts
diwan sync devices

diwan archive list
diwan archive create --project marsa
diwan archive restore --project marsa

diwan backup create
diwan backup list
diwan backup verify
diwan backup restore --plan

diwan project export posta
diwan project import posta.diwan
```

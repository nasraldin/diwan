# Database, storage and sync registry

[ADR-0039](../adr/0039-storage.md) · FR-202 · [Registration contract](registries.md#registration-contract)

Each name identifies a registry view. The group owner is accountable for every row in that group. Record the canonical source, version, placement, scope, units, lifecycle hooks, retention, access, failure response and test evidence. Reference RM costs, security decisions and memory revisions by ID. Reject collisions, missing owners and unsupported versions. Test denial and disposal for every row.

## Database governance

Owner · Storage core

| ID | Registry | Acceptance check |
|---|---|---|
| DS-01 | Database Engine | Probe capabilities and reject unsupported topology |
| DS-02 | Database Authority | Fence the old generation on a project move |
| DS-03 | Schema | Reject unknown mandatory fields and validate versions |
| DS-04 | Migration | Interrupt staging and restore verified source |
| DS-05 | Data Ownership | Reject persistence without owner and lifecycle |
| DS-06 | Transaction Policy | Fail between state and journal and verify atomic rollback |

## Query and performance

Owner · Query planner

| ID | Registry | Acceptance check |
|---|---|---|
| DS-07 | Query Contract | Cancel expired reads and bound bytes and rows |
| DS-08 | Index | Record read benefit, plan and write cost |
| DS-09 | Pagination | Seek a deep page with no duplicates across concurrent appends |
| DS-10 | Projection | Rebuild at watermark and compare with current state |
| DS-11 | Partition | Reject duplicate operations across a time boundary |
| DS-12 | Connection Pool | Saturate workers and prove bounded waits and release |

## Storage and artifacts

Owner · Object manager

| ID | Registry | Acceptance check |
|---|---|---|
| DS-13 | Storage Provider | Verify durable publication after interrupted upload |
| DS-14 | Storage Location | Reject placement outside permitted region or scope |
| DS-15 | Artifact | Verify digest and immutable version on recall |
| DS-16 | Content Reference | Retain objects referenced by active checkpoints |
| DS-17 | Compression | Round-trip content and cap expansion |
| DS-18 | Deduplication | Share allowed bytes once without foreign existence disclosure |

## Data lifecycle

Owner · Retention controller

| ID | Registry | Acceptance check |
|---|---|---|
| DS-19 | Data Classification | Apply the most restrictive inherited copy constraint |
| DS-20 | Retention Policy | Expire disposable logs while preserving required audit |
| DS-21 | Storage Tier | Keep pinned work available during migration |
| DS-22 | Archive | Refuse to release local bytes after failed verification |
| DS-23 | Deletion | Track derivatives and outstanding device acknowledgements |
| DS-24 | Legal Hold | Stop collection if a hold arrives before removal |

## Synchronization

Owner · Sync service

| ID | Registry | Acceptance check |
|---|---|---|
| DS-25 | Sync Protocol | Reject unsupported versions and stale generations |
| DS-26 | Device Sync | Honor offline expiry and refresh grants first |
| DS-27 | Cursor | Crash mid-page and replay without skipping data |
| DS-28 | Conflict Resolution | Preserve both overlapping edits until reviewed |
| DS-29 | Offline Operation | Resubmit after lost acknowledgement with one effect |
| DS-30 | Replication Policy | Exclude no-copy fields from a full offline request |

## Events and recovery

Owner · Journal owner

| ID | Registry | Acceptance check |
|---|---|---|
| DS-31 | Event Schema | Validate causal references and supported payload versions |
| DS-32 | Event Stream | Preserve commit order per stream under contention |
| DS-33 | Outbox | Restart a consumer after delivery before acknowledgement |
| DS-34 | Idempotency | Reject payload reuse under the same operation ID |
| DS-35 | Snapshot | Validate all watermarks and object dependencies |
| DS-36 | Replay | Restore projections without calling live tools |

## Search and knowledge

Owner · Retrieval service

| ID | Registry | Acceptance check |
|---|---|---|
| DS-37 | Search Provider | Degrade visibly on missing optional providers |
| DS-38 | Search Index | Rebuild without exposing withdrawn records |
| DS-39 | Text Analyzer | Match Arabic variants while preserving literal code |
| DS-40 | Embedding | Reject incompatible dimensions or model version |
| DS-41 | Search Ranking | Measure relevance on permitted multilingual fixtures |
| DS-42 | Context Retrieval | Rebudget on model change without losing policy or sources |

## Reliability and operations

Owner · Recovery operator

| ID | Registry | Acceptance check |
|---|---|---|
| DS-43 | Backup | Verify full and incremental chain including keys |
| DS-44 | Restore | Recover in isolation and apply later erasures |
| DS-45 | Integrity | Quarantine corrupted content and report affected scope |
| DS-46 | Maintenance | Pause optional work under disk pressure |
| DS-47 | Storage Diagnostics | Redact private paths, prompts and credentials |
| DS-48 | Data Performance Benchmark | Reproduce fixed windows across increasing history |

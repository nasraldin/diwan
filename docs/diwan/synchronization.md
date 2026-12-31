# Authorized application synchronization

[Project target](project-git.md) · Reconcile durable receipts and field authority across repositories and providers.

[Session target](session-streams.md) · Commit contiguous authorized deltas and bound presentation independently of execution.

[Workspace target](ui-runtime.md) · Preserve scoped state and cursors through live activation and release obsolete resources.

[Identity target](../diwan/identity-access.md) · Enforce tenant scope and current authority before reads, delivery, billing and effects.

[Communication target](../diwan/network-streams.md) · Commit only contiguous authorized deltas and keep control responsive under bulk load.

[ADR-0039](../adr/0039-storage.md) · FR-195–197 · [System authority](system.md) · [Data lifecycle](data-lifecycle.md)

![Central authority and scoped device caches](visuals/sync.svg)

## Team placement

A team server owns PostgreSQL. macOS, Windows and Linux desktops use bounded SQLite caches. Browser and future mobile clients negotiate supported local storage, quotas and offline policy explicitly. No direct database replication to member devices. A personal local authority can execute eligible local work offline. A team cache never takes leadership. Stop privileged work at lease or grant expiry.

| Mode | Download boundary |
|---|---|
| Online Only | On-demand reads with no persistent team content |
| Metadata Only | Authorized names and summaries |
| Recent Activity | Recent permitted threads and events |
| Selected Projects | Chosen projects within local quotas |
| Full Offline | All locally permitted records in the chosen scope after capacity check |
| Adaptive Sync | Team default. Adjust recent windows, pinning and prefetch to usage, policy, power, network and storage |

No mode overrides a no-copy policy. Explain unavailable data, pending downloads and last verified coverage. On a new Mac with ten million server messages, resolve identity, settings and grants, page allowed projects, hydrate recent summaries and enable input. Fetch the selected thread, then background deltas and pinned files under budget. Never require a full account download.

## Protocol

1. Negotiate protocol/schema version, authenticated principal, device, grant epoch, dataset generation and requested scopes. Reject stale or unsupported writers with a reason. Do not expose hidden sequence gaps.
2. Return an authorized consistent snapshot at a committed watermark and a resumable cursor bound to identity, device, scope, policy and generation. Retain the tail through bootstrap. Subscribe after that watermark to close the snapshot/live race.
3. Pull bounded ordered delta pages including withdrawals and tombstones. Verify continuity within the authorized feed. Apply each page, processed IDs and cursor in one local transaction, then acknowledge. Duplicate pages become no-ops. On gaps pause that scope and recover from the last durable cursor.
4. Save offline edits as durable draft operations with stable ID, device sequence, base revision, dependencies and scope. On reconnect refresh policy first. Submit permitted commands in dependency order, reauthorize at commit and return a durable receipt or explicit conflict. Never replay actions merely because a socket reconnected.
5. For an expired cursor, old device or revoked scope, quarantine stale content, preserve permitted unsent drafts separately, obtain a fresh scoped snapshot in staging and atomically replace the cache. Validate pending commands against current policy, revisions and deletion records. Reject stale generations even after tombstones expire. A year-old laptop cannot recreate a deleted object.
6. Apply backpressure, bounded retries with jitter and resumable chunks. Track lag, oldest pending command, grants, coverage, cursor age and conflicts per permitted scope. A slow device must not pin the journal indefinitely.

```mermaid
sequenceDiagram
 participant N as Nasr Mac
 participant S as Authority
 participant A as Ahmed PC
 S->>N: Task revision 12
 S->>A: Task revision 12
 Note over N: Offline draft based on 12
 A->>S: Update task
 S->>A: Accepted revision 13
 N->>S: Reconnect and submit base 12
 S->>S: Verify current access and compare fields
 alt Independent edits
 S->>N: Commit revision 14
 else Overlapping edits
 S->>N: Show permitted versions and preserve draft
 else Access withdrawn
 S->>N: Deny and invalidate affected cache
 end
```

## Conflict policies

| Type | Resolution |
|---|---|
| New message | Append once by operation ID |
| Edited message | Preserve immutable revisions and parent |
| Task description | Three-way merge independent edits, surface overlaps |
| Tags | Merge explicit add/remove operations, define concurrent removal precedence |
| Preferences | Last accepted write per eligible field by authority revision |
| Ordered items | Stable positions and ID tie-break, review conflicting moves |
| Task status | Validate state transition and expected revision |
| Agent assignment | Authority lease and fencing token |
| Budget | Transactional reservation against available balance |
| Permissions | Authority only, local owner may narrow |
| Approvals | Bind to exact effect and revalidate at execution |
| Files | Preserve both conflicting versions pending selection |
| Collaborative documents | Introduce a CRDT only for demonstrated concurrent editing needs |

No silent overwrite of critical state. Show base, permitted alternatives and consequences. Resolve with a new authorized operation against the latest revision. Retain audit and allow retry without duplicates.

## Withdrawal and departure

On Ahmed’s departure revoke grants, sessions, device access and leases, fence writers and reassign eligible tasks. Retain approved project knowledge, decisions, documentation, attribution and shared files under policy. Never transfer private conversations, credentials or private experience. Invalidate local team data and record delivery and acknowledgement separately.

A disconnected device cannot confirm erasure. Support no offline copy, managed-device-only placement, device-bound encryption, short-lived authorization and offline expiry. Enforce expiry locally where supported, deny sensitive caching otherwise and retry invalidation at reconnect. Track outstanding copies in the deletion receipt. Apply newer revocations and erasures to restored snapshots and rebuilt indexes before exposure.

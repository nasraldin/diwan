# Protecting data during change

[Recovery target](../diwan/recovery-continuity.md) · Fence obsolete writers and reconcile uncertain effects before replay.

[ADR-0044](../adr/0044-distribution.md) · Target · [Storage authority](storage.md) · [Update decision](distribution-updates.md)

## Recovery before every update

| Impact | Required evidence before activation |
|---|---|
| UI | Previous signed assets and compatible settings snapshot |
| Stateless pack | Previous verified pack and dependency lock |
| Stateful plugin | Scoped state snapshot and tested reader |
| Core | Schema range, configuration, journal and checkpoint compatibility |
| Database | Consistent backup, log position and successful isolated restore drill |
| Major storage change | Verified full base plus all incremental links, keys and replay coverage |
| Security fix | Prior build still trusted under current revocation policy or a forward rescue path |

Keep slots A and B separate from protected configuration, projects, backup and transaction journal. For a failed 1.5.0 activation, switch back to verified 1.4.0 only after reconciliation and compatibility checks. If the old reader is incompatible, require an approved isolated restore with verified replay through the last committed write. Without complete coverage preserve the live store and repair forward. A revoked old build cannot return. If recovery fails, hold writers, retain evidence and open independent Recovery.

## Internal cutover and published storage contracts

For pre-release internals, quiesce the old writer, verify a restorable copy, replace once and reject unsupported versions. Delete retired readers, aliases and toggles with the final consumer. Apply the following staged windows only where identified, supported external readers require a transition. Record the contract, owner and sunset date before authorizing any overlap.

![Four release migration](visuals/dist-schema.svg)

| Window | Change | Exit condition |
|---|---|---|
| R | Expand with additive fields and staged indexes | Old readers pass and locks stay bounded |
| R+1 | Migrate in resumable batches | Row counts, constraints, checksums and query results agree |
| R+2 | Switch readers and structural ownership | Old writers fenced, rollback window measured and replay tested |
| R+3 | Contract after the support window | Explicit destructive approval, tested recovery and no dependent readers |

Use one fenced migrator with a renewable lock. Record migration ID, generation, source cursor, batch digest and completion in the durable journal. Commit each batch and its cursor together. Stop on lost lock, CPU or I/O pressure, replication lag or disk shortage. Resume only after revalidation. Separate index construction from blocking structural changes. Mark irreversible steps before consent. Rebuild derived search and graph projections from the authority with fresh cursors and permission filters.

## Move a device, server or topology

Cover cross-platform moves, replacement devices, server relocation, Personal to Team and Team to Distributed. Normalize paths and case collisions, remap platform capabilities and verify target storage support before export.

```mermaid
flowchart TD
  A[Select authorized scope] --> B[Snapshot at cursor]
  B --> C[Stage encrypted transfer]
  C --> D{Integrity and permissions pass?}
  D -->|No| E[Keep source authoritative]
  D -->|Yes| F[Fence source writers]
  F --> G[Replay final changes]
  G --> H{Receipts and counts match?}
  H -->|No| I[Hold cutover and reconcile]
  H -->|Yes| J[Activate one target generation]
  J --> K[Reenroll and verify]
```

Inventory projects, workspaces, conversations, tasks and history, agent IDs and profiles, approved memory, graph sources, missions, workflows, skills, plugins, custom styles, settings, permission definitions, budgets, artifacts, audit, checkpoints, schedules and provider configuration. Keep personal memory private. Revalidate licenses, plugin trust and audience. Never inherit live grants, sessions or leases. Export permitted secrets separately with owner consent and encryption. Reenroll hardware-bound keys and require fresh login.

Verify object hashes, query parity, audit continuity, budgets, job receipts and access denial as well as successful reads. Retain the protected source read-only under retention policy. Once target writes begin, failback requires reconciliation through the same boundary.

## Uninstall by ownership

![Removal preview](visuals/dist-remove.svg)

Remove Desktop leaves an independently owned Core available. Remove Runner drains, fences and revokes enrollment. Remove Component checks dependents and shared references. **Uninstall Keep Data** is the default. Stop owned services, remove registrations, invalidate active credentials and report pending remote revocations. Preserve data and its recovery path. Inspect for leftover processes, services and credentials after restart.

Full Purge requires separate explicit confirmation of exact owned roots and recovery consequences. Refuse ambiguous ownership, symlink escapes and shared dependencies. Never delete repositories, unrelated user files or externally managed data. Distinguish local removal from server deletion. Report retained, removed and failed paths with safe retry.

# Data lifecycle, objects and recovery

[Recovery target](../diwan/recovery-profiles.md) · Keep protection objectives independent of installation and performance settings.

[Distribution target](../diwan/distribution-migration.md) · Require complete write coverage before cutover or recovery.

[Reliability target](../diwan/telemetry.md) · Keep bounded diagnostics private, reuse existing evidence and preserve independent mandatory audit.

[ADR-0039](../adr/0039-storage.md) · FR-190–194 · [Synchronization](synchronization.md) · [Maintenance](storage-operations.md)

## Temperature and ownership

![Four storage temperatures](visuals/tiers.svg)

These policy defaults govern data placement independently of [runtime residency](resource-lifecycle.md). Evaluate per project and object. Activity promotes required ranges only.

| Tier | Initial eligibility | Behavior |
|---|---|---|
| Hot | Open conversation or active work | RAM window plus durable state |
| Warm | Recently used, normally within 30 days | Indexed SSD pages and bounded recent assets |
| Cold | Normally after 90 inactive days | Compressed local history and permitted searchable summaries |
| Archive | Normally after one inactive year and owner policy | Local, NAS or S3-compatible long-term objects and searchable manifest |

Between days 30 and 90 use measured activity and resource pressure. Owners may override or pin. Protect executing work, approvals, holds, restore points and required evidence. Never relocate automatically if a dependency would break. An inactive project needs no dedicated process, watcher, connection, UI tree or resident embeddings. Show coverage and recall progress when remote bytes are unavailable. Verify destination, switch references atomically and release redundant copies only under policy. Archive preserves originals.

## Content-addressed objects

![Three permitted references to one object](visuals/objects.svg)

Keep large screenshots, recordings, PDF, ZIP, builds, test reports, generated apps, model outputs and dumps outside operational rows. Store immutable content by verified digest inside a compatible trust, retention and encryption scope. Three identical 100 MB reports can share one 100 MB object plus metadata only in that scope. Never expose global existence, cross-tenant hit rates or foreign IDs. Authorize every reference separately.

Use resumable upload/download with bounded chunks, size and digest checks, quotas, lazy thumbnails, versioned references and content-aware Zstandard compression. Skip already compressed content when it gains nothing. Local filesystem, NAS and S3-compatible adapters declare durability and atomic publication capabilities.

```mermaid
flowchart TD
 A[Staged upload] --> B{Size and digest valid?}
 B -->|No| C[Reject and expire staging]
 B -->|Yes| D[Persist immutable object]
 D --> E{Reference committed?}
 E -->|Yes| F[Authorize reads]
 E -->|Unknown| G[Reconcile operation ID]
 G -->|Committed| F
 G -->|Unreferenced| H[Grace period and second check]
 H --> I{Live reference or hold?}
 I -->|Yes| J[Retain]
 I -->|No| K[Collect under policy]
```

Protect pending uploads from GC. Before physical removal fence competing publications, check branches, projects, backups, checkpoints, exports and holds again. Record reclaimed physical bytes separately from logical reference bytes.

## Retention and deletion

| Operation | Effect |
|---|---|
| Hide | Change visibility preference only |
| Close | End active view or work without erasure |
| Archive | Move verified history to long-term placement |
| Soft Delete | Recoverable tombstone within configured grace period |
| Permanent Delete | Irreversible authorized removal subject to holds |
| Purge | Remove governed copies and derivatives, verify scope |
| Legal Hold | Block conflicting disposal under binding policy |

```mermaid
flowchart TD
 A[Deletion request] --> B{Authorized and free of holds?}
 B -->|No| C[Explain restriction]
 B -->|Yes| D[Record tombstone and revoke reads]
 D --> E[Originals and object references]
 D --> F[Text indexes and embeddings]
 D --> G[Graph and derived memory]
 D --> H[Devices and caches]
 E --> I[Verify coverage]
 F --> I
 G --> I
 H --> I
 I --> J[Track offline copies and backup expiry]
 J --> K[Receipt with outstanding items]
```

Keep minimal append-only audit metadata separate from erasable payloads. Locate derivatives through provenance including summaries, previews, branches, prompt caches and managed exports. Remove or recompute affected claims. Mark inaccessible external copies and offline devices as outstanding. Recheck holds before disposal. Keep deletion and revocation evidence beyond relevant restore horizons. Do not report completion while governed copies remain unverified.

## Portable packages

Use a versioned `project-name.diwan` package. Include a scoped manifest, schema and integrity manifests, project settings, conversations, tasks, workflows, eligible agent identities and experience, shared knowledge, approved memories, decisions, artifacts, checkpoints, custom interfaces and permission mappings. A manifest records generation, dependencies, sizes, digests and omissions. Exclude private memory from team promotion. Secrets require a separately authorized encrypted export with separate key custody. Rebind nonportable accounts.

Inspect versions, expansion limits, paths, links, capacity and identities in quarantine. Reject unsafe paths, unknown required types, tampering or partial imports. Do not activate imported agents, layouts or tools before policy review. Remap principals explicitly and deny unmapped grants. Export modes include project, workspace, configuration and agent. Backup modes include full, incremental, point-in-time recovery for servers and whole-system disaster recovery. A portable export cannot replace recovery logs.

## Promotion and recovery

```mermaid
flowchart TD
 A[Owner approves preflight] --> B[Freeze source writes]
 B --> C[Consistent SQLite snapshot and object manifest]
 C --> D[Import into isolated PostgreSQL staging]
 D --> E{Counts digests grants and replay match?}
 E -->|No| F[Abort staging and resume source]
 E -->|Yes| G[Fence old writers and switch authority]
 G --> H[Verify critical views and resume]
 H --> I[Rebuild optional indexes with visible lag]
 H --> J{Rollback needed after writes?}
 J -->|Yes| K[Freeze and reconcile new changes before switch back]
```

Dry-run migrations with estimated downtime, peak storage, schema checks and a tested recovery path. Verify revisions, operation ledger, ownership, access, cursors and object availability. Advance authority generation and invalidate stale sessions and leases. Never run two writers. Reconcile post-cutover changes before reversing. Record each step so interruption resumes from a verified boundary.

Capture database-consistent snapshots with journal watermarks, schema, policy, audit, referenced object versions and separately recoverable keys. Use SQLite online backup facilities rather than copying a live main file alone. For PostgreSQL retain tested base backups and continuous WAL coverage for the requested restore interval. Verify incremental chains and restore to isolation regularly. Apply later deletion and revocation records before serving reads. Fence all prior writers, reconcile uncertain effects and verify active content before opening traffic. Never replay production side effects during restore.

Apply the [six recovery profiles](recovery-profiles.md) to these defaults. Custom requires an explicit validated choice. Minimal and Mission Critical are opt-in. See the [restore procedure](recovery-continuity.md) for selective recovery and [drills](recovery-trust.md) for evidence.

| Deployment | Profile | Proposed RPO | Proposed core service RTO |
|---|---|---:|---:|
| Personal Lite, Personal Balanced and Local AI | Standard | 24 h | 15 min |
| Personal Pro | Enhanced | 1 h | 15 min |
| Team Server | Business | 5 min | 30 min |
| Distributed | High Availability | Under 1 min | 5 min |

RPO bounds potential lost time in the declared disaster scenario. RTO measures time to verified essential service. Qualify against hardware, failure domain, object coverage, backup frequency and bandwidth. Report full hydration separately, especially for 10 TB or more. An unavailable backup destination must surface degraded protection.

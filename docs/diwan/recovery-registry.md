# Backup and recovery registry

[ADR-0045](../adr/0045-recovery.md) · [Shared catalogue](registries.md) · [Recovery Center](recovery-operations.md)

Use scoped IDs, revision, owner, validity, visibility and evidence references. Project governance from current policy, execution from the durable journal, storage from DS manifests, verification from independent drill records and task state from the dispatcher. Never duplicate grants, secrets, incident records or charges. These 48 views do not require separate tables or services.

## Backup governance

| ID | View | Acceptance check |
|---|---|---|
| DR-01 | Backup Policy | Bind owner, tenant, scope and version before scheduling. |
| DR-02 | Backup Profile | Reject objectives unsupported by the installation. |
| DR-03 | Backup Scope | Exclude private memory from team protection. |
| DR-04 | Backup Schedule | Resolve missed windows and duplicate clock times once. |
| DR-05 | Backup Priority | Reserve journal capacity before optional copies. |
| DR-06 | Backup Authority | Require live delegation before creating a set. |

## Backup execution

| ID | View | Acceptance check |
|---|---|---|
| DR-07 | Backup Job | Keep one durable request through retries. |
| DR-08 | Backup Run | Separate attempts and record actual transferred bytes. |
| DR-09 | Backup Snapshot | Match database and workflow cursors to pinned objects. |
| DR-10 | Backup Manifest | Reject unsigned changes and incomplete dependencies. |
| DR-11 | Backup Chain | Locate every required parent before compaction. |
| DR-12 | Backup Checkpoint | Resume only verified ranges for the same generation. |

## Storage

| ID | View | Acceptance check |
|---|---|---|
| DR-13 | Backup Destination | Show failure domain, last complete point and quota. |
| DR-14 | Storage Adapter | Probe claimed versioning and immutability capabilities. |
| DR-15 | Storage Tier | Estimate retrieval delay and cost before selection. |
| DR-16 | Replication Policy | Prove the required independent copies exist. |
| DR-17 | Backup Capacity | Include transient overlap and restore scratch space. |
| DR-18 | Storage Lifecycle | Block eviction of any live dependency. |

## Data protection

| ID | View | Acceptance check |
|---|---|---|
| DR-19 | Encryption Policy | Require approved client-side protection before upload. |
| DR-20 | Recovery Key | Resolve authorized key version without exposing material. |
| DR-21 | Key Custody | Verify independent recovery after primary device loss. |
| DR-22 | Immutability Policy | Deny premature deletion even by administrators. |
| DR-23 | Retention Policy | Preview eligible expiry and protected descendants. |
| DR-24 | Legal Hold | Preserve held content without restoring withdrawn access. |

## Verification

| ID | View | Acceptance check |
|---|---|---|
| DR-25 | Integrity Check | Validate manifest, chunks and complete object closure. |
| DR-26 | Verification Result | Distinguish incomplete, failed, stale and passed evidence. |
| DR-27 | Restore Drill | Prove isolation, denied egress and teardown. |
| DR-28 | Recovery Evidence | Attach reproducible scope and measured service times. |
| DR-29 | Corruption Incident | Quarantine affected descendants and notify owners. |
| DR-30 | Backup Health | Surface a stale off-site copy during local success. |

## Restore

| ID | View | Acceptance check |
|---|---|---|
| DR-31 | Restore Request | Bind requester, target and timezone to one scope. |
| DR-32 | Restore Plan | Revalidate cost, exclusions and approval on drift. |
| DR-33 | Restore Session | Resume without duplicating activation after a crash. |
| DR-34 | Restore Target | Validate version, ownership, capacity and isolation. |
| DR-35 | Restore Diff | Detect content changes even at equal counts. |
| DR-36 | Restore Approval | Reject stale approvals on a changed manifest. |

## Disaster recovery

| ID | View | Acceptance check |
|---|---|---|
| DR-37 | Disaster Scenario | State the exact loss boundary under test. |
| DR-38 | Recovery Site | Verify independent credentials and current replicated state. |
| DR-39 | Failover Policy | Hold promotion without a proven fence. |
| DR-40 | Failover Session | Record generation and the single surviving writer. |
| DR-41 | Failback Plan | Reconcile newer writes before reversing traffic. |
| DR-42 | Recovery Objective | Measure actual loss window and time to essential service. |

## Business continuity

| ID | View | Acceptance check |
|---|---|---|
| DR-43 | Continuity Policy | Allow unrelated verified tasks to continue. |
| DR-44 | Agent Recovery State | Restore identity without restoring session authority. |
| DR-45 | Task Reconciliation | Resolve uncertain receipts before another attempt. |
| DR-46 | Recovery Dependency | Prevent admission on an unverified input. |
| DR-47 | Recovery Readiness | Expose missing evidence and critical blockers. |
| DR-48 | Recovery Benchmark | Bind raw observations to platform, workload and profile. |

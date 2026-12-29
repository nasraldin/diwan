# Project management registry

[ADR-0049](../adr/0049-projects.md) · [Shared catalogue](registries.md) · [Features](project-operations.md)

Project 48 logical views from existing authorities. Every entry references its owner, tenant and project scope, stable ID, revision, dependencies, validity, visibility and acceptance evidence. Reuse supervisor scheduling, session identities, resource limits, security grants and receipts. Reauthorize before query or disclosure and invalidate stale projections. Do not allocate a service, table or watcher per view.

## Project management

Source · Project and release records.

| ID | Registry | Acceptance check |
|---|---|---|
| PM-01 | Project | Create a personal task without a repository. |
| PM-02 | Portfolio | Filter plans and costs by membership. |
| PM-03 | Project Template | Verify version and scope before instantiation. |
| PM-04 | Project Profile | Apply Balanced without expanding grants. |
| PM-05 | Milestone | Measure only verified deliverables. |
| PM-06 | Release | Resolve pinned artifacts and recovery evidence. |

## Work management

Source · Task service and evidence ledger.

| ID | Registry | Acceptance check |
|---|---|---|
| PM-07 | Work Item Type | Validate custom required fields. |
| PM-08 | Task | Keep stable identity through reassignment. |
| PM-09 | Acceptance Criteria | Invalidate affected evidence after amendment. |
| PM-10 | Task Assignment | Reject competing dispatcher claims. |
| PM-11 | Task Priority | Explain effective priority and aging. |
| PM-12 | Task Evidence | Trace a criterion to its verified revision. |

## Workflow and planning

Source · Versioned workflow and board projections.

| ID | Registry | Acceptance check |
|---|---|---|
| PM-13 | Workflow | Simulate a proposed revision before activation. |
| PM-14 | Workflow State | Preserve blocked and resumed state. |
| PM-15 | Transition | Reject stale or unauthorized moves. |
| PM-16 | Board View | Preserve selection across twelve projections. |
| PM-17 | Sprint | Carry unfinished tasks without resetting history. |
| PM-18 | WIP Policy | Enforce reservations under concurrent claims. |

## Dependencies and scheduling

Source · Operational DAG and scheduler.

| ID | Registry | Acceptance check |
|---|---|---|
| PM-19 | Dependency | Reject prerequisite cycles with the path. |
| PM-20 | Critical Path | Recompute affected descendants after delay. |
| PM-21 | Resource Reservation | Release capacity on confirmed stop. |
| PM-22 | Conflict Reservation | Separate advisory scope from exclusive leases. |
| PM-23 | Scheduling Policy | Record reasons for eligible assignments. |
| PM-24 | Impact Analysis | Expose stale or incomplete coverage. |

## Git and repositories

Source · Repository manager and provider receipts.

| ID | Registry | Acceptance check |
|---|---|---|
| PM-25 | Repository | Scope each project binding independently. |
| PM-26 | Git Provider | Discover conditional merge support. |
| PM-27 | Remote | Verify allowed target and credential scope. |
| PM-28 | Branch Strategy | Reject parent and child ref collisions. |
| PM-29 | Git Operation | Reconcile a lost push response. |
| PM-30 | Change Set | Preserve partial cross-repository outcomes. |

## Worktrees and environments

Source · Runner leases and managed storage.

| ID | Registry | Acceptance check |
|---|---|---|
| PM-31 | Worktree | Separate simultaneous writing attempts. |
| PM-32 | Workspace Lease | Fence the replaced writer. |
| PM-33 | Environment Template | Pin image and dependency versions. |
| PM-34 | Dependency Cache | Deny reuse across incompatible trust scopes. |
| PM-35 | Workspace Snapshot | Restore verified uncommitted edits in staging. |
| PM-36 | Workspace Cleanup | Quarantine dirty roots and unknown content. |

## Collaboration and integration

Source · Review service and integration authority.

| ID | Registry | Acceptance check |
|---|---|---|
| PM-37 | Pull Request | Bind exact repository and head revision. |
| PM-38 | Code Review | Retain blocking comments across repairs. |
| PM-39 | Reviewer Assignment | Reject self-approval across model changes. |
| PM-40 | Merge Queue | Rebuild affected successors after failure. |
| PM-41 | Integration Candidate | Verify combined tree and intended lineage. |
| PM-42 | Conflict Resolution | Preserve both revisions and repair proof. |

## Governance and quality

Source · Policy, sync and evidence authorities.

| ID | Registry | Acceptance check |
|---|---|---|
| PM-43 | Quality Gate | Require policy justification for exclusions. |
| PM-44 | Change Risk | Recompute risk on newly affected paths. |
| PM-45 | Approval Evidence | Reject expired grants and stale revisions. |
| PM-46 | Rollback | Verify corrective results before closure. |
| PM-47 | External Sync | Deduplicate deliveries without hiding conflicts. |
| PM-48 | Project Benchmark | Capture workload, scope, samples and drift. |

# Resource Management Registry

[Registry catalogue](registries.md) · [ADR-0038](../adr/0038-resources.md) · FR-182

48 logical views in eight groups. Reuse the [registration contract](registries.md#registration-contract), policy service, task leases and typed events. These IDs do not create 48 processes, tables or independent sources of truth.

Each registration includes a versioned ID, owner, scope, units, minimum and peak demand, budget references, required backend probes, charging key, observation cadence, expiry, cancellation and release hooks, fallback and evidence. Use the same allocation ID for all projections. Reject unknown required controls, missing release hooks, duplicate IDs and dependency cycles. For every row test grant denial, stale revision, disposal after failure and the specific check below. Keep device details local unless explicitly shared.

## Resource governance

Accountable role — Project authority and device owner.

| ID | View | Responsibility | Acceptance check |
|---|---|---|---|
| RM-01 | Global Resource Manager | Aggregate expiring offers by scheduling epoch | Fence former leader |
| RM-02 | Local Resource Manager | Serialize host allocations across clients | Refuse stale capacity |
| RM-03 | Budget Manager | Resolve all applicable limits and reserves | Reject negative headroom |
| RM-04 | Resource Estimator | Estimate steady and peak vector with confidence | Cold start uses conservative bounds |
| RM-05 | Admission Controller | Check grant, isolation and entire demand vector | One unavailable dimension blocks |
| RM-06 | Reservation Manager | Commit, renew and release idempotent holds | Replay without double charge |

## Memory management

Accountable role — Host allocator and component owners.

| ID | View | Responsibility | Acceptance check |
|---|---|---|---|
| RM-07 | Memory Budget | Meter resident and committed bytes by owner | Shared pages counted once |
| RM-08 | Memory Pressure Monitor | Sample OS pressure and swap changes | Missing probe remains unknown |
| RM-09 | Cache Manager | Enforce byte, entry and expiry limits | Pinned entries survive reclaim |
| RM-10 | Memory Reclamation | Evict cold disposable state before active data | No confirmed state discarded |
| RM-11 | Leak Detection | Compare matched post-idle windows and slopes | Flag slow growth below absolute ceiling |
| RM-12 | Memory Ownership Tracking | Trace allocations and handles to a lifetime | No retained references after disposal |

## Compute management

Accountable role — Host scheduler and backend.

| ID | View | Responsibility | Acceptance check |
|---|---|---|---|
| RM-13 | CPU Scheduler | Distribute core-time fairly | Input stays responsive during builds |
| RM-14 | GPU Manager | Track devices, queues and supported controls | Unsupported mandatory control refuses |
| RM-15 | VRAM Manager | Charge weights, contexts and textures | Unified memory counted once |
| RM-16 | Concurrency Controller | Bound active slots and starts in flight | No oversubscription on concurrent admission |
| RM-17 | Priority Manager | Protect control traffic and age queued work | Heavy jobs avoid starvation |
| RM-18 | Thermal Manager | React to heat and power signals | Cooldown prevents oscillation |

## Agent lifecycle

Accountable role — Runner and runtime.

| ID | View | Responsibility | Acceptance check |
|---|---|---|---|
| RM-19 | Runtime Pool | Bound warm instances per isolation scope | No cross-user reuse of dirty state |
| RM-20 | Agent Hibernation | Persist wake predicate and release eligibility | Duplicate wake produces one attempt |
| RM-21 | Checkpoint Manager | Commit verified state and cursor durably | Disk full cannot advance acknowledgement |
| RM-22 | Warm Start Manager | Reuse verified assets by revision | Revalidate permissions on resume |
| RM-23 | Process Supervisor | Track children and cancellation deadlines | Stop child tree on failed startup |
| RM-24 | Orphan Reaper | Verify ownership and process start identity | Reused process IDs are never killed |

## Storage and I/O

Accountable role — Storage controller and database adapters.

| ID | View | Responsibility | Acceptance check |
|---|---|---|---|
| RM-25 | Disk Budget | Reserve writes, recovery and temporary peak | Refuse unsafe download |
| RM-26 | I/O Scheduler | Prioritize checkpoints over background work | Slow disk preserves control progress |
| RM-27 | Log Rotation | Cap segments and compress eligible data | Retain required audit records |
| RM-28 | Artifact Lifecycle | Track pinning, scope and retention | Legal holds survive cleanup |
| RM-29 | Storage Reclamation | Preview disposable bytes and recheck on apply | Refuse changed ownership |
| RM-30 | Database Resource Manager | Budget pools, caches, queries and maintenance | Reconnect storm stays bounded |

## UI performance

Accountable role — Shell and view owners.

| ID | View | Responsibility | Acceptance check |
|---|---|---|---|
| RM-31 | Virtualized Rendering | Bound viewport rows and overscan | Scroll large histories with stable selection |
| RM-32 | Frame Scheduler | Coalesce visible updates per frame | No continuous painting while minimized |
| RM-33 | Incremental Updates | Maintain ordered deltas and cursor | Recover gaps without whole-history sorting |
| RM-34 | GPU Asset Cache | Share immutable scoped assets with byte cap | Release previous style textures |
| RM-35 | Subscription Manager | Reference-count watchers, timers and streams | Reopen windows without retained listeners |
| RM-36 | Layout Performance Guard | Validate complexity and runtime budgets | Restore Majlis without losing custom design |

## Distributed resources

Accountable role — Authority and runner pair.

| ID | View | Responsibility | Acceptance check |
|---|---|---|---|
| RM-37 | Capacity Discovery | Publish authorized, expiring capacity bands | Exclude disconnected devices |
| RM-38 | Load Balancer | Select between eligible devices by projected fit | No transfer to a denied region |
| RM-39 | Backpressure Controller | Limit item count, bytes and oldest age | Replay durable backlog after saturation |
| RM-40 | Fairness Scheduler | Meter per-project shares and recallable loans | Borrower cannot consume protected reserve |
| RM-41 | Workload Migration | Reserve overlap, fence and verify takeover | One writer after lost acknowledgement |
| RM-42 | Network Budget | Bound egress, streaming and retries | Slow link cannot starve revocation |

## Reliability and diagnostics

Accountable role — Operations and release engineering.

| ID | View | Responsibility | Acceptance check |
|---|---|---|---|
| RM-43 | Performance Profiler | Separate UI, service, children and GPU | Redact private workload details |
| RM-44 | Anomaly Detection | Compare matched cohorts with confidence | Ignore isolated startup spikes |
| RM-45 | Automatic Recovery | Bound reclaim, transfer and restart attempts | Quarantine persistent failure |
| RM-46 | Performance Regression | Pin comparable baselines and retest breaches | Reject silent baseline updates |
| RM-47 | Soak Test Engine | Record elapsed time, workload and restarts | Short tests cannot certify endurance |
| RM-48 | Resource Audit | Record effective limit, reason and release evidence | Deny cross-tenant history access |

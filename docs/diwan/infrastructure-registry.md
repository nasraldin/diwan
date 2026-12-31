# Infrastructure registry

[Infrastructure](infrastructure.md) · [Registration contract](registries.md#registration-contract)

Project these views from their authoritative resource, grant, schedule, evidence or ledger records. Each view carries tenant, source, generation, freshness and access policy. Recheck authorization on reads, subscriptions, exports and replay. Never duplicate credential material or establish a second writer.

## Infrastructure inventory

| ID | Registry | Acceptance check |
|---|---|---|
| INF-01 | Infrastructure Resource | Resolve native scope before linking a project |
| INF-02 | Resource Type | Reject unknown kinds for writes |
| INF-03 | Resource Identity | Separate a recreated resource from its namesake |
| INF-04 | Inventory Snapshot | Reject partial pages as proof of absence |
| INF-05 | Resource Ownership | Route conflicting claims for review |
| INF-06 | Infrastructure Profile | Keep O0 after switching profile |

## Providers and connections

| ID | Registry | Acceptance check |
|---|---|---|
| INF-07 | Infrastructure Adapter | Disable unsupported API versions |
| INF-08 | Provider Account | Partition matching names across tenants |
| INF-09 | Provider Capability | Reject a write on a read-only adapter |
| INF-10 | Connection Binding | Expire credentials without leaking values |
| INF-11 | Collection Scope | Detach revoked observers immediately |
| INF-12 | Collection Cursor | Resume only from committed coverage |

## Servers and compute

| ID | Registry | Acceptance check |
|---|---|---|
| INF-13 | Server | Verify enrollment before receiving metrics |
| INF-14 | Virtual Machine | Differentiate a clone from its source |
| INF-15 | Compute Pool | Deduct reserved capacity once |
| INF-16 | System Service | Recheck unit identity before restart |
| INF-17 | Process Group | Exclude unrelated personal processes |
| INF-18 | Hardware Health | Report unavailable sensors as unknown |

## Kubernetes

| ID | Registry | Acceptance check |
|---|---|---|
| INF-19 | Kubernetes Cluster | Distinguish identical context names |
| INF-20 | Kubernetes Node | Preserve zone and pressure history by UID |
| INF-21 | Kubernetes Workload | Link rollout revision to release evidence |
| INF-22 | Kubernetes Namespace | Prevent cross-namespace subscriptions |
| INF-23 | Kubernetes Resource | Relist after cursor expiry |
| INF-24 | Controller Ownership | Reject conflicting field writers |

## Network and storage

| ID | Registry | Acceptance check |
|---|---|---|
| INF-25 | Network Resource | Preserve account and region boundaries |
| INF-26 | Service Endpoint | Verify current route binding |
| INF-27 | DNS Record | Track authoritative version and propagation separately |
| INF-28 | Certificate | Verify served expiry without key material |
| INF-29 | Storage Resource | Exclude protected volumes from cleanup |
| INF-30 | Database Instance | Require independent recovery evidence |

## Topology and intelligence

| ID | Registry | Acceptance check |
|---|---|---|
| INF-31 | Infrastructure Relationship | Preserve direction and validity interval |
| INF-32 | Dependency Evidence | Separate inference from verification |
| INF-33 | Topology Snapshot | Mark projection lag after a gap |
| INF-34 | Impact Assessment | Block automation on hidden dependencies |
| INF-35 | Capacity Forecast | Recompute after demand changes |
| INF-36 | Infrastructure Anomaly | Suppress seasonal false alarms |

## Operations and recovery

| ID | Registry | Acceptance check |
|---|---|---|
| INF-37 | Operations Policy | Reject superseded approvals |
| INF-38 | Runbook | Bind digest to ordered steps |
| INF-39 | Runbook Execution | Reconcile a lost receipt without replay |
| INF-40 | Maintenance Plan | Prevent overlapping drains |
| INF-41 | Remediation Plan | Reserve cost before dispatch |
| INF-42 | Operation Verification | Require independent service evidence |

## Reliability and FinOps

| ID | Registry | Acceptance check |
|---|---|---|
| INF-43 | Service Level Indicator | Count eligible events once |
| INF-44 | Service Level Objective | Retain window and threshold versions |
| INF-45 | Error Budget | Preserve overspend across restarts |
| INF-46 | Cost Allocation | Balance allocations against invoice |
| INF-47 | Optimization Recommendation | Validate savings after implementation |
| INF-48 | Infrastructure Benchmark | Reproduce a fixture from its manifest |

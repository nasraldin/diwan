# Delivery Engine qualification

[Delivery Engine](devops.md) · FR-462–463 · DIW-1031 · Proposed targets, no measured outcomes

## Seventeen objectives

Measure local p95 milliseconds unless marked. Pin host, revision, fixture seed, selected scope, plan size, visible window, policy, provider versions and power mode. Include queuing within each boundary. Measure end-to-end provider, build, deployment, detection, recovery and verification time separately. A decision in 50 ms does not imply service recovery in 50 ms.

| Operation | Target | Stretch |
|---|---:|---:|
| Deployment Center first usable frame | 50 | 20 |
| Virtual list over 100,000 deployments | 100 | 50 |
| Indexed search | 30 | 10 |
| Local pipeline state | 20 | 5 |
| Bounded DAG construction | 50 | 15 |
| Pipeline validation | 50 | 15 |
| Local permission decision | 10 | 3 |
| Deployment gates with ready evidence | 20 | 5 |
| Indexed runner selection | 30 | 10 |
| Bounded local plan generation | 100 | 30 |
| Verified artifact metadata lookup | 10 | 3 |
| Ready health window evaluation | 20 | 5 |
| Recovery decision after evidence arrival | 50 | 10 |
| Visible state update | 50 | 15 |
| Frame time | 8 | 4 |
| Incremental idle RAM in MiB | 10 | 5 |
| Incremental idle CPU as percent of one core | 0.1 | 0.03 |

Use a 50-row viewport, a fixed 100-job DAG, a three-component plan and indexed authorized runner inventory as reference fixtures. Publish larger and uncached results separately. Alternate matched runs and report sample size, p50/p95/p99, maxima, failures, timeouts and uncertainty. Compare module idle delta with a matched control and report whole-system CPU, memory, handles, disk, network and costs including external runners. Inspect post-drain trends on days 1, 7, 30 and 90.

## Seventeen campaigns

| Fixture | Scale | Evidence |
|---|---:|---|
| Projects | 10,000 | Scope and dashboard latency |
| Delivery environments | 100,000 | Filter and binding resolution |
| Infrastructure targets | 100,000 | Inventory freshness and drift |
| Pipeline definitions | 100,000 | Indexed lookup and validation |
| Historical runs | 10 million | Startup reads and paging |
| Historical deployments | 10 million | Release timeline latency |
| Artifacts | 10 million | Digest access and retention |
| Release records | 1 million | Channel navigation and lineage |
| Deployment events | 100 million | Replay and deduplication |
| Health samples | 100 million | Window accuracy and retention |
| Concurrent distributed pipelines | 10,000 | Fair admission and backpressure |
| Concurrent deployments | 1,000 | Exclusive ownership and throughput |
| Concurrent rollouts | 1,000 | Cohort routing and observation lag |
| Pending approvals | 100,000 | Expiry and stale decision rejection |
| Simulated runner failures | 10,000 | Takeover and retry limits |
| Recovery operations | 10,000 | Verified restoration and duplicate prevention |
| Continuous operation | 90 days | Leaks, drift and backlog after drain |

Use isolated fixtures, synthetic accounts and no production effects. Distinguish actual and emulated hardware, number of nodes, quotas and elapsed duration. Exercise ordinary clients against large remote history. Accelerated time cannot certify endurance.

## Eighteen fault scenarios

| Inject | Required observation |
|---|---|
| Network disconnect mid-deploy | Reconcile target before resume |
| Diwan restart | Replay intent and receipts under a fresh epoch |
| Agent or runner stops | Fence old writer before authorized reassignment |
| Provider reply lost after apply | Check actual version and operation ID |
| Credential expires | Block writes until reauthorized |
| Approval revoked | Stop remaining effects and inspect in-flight work |
| Artifact verification fails | Reject promotion |
| Migration fails | Preserve writes and assess actual schema |
| Previous version incompatible | Block downgrade and plan forward recovery |
| Monitoring unavailable | Mark Unknown and withhold expansion |
| Partial regional failure | Isolate affected region and report partial status |
| Rollback fails | Open incident and prevent oscillation |
| Manual change during rollout | Preserve drift and invalidate stale plan |
| GitOps and direct writer contend | Honor authoritative owner |
| Concurrent releases to one service | Admit only one conflicting writer |
| Lost connection after traffic shift | Verify effective route before further action |
| Previous capacity exhausted | Refuse unsafe traffic return |
| Budget exceeded | Halt new discretionary spend and escalate recovery needs |

Require zero unauthorized production effects, duplicate unintended external effects or false successes in the qualification corpus. Report missed incidents, false alarms, time to detect, time to contain, time to verified recovery, data loss and unresolved receipts. A violation blocks qualification regardless of speed.

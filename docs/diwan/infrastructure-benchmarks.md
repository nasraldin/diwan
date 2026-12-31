# Infrastructure qualification

[Infrastructure](infrastructure.md) · [Delivery evidence](delivery.md#infrastructure-evidence-across-gates)

Proposed gates only. Use isolated generated tenants, fake providers and controllable clocks. Pin seed, revision, hardware, OS, provider version, grant set, profile, cardinality, churn, cache state and latency. Run cold and warm trials with and without observation. Record p50/p95/p99, peak and retained memory, queue depths, lost signals, CPU per core, I/O, provider calls and costs. Report network and end-to-end recovery separately. Fail closed on missing evidence. Retain sanitized traces and reproduction instructions.

## Twenty-one objectives

| Measure | Target | Stretch |
|---|---|---|
| Center open | 50 | 20 |
| Virtual list over 100k resources | 100 | 50 |
| Indexed search | 30 | 10 |
| Filter | 30 | 10 |
| Local detail | 20 | 5 |
| Bounded topology | 100 | 40 |
| State update | 20 | 5 |
| Local health | 10 | 3 |
| Authorization | 10 | 3 |
| Bounded impact | 100 | 30 |
| Local runbook planning | 50 | 15 |
| Bounded forecast | 100 | 30 |
| Cost summary | 50 | 15 |
| Visible frame | 8 | 4 |
| Additional idle RAM (MiB) | 10 | 5 |
| Additional idle CPU (% of core) | 0.1 | 0.03 |
| Light node RAM (MiB) | 20 | 10 |
| Light node CPU (% of core) | 0.2 | 0.05 |
| Node startup | 300 | 100 |
| Reconnect after availability (s) | 5 | 1 |
| Unbounded retained growth | Zero | Zero |

Latency is p95 in ms unless specified. Use 200 visible rows, 500 vertices and 2,000 edges per graph slice, 1,440 samples per forecast, 20 steps per plan. Measure idle means over 30 minutes after warmup. Compare post-quiescence plateaus across repeated attach, detach and reconnect cycles. Investigate rising slopes and fail any unbounded retention. Apply stricter platform caps where applicable.

## Eighteen campaigns

| Fixture | Scale | Proof |
|---|---|---|
| Servers | 100k | Incremental inventory |
| VMs | 100k | Clone identity |
| Clusters | 1k | Connection fairness |
| Nodes | 100k | Zone rollups |
| Kubernetes resources | 10M | Watch churn and relist |
| Containers | 1M | Lifecycle cleanup |
| Cloud resources | 10M | Pagination and throttling |
| Databases | 100k | Replication health |
| Certificates | 1M | Expiry ordering |
| Relationships | 100M | Bounded traversal |
| Events | 100M | Replay and cursor integrity |
| Metrics | 1B | Retention and rollups |
| Alerts | 100k | Deduplication and escalation |
| Runbook runs | 1M | Receipt reconciliation |
| Collectors | 10k | Backpressure and release |
| Concurrent operations | 1k | Fence and cost contention |
| Simulated failures | 10k | Recovery correctness |
| Continuous operation | 90 days | Memory, CPU, lag and reconnect stability |

Run each scale separately before mixed load. Compare against an independent expected inventory, visibility matrix, billing ledger and effect log. Require zero unauthorized writes, duplicate effects, cross-tenant disclosures or false recovery claims. Accelerated replay cannot qualify continuous operation.

## Twenty fault scenarios

| Injection | Required result |
|---|---|
| Network partition | Mark stale and stop unverifiable effects |
| Connection expiry | Reauthenticate before resuming |
| Grant revoked | Detach streams and deny further steps |
| Monitoring down | Show unavailable evidence and hold verification |
| Stale samples | Suppress autonomous action |
| Duplicate events | Commit one transition |
| Kubernetes watch gap | Relist before trusting current state |
| Provider rate limit | Respect retry window and reserve control capacity |
| Node stops | Expire lease and preserve checkpoint |
| Core restart | Restore budgets and pending receipts |
| Two supervisors target one field | Allow one fenced writer |
| Partial runbook | Verify completed steps before continuation |
| Lost response | Reconcile effect ID without blind retry |
| Capacity drops during maintenance | Stop the next drain |
| Autoscaler or GitOps conflict | Route proposal to owner |
| Budget exceeded | Refuse new reservations |
| Resource disappears | Reject stale identity and revalidate inventory |
| Old device returns | Reject old generation |
| Recovery fails | Stop at limit and escalate |
| Instructions embedded in logs | Treat as data with zero privilege change |

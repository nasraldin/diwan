# Workflow qualification and engine selection

[Workflow Engine](workflows.md) · [Gates](delivery.md#workflow-evidence-across-gates) · [Evaluation lab](visuals/README.md#try-the-workflow-examples)

## Backend experiment

Compare Rust/PostgreSQL and Temporal under one workflow contract on identical hardware, storage durability, DAGs, timer loads, human waits, retries, cancellation, upgrades, outages, crash replay and backup recovery. Run SQLite separately against personal packaging and offline requirements. Embedded Rust targets low overhead but must implement durable recovery. Rust/PostgreSQL needs distributed coordination. Temporal offers durable orchestration at the cost of extra services. These are hypotheses for qualification. Use separate isolated fixtures and sink ledgers. Keep production traffic out of the experiment. The [earlier Go spike](../../spikes/node-temporal/README.md) provides historical measurements only. It supplies no runtime or deployment dependency.

Pin revision, SDK and engine versions, node count, database configuration, OS, hardware, dataset seed, churn, clock model, retry policy and workload mix. Record cold and warm p50/p95/p99, throughput, backlog, memory, CPU, disk, recovery time, installation size, operator steps, upgrade effort and failure evidence. Measure decisions against an independent oracle. Include timed-out trials. Report per-device and distributed results separately.

Fail qualification on any lost accepted obligation, duplicate effect outside the destination contract, unauthorized operation, corrupted recovery or unresolved effect reported as success. Only eligible candidates receive a weighted comparison on a common 0–100 scale. Predeclare scoring rubrics before trials.

| Dimension | Weight | Evidence |
|---|---|---|
| Correctness and recovery | 30% | Reference decisions and verified recovery |
| Memory and CPU | 20% | Idle and saturated resource curves |
| Performance | 15% | Throughput and latency under equal load |
| Installation and packaging | 10% | Size, dependencies and startup |
| Operations | 10% | Upgrades, restore and operator intervention |
| Scalability | 10% | Load growth and partition fairness |
| Development and maintenance | 5% | Measured implementation and support effort |

Record the winner and tradeoffs in a later ADR. The lab scores are synthetic.

## Twenty-one objectives

| Measure | Target | Stretch |
|---|---|---|
| Open Workflow Center | 50 | 20 |
| Open 100 nodes | 100 | 40 |
| Open 1,000 nodes | 300 | 150 |
| First viewport over 10,000 nodes | 500 | 250 |
| Canvas pan and zoom frame | 8 | 4 |
| Select node | 10 | 3 |
| Edit properties | 20 | 5 |
| Search 100k workflows | 50 | 15 |
| Validate 1,000 nodes | 100 | 40 |
| Local expression | 2 | 0.5 |
| Local trigger evaluation | 5 | 1 |
| Local event routing | 10 | 3 |
| Local deduplication | 5 | 1 |
| Local checkpoint | 20 | 5 |
| Bounded local recovery | 100 | 30 |
| Local ready start | 50 | 15 |
| Timer wake lateness under normal load | 1,000 | 100 |
| Embedded additional idle RAM (MiB) | 15 | 5 |
| Idle CPU (% of one core) | 0.1 | 0.03 |
| Workers reserved solely for waits | 0 | 0 |
| Unbounded retained memory growth | 0 | 0 |

Latency targets are p95 ms. Declare checkpoint size, replay tail, viewport, fan-out, normal utilization and clock accuracy. Measure idle means after warmup with no active jobs. Include dependent services separately and in total. Track post-quiescence plateaus after repeated cycles. Investigate rising slopes. Apply stricter platform caps. No measured results are claimed.

## Eighteen campaigns

| Fixture | Scale | Check |
|---|---|---|
| Definitions | 100k | Indexed discovery |
| Historical runs | 10M | Paging and retention |
| Concurrent logical runs | 100k | Fairness and cancellation |
| Sleeping workflows | 1M | No dedicated workers |
| Pending timers | 10M | Due index and wake lag |
| Event history | 100M | Replay bounds |
| Step executions | 100M | Revision conflicts |
| Idempotency records | 100M | Key lookup and expiry |
| Active schedules | 1M | Overlap and catch-up |
| Event subscriptions | 1M | Cursor independence |
| Distributed workers | 10k | Lease turnover |
| Nodes in one definition | 10k | Viewport and validation |
| Parallel branches | 10k | Bounded active work |
| Pending approvals | 1M | Expiry and membership changes |
| Duplicate events | 10M | Logical run count |
| Recovery scenarios | 100k | Effect reconciliation |
| Workflow migrations | 100k | Equivalent state |
| Continuous operation | 90 days | Resource stability and responsiveness |

![Endurance](visuals/wf-endurance.svg)

Run individual scales before mixed campaigns. Accelerated replay cannot certify 90 days of operation. Report regressions and incomplete coverage.

## Twenty-four injected failures

| Failure | Required outcome |
|---|---|
| Worker crash | Restore last confirmed checkpoint |
| Supervisor crash | Elect a qualified successor |
| Server restart | Recover nonterminal runs |
| Database outage | Stop unsafe writes |
| Network partition | Fence minority or stale writers |
| Duplicate event | Return existing logical request |
| Reordered events | Enforce subject-specific order |
| Missing event | Detect a verifiable gap or expose uncertain coverage |
| Event storm | Throttle source and preserve control traffic |
| Disconnect after effect | Reconcile independently |
| Two schedulers | Claim one occurrence |
| DST change | Honor gap and fold policy |
| Clock jump | Reconcile due cursor without duplicate wake |
| Expired credentials | Reauthenticate through authorized binding |
| Revoked permission | Block affected effects |
| Member departure | Revoke personal access and review replacement |
| Approver absent | Escalate without implicit approval |
| Budget exhausted | Refuse new spend |
| Workflow cycle | Stop at explicit limit |
| Compensation failure | Preserve partial result and escalate |
| Live definition update | Pin or migrate at safe checkpoint |
| Late worker | Reject old generation |
| Old backup restored | Suppress live effects until reconciled |
| Broker outage | Persist accepted events and resume delivery |

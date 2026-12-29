# Execution environment benchmark

[Execution environments](environments.md) · FR-422–423 · DIW-1029 · Proposed qualification protocol, no measured results

## Twenty-two objectives

Time is p95 milliseconds unless specified. Measure local operations from request to verified result, including queue time within the named boundary. Report end-to-end user latency separately. Zero tolerance invariants apply to every run.

| Objective | Target | Stretch |
|---|---:|---:|
| Local Center first usable frame | 50 | 20 |
| Virtual list of 100,000 definitions, visible window | 100 | 50 |
| Fresh cached capabilities | 10 | 3 |
| Bounded local plan | 100 | 30 |
| Indexed placement | 30 | 10 |
| Local reservation | 20 | 5 |
| Ready process dispatch | 100 | 30 |
| Container ready, cached image and running daemon | 500 | 200 |
| Clean warm assignment | 150 | 50 |
| Qualified microVM ready | 3000 | 1000 |
| Compatible VM restore | 5000 | 2000 |
| Local cache lookup | 10 | 2 |
| Ready terminal attach | 100 | 50 |
| State change to visible update | 50 | 15 |
| Resource frame | 8 | 4 |
| Incremental idle module RAM, MiB | 10 | 5 |
| Incremental idle CPU, % of one core | 0.1 | 0.03 |
| Unauthorized starts | 0 | 0 |
| Orphans after confirmed cleanup | 0 | 0 |
| Lost acknowledged edits | 0 | 0 |
| Cross-trust disclosures | 0 | 0 |
| Silent isolation downgrades | 0 | 0 |

Pin revision, hardware, power mode, provider, OS, ISA, policy, fixture seed and lock. Use a 50-row viewport, a two-service local plan with a verified lock and no downloads, and a fixed indexed runner inventory. Compare matched eligible pairs per platform (Marsa context and standalone Docker on qualified Mac, WHPX and Hyper-V on Windows, KVM paths on Linux). Separate unmatched controls and unsupported pairs. Randomize order, reset fixtures and record sample count, p50/p95/p99, maxima, failures, timeouts and uncertainty across repeated runs. Report cold boot, prepared, cached and warm starts separately. Timestamp guest transport, tool readiness and application probe separately.

Subtract a matched idle baseline for the module only. Also publish whole-system idle and peak RAM, CPU, disk, I/O, network, build times, cache hits, snapshot and recovery times, cleanup debt, energy and battery impact including provider daemons and guest VMs. Track retained memory and handles after repeated drain cycles. Investigate upward trends after warmup. A failed safety invariant blocks qualification regardless of latency.

## Eighteen campaigns

| Fixture | Load | Evidence |
|---|---:|---|
| Definitions | 100,000 | Windowing and filter latency |
| Historical instances | 1,000,000 | Cursor stability and startup reads |
| Providers | 1,000 | Lazy discovery and invalidation |
| Runners | 10,000 | Placement and revocation delay |
| Distributed containers | 10,000 | Aggregate usage and node fairness |
| MicroVMs | 1,000 | Verified boot and guest readiness |
| Full VMs | 500 | Restore latency and host pressure |
| Creations | 100,000 | Duplicate effects and leaked reservations |
| Cleanups | 100,000 | Residual bytes and false confirmations |
| Concurrent provisioning | 1,000 | Queue fairness and overload response |
| Layers | 1,000,000 | Refcount and eviction integrity |
| Cache entries | 10,000,000 | Lookup and trust partitioning |
| Service bindings | 10,000 | Tenant isolation and reset |
| Ports | 10,000 | Collision and revocation |
| Snapshots | 10,000 | Restore compatibility and retention |
| Transfers | 10,000 | Receipt and writer continuity |
| Runner failures | 10,000 | Recovery delay and duplicate effects |
| Continuous operation | 90 days | Resource slope and post-drain baseline |

Scale out under explicit quotas. Report node count and real versus simulated devices. Alternate idle, burst, steady load and recovery. Preserve raw distributions and redacted traces. A simulated clock or interrupted run cannot establish continuous 90-day evidence.

## Twenty faults

| Inject | Required observation |
|---|---|
| Disconnect during create | Query operation ID before retry |
| Restart during provisioning | Resume journal without duplicate reservation |
| Container runtime stops | Freeze dependent actions and reconcile |
| Marsa closes | Check engine independently. Respect local shutdown |
| Disk full | Halt admission and retain last verified export |
| VM out of memory | Bound retries and reevaluate headroom |
| Invalid image | Refuse start before mounting inputs |
| Tainted cache | Quarantine and rebuild from trusted inputs |
| Dependency download loss | Discard incomplete layer or resume with integrity proof |
| Device revoked | Fence writer and revoke bindings |
| Guest agent stuck | Expire readiness and preserve work |
| Snapshot incompatible | Reconstruct or explain blocker |
| Cleanup fails | Record residue and retain capacity accounting |
| Unsaved edits | Block destruction until preserved |
| Takeover during sensitive operation | Wait for safe point and receipt |
| Policy changes | Invalidate plan and reauthorize |
| Provider misreports control | Fail verification and quarantine adapter |
| Unknown orphan | Protect resource pending ownership proof |
| Old runner returns | Reject stale publication and preserve late diff |
| External receipt lost | Hold ambiguous operation without blind replay |

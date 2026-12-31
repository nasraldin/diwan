# Built-in Performance Inspector and reliability qualification

[ADR-0043](../adr/0043-observability.md) · [Performance policy](performance.md) · [CLI](reliability-operations.md#planned-cli)

## Beta event merge experiment

Exploratory Linux x64, Node.js 26.15.1, revision [43a79da](https://github.com/nasraldin/diwan/blob/43a79daa3a7162f0db02175534949970515b62d1/apps/desktop/src/renderer/api.ts). Complement the [earlier DIW-1017 run](performance.md#run-history-evidence). Feed the original `merge` a sorted array of objects with sequence 0 through N−1 and append one object with sequence N. Reuse the fixed input. Time each call via performance.now, validate length and last sequence outside timing, discard ten warmups and sort 100 observations. Report ranks 50 and 95 in milliseconds.

| N | Merge median | Merge p95 | Tail median | Tail p95 |
|---:|---:|---:|---:|---:|
| 1,000 | 0.061281 | 0.521249 | 0.000831 | 0.001232 |
| 10,000 | 0.776741 | 5.326016 | 0.000862 | 0.001372 |
| 100,000 | 9.821796 | 27.538419 | 0.000761 | 0.001322 |

![Event processing observations](visuals/obs-merge.svg)

The merge reconstructs a map and sorts the accumulated history. Its p95 grows about 53×. The other fixture preselects the last 500 entries, drops the first and concatenates the next sequential event. It omits deduplication, gaps, reordering and recovery. Do not claim equivalent functionality or a production speedup. Excludes network, parsing, storage and paint. Hardware metadata and raw samples are incomplete. This is evidence for investigating work growth, not a leak diagnosis. Repeat with full semantics and pinned hardware before setting gates.

## Leak and regression investigation

![Retention patterns](visuals/obs-memory.svg)

Compare matched idle minima and allocation owners across repeated cycles. Separate bounded workload peaks, cache growth to a ceiling, unexplained rising retained memory and intentional history growth. Compare RSS, private and allocated memory, retained bytes, GPU allocations, open descriptors, active threads, async tasks, subscriptions, sockets, caches, child processes and queue bytes. Avoid double counting shared memory. Unavailable metrics remain unknown.

Open and close Posta 100 times. After each close release subscriptions, timers, unneeded tasks and unowned UI/GPU resources. Account retained cache against limits. Stop child processes or explicitly transfer ownership to ongoing service work. Investigate even 2 MiB unexplained retention per cycle. The simulator starts at 80 MiB and adds 2 MiB × 30 cycles/day × 30 days, reaching 1,880 MiB under linear growth assumptions.

Match device, OS, build, project count, active agents, dataset, battery, pressure, model, profile and cache warmth. Compare cold and warm runs. At matched load require retained memory drift ≤5%, p95 latency drift ≤10%, idle CPU below 0.1% of one core, frame p95 below 8 ms, zero orphan processes, leaked subscriptions and unbounded queues. Investigate sustained growth even below limits. For zero baselines report absolute change. Preserve raw results and publish method, errors and uncertainty.

Example regression fixture for matched workloads. Startup 410→425 ms, opening 45→48 ms and retained memory 82→84 MiB stay within the applicable drift limits. Event processing 3.2→14.8 ms and plugin activation 18→32 ms trigger investigation.

## Incremental personal diagnostic budgets

| Overhead | Minimal | Adaptive | Detailed |
|---|---:|---:|---:|
| RAM MiB | ≤5 | ≤15 | ≤50 |
| Idle CPU, one core | ≤0.01% | ≤0.03% | ≤0.2% |
| Startup ms | ≤5 | ≤10 | ≤30 |
| Normal operation latency | ≤0.5% | ≤1% | ≤5% |
| Diagnostic disk MiB | 16 | 64 | 256 |

These provisional ceilings are contained in platform budgets. The stricter limit always wins. Deny or reduce capture when remaining capacity is insufficient. Compare identical instrumentation-off fixtures in isolation with each profile. Never disable mandatory audit in production to measure overhead. Ratio targets apply only above a calibrated noise floor. Measure collector, exporter and child processes separately and together.

## Twelve local p95 targets

| Timed boundary | Below |
|---|---:|
| In-memory counter increment | 1 µs |
| Structured event enqueue | 10 µs |
| Trace span creation | 20 µs |
| Cached health lookup | 1 ms |
| Incident correlation lookup | 10 ms |
| Cached dashboard to usable | 100 ms |
| Local diagnostic summary | 500 ms |
| Recorder snapshot | 100 ms |
| Alert rule evaluation | 5 ms |
| Recovery policy evaluation | 5 ms |
| Local incident search | 100 ms |
| Incremental aggregation batch | 10 ms |

Calibrate on macOS, Windows and Linux. Pin revision, hardware, seed, item count, payload bytes, batch size, concurrency, pressure, warmup and sampling. Record p50/p95/p99, maxima, failed and dropped operations, backlog, CPU, memory and wall time. Measure asynchronous completion separately. Publish measured and estimated costs separately.

## Stress and fault campaigns

| Campaign | Proposed workload |
|---|---|
| Registry | 100,000 components and 100,000 agent identities |
| Live fleet | 1,000 active agents and 10,000 connected runners |
| Ingestion | 100,000 observations/s with measured sustained duration and drop rates |
| History | One million incidents and 100 million diagnostic events |
| Lifecycle | 10,000 plugin activations and 10,000 UI open/close cycles |
| Recovery | 10,000 simulated recoveries and 10,000 injected component failures |
| Endurance | 90 days, matched windows at 1 hour, 24 hours, 7, 30, 60 and 90 days |

Use separate cohorts before combined trials. Short PR smoke tests, nightly stability, weekly endurance, release qualification and independent long-running reference deployments share the same fixtures. Persist results across restarts. Never claim qualification from a short PR run.

| Isolated injections | Required evidence |
|---|---|
| Leaking test plugin, CPU saturation, disk full, descriptor exhaustion, exhausted DB pool | Attribute ownership, bound admission, release eligible resources and preserve original data |
| Deadlock, agent freeze, lost heartbeats, provider timeout, network partition | Distinguish waits, fence stale writers, reconcile uncertain effects and continue independent work |
| Plugin crash loop, damaged derived index, corrupted diagnostic file, collector failure, slow log target | Contain faults, rebuild verified derivatives, expose gaps and preserve mandatory audit |
| Clock skew, expired credentials, Supervisor crash, recovery engine failure, UI crash during style switch | Respect expiry, avoid competing restarts, retain verified work and restore built-in Majlis independently |

Use disposable fixtures, synthetic data and no production credentials. Check detection, evidence, escalation, recovery cost, verification, cleanup and non-recurrence. Negative controls include normal cache warming, long builds and intentionally sleeping services.

## Change impact gate

![Illustrative widget report](visuals/obs-impact.svg)

Every change declares startup, active and idle costs, UI impact, shutdown, resource release, health, failure modes, rollback and tests. In the widget example, frame p95 rises from 4.5 to 5.2 ms (+15.6%) and three listeners remain after disposal. Either fails the calibrated gate even though the absolute frame limit passes. Never raise thresholds or replace a pinned baseline to clear a failing change. Investigate noise with repeated matched runs and independent review.

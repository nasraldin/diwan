# Performance and reliability budgets

[Workflow automation](workflow-benchmarks.md) · Require correctness before weighted engine comparison.

[Interaction Engine](interaction-benchmarks.md) · Measure workers, capture, inference and idle release separately.

[Infrastructure operations](infrastructure-benchmarks.md) · Measure collector overhead separately and inside host budgets.

[Project delivery](devops-benchmarks.md) · Measure complete recovery separately from local decision time.

[Quality target](quality-regression.md) · Expand test scope on incomplete impact and compare with full runs.

[Environment target](environment-benchmarks.md) · Measure module overhead and whole-system resource costs separately.

[Project target](project-benchmarks.md) · Compare fixed visible work and account separately for Git processes and disk.

[Session target](session-benchmarks.md) · Compare fixed visible work across histories and measure runner costs separately.

[Workspace target](ui-benchmarks.md) · Measure staging peaks, latency and post-disposal drift across styles.

[Identity target](../diwan/identity-benchmarks.md) · Measure switching, revocation and bounded background contexts.

[Recovery target](../diwan/recovery-benchmarks.md) · Reserve journal capacity and measure recovery overhead separately.

[Reliability target](../diwan/reliability-benchmarks.md) · Account for monitoring inside resource budgets. Test retention and release against matched workloads.

[Communication target](../diwan/network-benchmarks.md) · Qualify session expiry under load, cursor integrity and fleet recovery independently.

[Extension contract](extension-benchmarks.md) · Measure activation, tool overhead, churn and idle recovery independently.

[AI overhead, quality and failure qualification](ai-benchmarks.md) · ADR-0040

[Storage scale matrix and exploratory SQLite evidence](storage-benchmarks.md) · ADR-0039

**[Security target](../diwan/security-benchmarks.md).** Benchmark local policy, fleet revocation, containment and cleanup separately from client and inference latency.

**[Supervision target](../diwan/supervisor-benchmarks.md).** Run supervisor workloads separately from desktop and retrieval profiles. Report achieved traffic, failures and actual elapsed endurance.

[Diwan](README.md) · FR-127 · [ADR-0038](../adr/0038-resources.md) · FR-183 · Accepted goals subject to calibration. Only the isolated beta experiment below reports measurements.

## Graph scope

[ADR-0034](../adr/0034-knowledge-graph.md) settles graph selection. No head-to-head benchmark, relative performance threshold or backend ranking belongs in the plan. Test [resource limits and recovery](graph.md) on each supported placement. Report managed service memory separately from client and runner totals.

## Installation workloads

Record [preset and component overrides](setup.md), active versions, placement and hardware headroom. Measure installation, first actionable UI, first graph demand, warm graph request and post-idle recovery separately. Establish a fresh Balanced baseline with zero Neo4j processes before demand. Test unmodified Lite without a graph service and customized Lite with Neo4j. In a shared installation measure the server once, separately from each client. Exercise battery, constrained memory, disk pressure, ingestion backlog and cooldown recovery under [the resource policy](lifecycle.md#hardware-and-resource-pressure). No comparison between graph engines is required.

## Reproducible runs

Pin commit, release profile, OS and architecture, CPU, RAM, GPU, driver, screen scale and refresh, dataset seed, provider simulator, network latency, storage, concurrency and power mode. Include 8 and 16 GB systems as well as a high-memory reference. Run on macOS, Windows and Linux. Compare the same fixture and workload on the beta and candidate. Record cold and warm samples separately with sample counts, median, p95, p99, peak and steady state. Retain raw results, harness revision and regressions in the delivery evidence.

Measure cold launch to first actionable frame, warm reopen to restored selection and user input to visible frame. Report UI, service, child CLI processes, GPU allocations and entire process tree separately. Report RSS and platform footprint or private memory without summing shared mappings twice. Idle CPU is a percentage of one core. Separate local overhead, queue delay, provisioning, transfer, external tool time and provider time. Publish end-to-end latency too.

| Fixture | Goal |
|---|---|
| Cold / warm desktop | Under 500 / 150 ms |
| UI / service idle memory | Under 50 / 30 MiB |
| Idle CPU / frame p95 | Under 0.1% / 8 ms |
| Switch project / open local chat / indexed search | Under 50 / 50 / 100 ms |
| Metadata / warm / cold native activation | Under 5 / 50 / 250 ms p95 |
| Capability selection / model routing | Under 20 / 10 ms p95 |
| Local persistence / incremental checkpoint / context restore | Under 20 / 100 / 200 ms p95 |
| Model switch overhead / warm device transfer | Under 500 ms / 3 s with preloaded artifacts and compatible target |
| Local / server keyword search | Under 30 / 100 ms p95 |
| Semantic / hybrid / cached retrieval | Under 200 / 300 / 10 ms p95 |
| Context assembly without inference | Under 100 ms p95 |

## Scale and longevity

- Seed 10,000 projects, one million messages and a 100,000-message thread. Stream 30 agents at 100 tokens/s each. Batch updates by frame, parse Markdown incrementally, virtualize rows, cap highlighting caches and stop rendering hidden views. Keep cold projects on disk. Bound logs with ring buffers, share watchers and cancel obsolete searches.
- Seed 100,000 agent identities and 10 million scoped records. Stress 1,000 distributed active agents separately from desktop testing. Measure queue age, throughput, fairness, cold activations, checkpoint bytes and cost. Evaluate bilingual retrieval with labeled Recall@K, Precision@K, stale result rate and independently verified reuse.
- Cycle 10,000 model changes and 10,000 runner moves. Include failed destinations, disk full, partitions, duplicate messages, lease expiry, supervisor failover and credential rotation. Require zero lost acknowledged checkpoints, unauthorized effects and tenant leaks in the test corpus. Any occurrence blocks release.
- Run a 30-day soak with idle intervals, account switching, sleep/wake, disconnects, repeated window creation and style changes. Compare matched post-idle windows on days 1, 7 and 30. Track latency drift, retained memory, threads, subscriptions, file handles, queue depth, index growth and orphan processes. Investigate sustained growth or missed cleanup even when absolute budgets pass. Establish calibrated regression thresholds before enforcing machine-specific limits.

A benchmark report links the exact scenario, failed cases, known exclusions and decision. A short CI smoke test cannot certify the soak. Do not transplant results from another product.

## Accepted goals and stretch targets

[ADR-0038](../adr/0038-resources.md) · FR-127, FR-183 · [Resource controls](resources.md)

The left column preserves the existing goals. The right column guides optimization. Both are targets awaiting comparable measurements. The earlier retrieval, routing and activation goals still apply. Record scope and units on each result.

| Metric | Goal | Stretch |
|---|---:|---:|
| Cold desktop launch | < 500 ms | < 250 ms |
| Warm desktop launch | < 150 ms | < 75 ms |
| UI idle memory | < 50 MiB | < 30 MiB |
| Core service idle memory | < 30 MiB | < 15 MiB |
| Idle CPU, one core | < 0.1% | < 0.03% |
| Frame time p95 | < 8 ms | < 4 ms |
| Project switch | < 50 ms | < 20 ms |
| Open local chat | < 50 ms | < 20 ms |
| Indexed search | < 100 ms | < 50 ms |
| Model switch overhead | < 500 ms | < 200 ms |
| Incremental checkpoint | < 100 ms | < 50 ms |

Use separate rows for UI, authority, runner, external CLIs and descendants, database engines, GPU, local inference and the complete deployment. Count shared pages once where supported and identify uncertainty. Report host CPU and one-core CPU separately. Do not equate an idle UI measurement with the whole product. Measure time to first useful input and end-to-end operation, including queues. Re-run each profile with and without optional services at matched data size. Compare equivalent foreground, background, minimized, closed and idle states.

## Run history evidence

![One extra event costs more as the resident list grows](visuals/event-cost.svg)

**DIW-1017 · open finding.** Inspected [useRunEvents and merge](https://github.com/nasraldin/diwan/blob/f615d1bc3d3503f69aa6a6b877b7f1253e6a5549/apps/desktop/src/renderer/api.ts), [terminal rendering](https://github.com/nasraldin/diwan/blob/f615d1bc3d3503f69aa6a6b877b7f1253e6a5549/apps/desktop/src/renderer/terminal-view.tsx) and [derived view state](https://github.com/nasraldin/diwan/blob/f615d1bc3d3503f69aa6a6b877b7f1253e6a5549/apps/desktop/src/renderer/run-view.tsx). The beta reads every page. For each new event it rebuilds a map and sorts the merged values. Terminal formatting traverses history before slicing the tail. Timeline and changed-file derivation also traverse prior events.

| Existing events | Median ms | p95 ms |
|---:|---:|---:|
| 1,000 | 0.049 | 0.50 |
| 10,000 | 0.650 | 3.56 |
| 100,000 | 8.362 | 23.55 |

Exploratory Linux x64, Node 26.14.0, single merge only. For each size create one sorted array of objects with `seq` from 0 to N−1. Reuse that fixed input with one new event of sequence N. Time the original function using `performance.now()`, check N+1 outputs outside the timed interval, discard 10 warmups and sort 100 observations. Report ranks 50 and 95. UI, network, payload parsing and disk are excluded. The initial run lacks full hardware metadata and raw samples. It motivates investigation and cannot serve as a release baseline or prove a memory leak.

G0 captures raw data on pinned hardware. G2 replaces full-history operations using [windowed deltas](resource-lifecycle.md#rendering-and-event-flow). Recheck the same sizes and one million events. Assert bounded resident rows and bytes, no full-history map rebuild, sort or transcript traversal on an ordered append, stable scroll position, identical visible results and no duplicate or missing events after reconnect, reordering or account changes. Measure both merge and input-to-frame p95. Compare outputs and retain failing traces before closing the task.

## Endurance and regression gates

![From short smoke checks to long-running qualification](visuals/endurance.svg)

| Lane | Duration | Trigger and purpose |
|---|---|---|
| Performance smoke | 5–15 minutes | Every PR. Fixed small fixture, resource cleanup and responsiveness |
| Regression | 1 hour | Daily. Compare pinned baseline and candidate under matched load |
| Stress | 6 hours | Weekly. Bursts, oversubscription, queue saturation and recovery |
| Endurance | 24 hours | Weekly. Sleep, reconnect, cancellation and repeated work cycles |
| Extended soak | 7 days | Periodic. Check trends across days and hardware classes |
| Production soak | 30 days | Before major release qualification. Real elapsed time in a controlled environment |
| Long-term stability | 90 days | Continuous dedicated hosts. Track a pinned revision and retain evidence for each replacement |

These are planned lanes. Current source-quality checks do not certify runtime performance. Keep long runs independent of individual PRs. Record actual duration, version changes, crashes, intentional restarts and monitoring gaps. Never splice shorter runs or extrapolate a 90-day result. After an interruption report partial evidence and start a fresh continuous window for the claim.

- Exercise 10,000 cold and hot projects, a million messages, a 100,000-message thread, 30 simultaneous visible streams at 100 tokens/s each, 100,000 registered identities and 1,000 distributed active agents as distinct workloads. Add a storage-only fixture with one million conversations and 100 million events. Keep synthetic providers deterministic.
- Cycle thousands of projects, agents, windows, subscriptions, styles and plugin failures. Include 10,000 model switches and 10,000 runner moves. Inject power changes, sleep, partitions, server restarts, pressure, low disk, slow network, Neo4j start/stop and a stalled consumer. Verify safe replay, grants and fair progress.
- Compare equal post-warmup workloads and quiescent windows on days 1, 7, 30 and 90 when applicable. Retained memory drift = 100 × (later − baseline) / baseline. Apply the same formula to p95 latency. Where baseline is zero use an absolute delta. Track trends, queue age, threads, handles, orphan processes, cache bytes, GPU assets and total disk growth separately. Distinguish durable data growth from retained working memory.
- Initial acceptance targets are at most 5% retained memory increase and 10% p95 latency increase at matched load. Investigate sustained upward slopes even within these thresholds. Calibrate per OS, power state and machine class. Require zero unexplained UI freezes under normal load using a predeclared input watchdog, zero leaked subscriptions or handles after drain, zero orphans and zero unbounded queues. Lost confirmed checkpoints, duplicate external effects or tenant leakage block immediately.

```mermaid
flowchart TD
    A[Pinned fixture] --> B{Integrity and cleanup pass?}
    B -->|No| X[Block and retain evidence]
    B -->|Yes| C{Comparable baseline?}
    C -->|No| D[Report unqualified and calibrate]
    C -->|Yes| E{Threshold breached?}
    E -->|No| F[Publish result and trend]
    E -->|Yes| G[Repeat on clean matched worker]
    G -->|Confirmed| X
    G -->|Inconclusive| D
```

Store the commit, harness revision, hardware, dependencies, OS, profile, preset, workload seed, sample counts, median/p95/p99, raw traces, units, exclusions and decision. Record relative change and absolute limits. Keep missing or noisy measurements visible. A qualified baseline change requires independent review and a reason. Never reset it to a slower candidate automatically. Roll back the offending change or disable optional work under the current security policy.

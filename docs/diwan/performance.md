# Performance and reliability budgets

**[Security target](../diwan/security-benchmarks.md).** Benchmark local policy, fleet revocation, containment and cleanup separately from client and inference latency.

**[Supervision target](../diwan/supervisor-benchmarks.md).** Run supervisor workloads separately from desktop and retrieval profiles. Report achieved traffic, failures and actual elapsed endurance.

[Diwan](README.md) · FR-127 · Proposed targets. No measurement or release claim.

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

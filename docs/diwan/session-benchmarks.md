# Session qualification and endurance

[ADR-0048](../adr/0048-sessions.md) · [Existing baseline](performance.md#run-history-evidence) · [Workspace targets](ui-benchmarks.md) · [Delivery gates](delivery.md#session-evidence-across-gates)

## Twenty objectives

Proposed release targets, awaiting implementation and measured evidence. Timed objectives use p95. Also publish p50, p99, maximum, sample count, failures and raw samples. Distinguish cold and cached operation. Report end-to-end observations alongside Diwan overhead, shell startup, network and provider latency.

| Operation | Target | Stretch |
|---|---:|---:|
| Open local conversation | < 50 ms | < 20 ms |
| Switch cached conversations | < 30 ms | < 10 ms |
| Open ready local terminal | < 100 ms | < 50 ms |
| Restore cached local session | < 100 ms | < 30 ms |
| Apply one ordered event | < 1 ms | < 0.2 ms |
| Chat frame | < 8 ms | < 4 ms |
| Terminal frame | < 8 ms | < 4 ms |
| Local typing to display | < 16 ms | < 8 ms |
| Indexed local search | < 100 ms | < 50 ms |
| Create conversation branch | < 50 ms | < 10 ms |
| First history page | < 50 ms | < 20 ms |
| Local Session Center | < 100 ms | < 40 ms |
| Healthy LAN message sync | < 150 ms | < 50 ms |
| Small-gap LAN reconnect | < 500 ms | < 200 ms |
| Added idle session CPU | < 0.1% | < 0.03% |
| Archived view trees | 0 | 0 |
| Lost acknowledged events within declared durability | 0 | 0 |
| Duplicate effects after reconnect | 0 | 0 |
| Unauthorized concurrent writers | 0 | 0 |
| Cross-tenant disclosure | 0 | 0 |

Measure input to first correct usable frame, branch to durable head receipt, ordered merge separately from paint, search to first authorized page and synchronization from send to visible committed delivery. Define a repeatable small-gap case with 50 events up to 64 KiB total and a healthy LAN fixture with measured RTT, bandwidth and loss. Test expiry, high RTT and partitions separately. Compare mean CPU share of one core with and without idle sessions under matched conditions. Enforce whole-client budgets too. A zero-tolerance failure blocks release regardless of latency percentiles.

## Existing evidence

![Exploratory beta event merge cost](visuals/event-cost.svg)

[DIW-1017](performance.md#run-history-evidence) remains open. The beta [merge](../../apps/desktop/src/renderer/api.ts) sorts history. [Run projections](../../apps/desktop/src/renderer/run-view.tsx) and [terminal formatting](../../apps/desktop/src/renderer/terminal-view.tsx) revisit earlier events. Recorded Linux x64 Node 26.14.0 exploratory single-merge p95 was 0.50, 3.56 and 23.55 ms at 1K, 10K and 100K events. The ratio is 47.1× using rounded values. This excludes rendering and does not prove a memory leak. Repeat through one million events and compare one ordered append at fixed visible work. Require bounded resident rows and bytes, correct ordering, preserved anchors and no full-history reconstruction.

## Seventeen campaigns

| Independent workload | Scale |
|---|---:|
| Conversations | 1,000,000 |
| Messages | 100,000,000 |
| Single conversation | 1,000,000 messages |
| Saved terminal sessions | 100,000 |
| Connected logical sessions on server | 10,000 |
| Real PTYs distributed across runners | 1,000 |
| Concurrent agent streams | 100 |
| Extended stream pressure | 500 streams |
| Token throughput | 10,000/s |
| Event throughput | 100,000/s |
| Aggregate distributed terminal output | 100 MiB/s |
| Session switches | 100,000 |
| Terminal open and close cycles | 100,000 |
| Device changes | 10,000 |
| Disconnect and reconnect cycles | 10,000 |
| Checkpoint restores | 10,000 |
| Continuous operation | 90 days |

Run independently before a declared mixed workload. Retain the earlier 30-agent × 100-token/s fixture. Compare ten conversations against a million with one identical visible chat. Separate logical records, live connections, PTYs and actual model execution. Specify synthetic producer versus provider, runner count and client load. Pin revision, release build, OS, GPU, refresh, power, storage, provider, seed, payload distribution, queue caps, policy and network. Include macOS, Windows, Linux, 8 and 16 GB devices and M1 Max 64 GB. Use at least 100 observations per latency cell after recording warmup separately. Check mobile and web parity.

## Soak and failure evidence

![Illustrative matched idle windows](visuals/ses-soak.svg)

Collect matched post-idle windows on days 1, 7, 30 and 90. Record elapsed time, sample gaps, restart count, working set, GPU memory, CPU, input latency, frame time, descriptors, threads, workers, connections, database handles, queues, caches, event lag, recovery time, disk growth and leaked subscriptions. Compare trends against repeated control runs and predeclared noise envelopes. Separate expected retained data growth from resident drift. Block unexplained sustained growth, orphan processes, leaked resources and lost edits. Never stitch short tests into a continuous run.

Inject a noisy PTY, offline viewer, duplicate and reordered pages, expired cursor, disk exhaustion, partial UTF-8, renderer crash, provider switch, controller race, stale epoch, prompt injection, revoked membership, corrupt checkpoint, host loss during an external effect and delayed old runner return. Verify P0 admission, scoped replay, honest gaps, held ambiguous effects, zero secret leakage and continued independent work. Preserve sanitized evidence and verify cleanup after every test. Synthetic labs and diagrams are explanatory only.

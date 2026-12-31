# Workspace performance and quality gates

[ADR-0047](../adr/0047-workspace.md) · [Baseline method and DIW-1017](performance.md#run-history-evidence) · [Live switch](ui-runtime.md)

## Sixteen objectives

Targets awaiting qualification. Use p95 for latencies and frame time, idle resident footprint for RAM and mean share of one core during a matched idle interval for CPU. Report p50, p95, p99, peaks, failures and raw samples. Keep cached and cold results separate.

| Metric | Target | Stretch |
|---|---:|---:|
| Cold launch | < 500 ms | < 250 ms |
| Warm launch | < 150 ms | < 75 ms |
| UI idle RAM | < 50 MiB | < 30 MiB |
| Idle CPU | < 0.1% | < 0.03% |
| Frame time p95 | < 8 ms | < 4 ms |
| Cached style switch | < 50 ms | < 20 ms |
| Theme switch | < 16 ms | < 8 ms |
| Panel resize frame | < 8 ms | < 4 ms |
| Cached widget activation | < 20 ms | < 10 ms |
| Layout validation | < 50 ms | < 20 ms |
| Layout compilation | < 100 ms | < 40 ms |
| Cold custom style activation | < 250 ms | < 100 ms |
| Cached command palette | < 30 ms | < 15 ms |
| Project switch | < 50 ms | < 20 ms |
| Local chat open | < 50 ms | < 20 ms |
| Indexed search | < 100 ms | < 50 ms |

Measure switch from input through first usable frame with correct state. Include local validation, compilation and activation for cold installed packages. Report network download separately. Measure staging overlap and disposal after the render fence. Report UI, Core, workers, database, GPU, tools and total process tree without double counting shared pages. Pin commit, release build, hardware, power, driver, scale, refresh, dataset seed and cache state. Include 8 GB and 16 GB systems, M1 Max 64 GB and all three desktop OS families. Use at least 100 samples per latency cell. Compare matched controls before setting machine-specific thresholds.

## Existing evidence and regression

![Recorded exploratory merge timings](visuals/event-cost.svg)

DIW-1017 remains open. The [beta event path](../../apps/desktop/src/renderer/api.ts) rebuilt and sorted history. [Terminal formatting](../../apps/desktop/src/renderer/terminal-view.tsx) and [derived views](../../apps/desktop/src/renderer/run-view.tsx) traversed earlier events. The recorded exploratory Linux x64 Node 26.14.0 merge p95 was 0.50, 3.56 and 23.55 ms at 1K, 10K and 100K events. The last is 47.1 times the first using rounded values. This excludes drawing and cannot establish a memory leak. Repeat through a million events with raw evidence, stable scroll anchors, continuous cursors, reconnect, reorder and no full-history rebuild.

## Thirteen scale campaigns

| Campaign | Target |
|---|---:|
| Projects | 100,000 |
| Agents | 100,000 |
| Messages | 10 million |
| Single conversation | 1 million messages |
| Installed styles | 1,000 |
| Registered widgets | 10,000 |
| Style switches | 10,000 |
| Theme switches | 10,000 |
| Widget mount and unmount cycles | 100,000 |
| Window open and close cycles | 10,000 |
| Concurrent streams | 100 |
| Incoming events | 10,000 per second |
| Continuous operation | 90 days |

Run separately before mixed workloads on qualified devices. Preserve the earlier 10,000 project and 30-stream baseline. Compare equivalent post-idle windows on days 1, 7, 30 and 90 for drift in input latency, resident and GPU memory, subscriptions, handles, workers and queues. Report actual elapsed time and gaps. Do not concatenate shorter runs.

## Eighteen release checks

| Pair | Required witness |
|---|---|
| Visual regression and component contract | Match semantic actions and reviewed snapshots across built-ins. |
| Performance regression and memory leaks | Compare matched distributions, retained listeners and post-disposal resources. |
| Accessibility and RTL/LTR | Test screen reader paths, focus, contrast, scale and mixed Arabic and code. |
| Keyboard and theme compatibility | Reach every action without a pointer under both themes and reduced motion. |
| Layout stress and widget isolation | Reject oversized layouts and contain one failed widget. |
| Hot reload and crash recovery | Interrupt staging and recover from a repeatedly failing selection. |
| Multi-window and multi-monitor | Detach during streaming, change DPI and remove a display. |
| Cross-platform parity and security boundaries | Verify command payloads, outcomes, trusted dialogs and local refusal. |
| State preservation and extension compatibility | Preserve drafts, selection, undo, approvals and terminal identity during compatible and rejected upgrades. |

![Illustrative blocked change](visuals/ui-impact.svg)

Run [the conformance flow](workspaces.md#conformance-suite) across four styles × two languages × two themes × three desktop systems, 48 captures per core state. Extend to web, mobile, device sizes and custom packages. Include create, assign, pause, approve, reject, switch provider, review, recover and cancel. Block lost edits, unauthorized effects, duplicate commands, leaked subscriptions, orphan workers and unreviewed performance regressions. Never waive a failed test by raising the budget. These are planned gates, separate from current documentation checks.

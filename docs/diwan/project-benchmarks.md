# Project and Git qualification

[ADR-0049](../adr/0049-projects.md) · [Delivery gates](delivery.md#project-evidence-across-gates) · [Integration](project-integration.md)

## Twenty objectives

Proposed thresholds awaiting evidence. Timings use p95. Publish p50, p95, p99, peaks, failures and raw observations. Measure from user action to first correct usable result for views and to durable acknowledgment for mutations. Measure indexing, invalidation and paint separately. Never use a cached measurement to claim a cold Git operation meets a target.

| Operation | Target | Stretch |
|---|---:|---:|
| Open locally loaded project | < 50 ms | < 20 ms |
| Open board | < 50 ms | < 20 ms |
| Switch views | < 30 ms | < 10 ms |
| Open task | < 30 ms | < 10 ms |
| Local task state update | < 20 ms | < 8 ms |
| Indexed task search | < 100 ms | < 30 ms |
| Filter loaded board | < 30 ms | < 10 ms |
| Indexed ready task selection | < 50 ms | < 15 ms |
| Bounded dependency reevaluation | < 20 ms | < 5 ms |
| Fresh cached Git status | < 30 ms | < 10 ms |
| First local diff page | < 100 ms | < 30 ms |
| Open locally stored PR | < 50 ms | < 20 ms |
| Direct reservation conflict | < 10 ms | < 2 ms |
| Local merge queue update | < 50 ms | < 20 ms |
| Board frame | < 8 ms | < 4 ms |
| Added idle project CPU | < 0.1% | < 0.03% |
| Lost acknowledged edits | 0 | 0 |
| Merge without required checks | 0 | 0 |
| Unauthorized deletion of user changes | 0 | 0 |
| Repository permission violations | 0 | 0 |

Measure mean share of one CPU core against a matched idle control. Enforce aggregate [resource limits](resources.md). Any zero-tolerance violation blocks release. Pin hardware, OS, filesystem, commit, power, display, fixture seed, visible rows, affected edges, page bytes, cache state and concurrency. Use at least 100 observations per latency cell after recorded warmup. Include macOS, Windows, Linux, constrained 8/16 GB devices and M1 Max 64 GB. Keep LAN, disk and remote provider times distinct.

## Git reader experiment

Compare hardened Git CLI and `gix` on identical pinned snapshots for history paging, status and diff. Vary cold and warm caches, clean and dirty trees, large binaries, renames, sparse checkouts, submodules, LFS pointers, missing objects, path encodings and cancellation. Compare normalized results and failure semantics before time, CPU, memory, I/O, startup and concurrency. Reject scope leaks, unexpected writes, silent misses or unsafe configuration handling. Keep CLI as reference and mutation path. Record the decision by operation only after reproducible parity. Measure clone, fetch, checkout, worktree preparation and rebase separately against file count, repository size, network and storage.

## Eighteen campaigns

| Independent workload | Target |
|---|---:|
| Projects | 100,000 |
| Work items | 10,000,000 |
| Tasks in one project | 1,000,000 |
| Dependency edges | 50,000,000 |
| Registered repositories | 100,000 |
| Monorepo files | 1,000,000 |
| Git commits | 1,000,000 |
| Branches | 100,000 |
| Historical PRs | 1,000,000 |
| Distributed retained worktrees | 10,000 |
| Distributed concurrent builders | 1,000 |
| Distributed concurrent reviewers | 200 |
| Pending integration candidates | 1,000 |
| Board updates | 10,000/s |
| Conflict detection cases | 100,000 |
| Worktree create and cleanup cycles | 100,000 |
| Runner failure and recovery cycles | 10,000 |
| Continuous operation | 90 days |

Run separately before a declared mixed campaign. Distinguish seeded records, simulated producers and real workers. Report fleet size and per-client load. Compare fixed visible work across small and large histories. Capture matched idle windows on days 1, 7, 30 and 90. Report restarts, gaps, memory, CPU, frame time, queue lag, watcher and descriptor counts, orphan processes, disk, cache hit rate, reservation leaks and cleanup debt. Block unexplained drift. Never combine shorter tests into a continuous result.

## Sixteen fault scenarios

| Injection | Required witness |
|---|---|
| Builder exits during commit | Inspect actual ref and preserve dirty files before resuming. |
| Device disconnects during push | Reconcile remote SHA and receipt before retry. |
| Server restarts during merge | Rebuild queue and verify provider outcome without duplicate effect. |
| Duplicate webhook | Apply once and retain delivery audit. |
| Out-of-order webhooks | Reconcile current provider revision without reversing newer work. |
| Target changes during tests | Mark candidates stale and rebuild. |
| Human edits the same files | Preserve both patches and leave personal checkout untouched. |
| Agent loses permission | Fence further effects at the runner and host. |
| Dirty worktree at cleanup | Quarantine with authorized recovery inventory. |
| Disk full during checkout | Release safe reservations and preserve partial data for inspection. |
| Reviewer disappears | Reassign independently without skipping gates. |
| Queue loses provider access | Hold publication and reconcile after connection returns. |
| External repository unavailable | Pause dependent work only. |
| Partial multi-repository success | Preserve receipts and repair or compensate in order. |
| Policy changes during execution | Recompute applicable gates before the next effect. |
| Semantic conflict with clean merge | Combined behavior tests block publication. |

Use disposable repositories and isolated provider fixtures. Verify before and after tree identity, user edits, side effects, audit and resource teardown. Store sanitized evidence with the tested revision. Neither the simulator nor the architecture record constitutes a benchmark result.

# Quality Engine qualification

[Quality Engine](quality.md) · FR-442–443 · DIW-1030 · Proposed objectives and experiments, no runtime results

## Fourteen objectives

Use local p95 milliseconds unless otherwise marked. Pin repository revision, fixture, query, visible rows, toolchain, OS, ISA, CPU class, storage, power state, policy and seed. Timestamp the named boundary. Include queueing within that boundary and report end-to-end time separately.

| Operation | Target | Stretch |
|---|---:|---:|
| Quality Center first usable frame | 50 | 20 |
| Virtual list of 100,000 tests | 100 | 50 |
| Indexed test search | 30 | 10 |
| Local plan load | 30 | 10 |
| Bounded indexed impact analysis | 100 | 30 |
| Test selection | 50 | 15 |
| Gate evaluation with available evidence | 20 | 5 |
| Evidence metadata validation | 20 | 5 |
| Test cache lookup | 10 | 2 |
| Dispatch to ready runner | 30 | 10 |
| Visible result update | 50 | 15 |
| Result frame | 8 | 4 |
| Incremental idle RAM in MiB | 10 | 5 |
| Idle CPU as percent of one core | 0.1 | 0.03 |

Use a 50-row viewport, pinned query mix, impact fixture with 1,000 reachable nodes and a second unbounded expansion scenario. Compare cold and warm trials, empty and populated histories, full and selected runs, with and without analysis. Alternate matched runs and publish counts, p50/p95/p99, maxima, noise, failures and timeouts. Separate metadata validation from full artifact reads. Measure module overhead against matched idle controls and report whole-device costs including runner, framework, container and VM. Compare recovery after drains on days 1, 7, 30 and 90.

## Sixteen campaigns

| Fixture | Scale | Observe |
|---|---:|---|
| Test cases | 1 million | Indexed search and viewport |
| Suites | 100,000 | Discovery, selection and grouping |
| Historical results | 100 million | Startup reads and cursor cost |
| Evidence records | 100 million | Verification and retained references |
| Artifacts | 10 million | Scoped lazy retrieval and expiry |
| Review findings | 10 million | Paging and unresolved blockers |
| Projects | 10,000 | Tenant filtering and startup |
| Registered runners | 10,000 | Placement and revocation |
| Distributed concurrent executions | 10,000 | Admission, fairness and duplicate effects |
| Pending jobs | 1 million | Backpressure and cancellation |
| Concurrent reviews | 1,000 | Assignment conflict and approval races |
| Visual snapshots | 1 million | Diff throughput and reference protection |
| Mutation results | 10 million | Classification and exclusion accuracy |
| Gate evaluations | 100,000 | Correctness under changed inputs |
| Runner failures | 10,000 | Retry bounds and recovery |
| Continuous operation | 90 days | Leaks, handles and backlog after drain |

Distinguish real and simulated scale, node counts, host classes, quotas and duration. Exercise a normal client against large server history. A time-compressed scenario cannot establish endurance.

## Ten zero-tolerance outcomes

| Inject | Required result |
|---|---|
| Mandatory gate failure | No merge |
| Fabricated report | No trusted receipt |
| Required skip | No passing result |
| Different candidate | No reusable dependent approval |
| Delegated self-review | No eligible reviewer |
| Crash after failure receipt | No lost acknowledged failure |
| Expiry while referenced | No deletion of pinned proof |
| Revoked grant | No unauthorized operation |
| Cross-project query | No unauthorized disclosure |
| Unauthorized publication attempt | No protected ref change |

Use a seeded corpus with adjudicated real defects and clean controls. Report detected, missed and false alarms by class, recall, precision, false-positive rate, time and cost per confirmed defect. Mark empty denominators unavailable. Compare with periodic full runs and record unresolved cases separately. Any observed invariant violation blocks qualification. Publish redacted reproducible evidence and unresolved gaps.

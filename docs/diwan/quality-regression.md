# Verified baselines and intelligent test selection

[Interaction Engine](interaction-vision.md) · Require independent baseline review and protected evidence.

[Quality Engine](quality.md) · FR-430–432

## Twelve regression categories

Pin a verified reference with tree, commit, tested inventory, results, contracts, schema, fixtures, images, tool and dependency versions, settings, permissions, host class and environment manifest. Compare identical workloads and report unmatched dimensions. Update intended behavior through a reviewed requirement change and independent requalification. Preserve the prior reference for diagnosis. Retire invalid pre-release behavior through the same review.

![Illustrative matched comparison](visuals/qa-regression.svg)

| Category | Compare |
|---|---|
| Functional | Existing journeys, negative cases and outputs |
| Performance | Startup, execution latency, throughput and frame times |
| Memory | Idle, peak, retained objects and post-drain slope |
| CPU | Idle and sustained load on equivalent hardware |
| Visual | Approved reference images and layout bounds |
| API | Contract, responses, errors and client expectations |
| Database | Schema, migration, verified restore and data integrity |
| Security | Permissions, denials and isolation |
| Accessibility | Keyboard, focus order and assistive semantics |
| Localization | Arabic, English, RTL, mixed text and truncation |
| Cross-platform | Required host, ISA and device matrix |
| Resource | Handles, files, processes, connections, disk and package size |

Example startup 240 → 310 ms, idle memory 82 → 127 MB, search p95 8 → 6 ms, frame p95 4.5 → 5.1 ms, binary 42 → 44 MB. Investigate the 45 MB increase independently of search gains. Predeclare absolute limits, relative budgets, repetitions and noise policy. Alternate base and candidate on the same host class, fix thermal and power conditions, report distributions and uncertainty. Repeat inconclusive runs within budget. Block a required inconclusive comparison pending evidence. For historical diagnosis replay known good and bad revisions and narrow the interval only when behavior is reproducible and monotonic. Report candidate causes when attribution is uncertain.

## Six execution levels

| Level | Trigger | Scope |
|---|---|---|
| L0 · Instant | Editing and save | Cheap diagnostics |
| L1 · Local | Small edit | Focused developer feedback |
| L2 · Affected | Completed slice | Impact closure and mandatory checks |
| L3 · Integration | Before publication | Combined candidate, contracts and journeys |
| L4 · Full Suite | Scheduled and release policy | All eligible suites with explicit gaps |
| L5 · Endurance | Scheduled load and reliability | Stress, resource drift and recovery |

These labels belong to the test plan. Select [execution isolation](isolation.md) independently for every operation.

## Impact analysis

![Impact expansion and mandatory tests](visuals/qa-impact.svg)

Use the authorized Neo4j projection or the configured lightweight relational graph. Walk changed files, symbols, callers, modules, contracts, fixtures, services and test mappings. For `queue.rs` follow delivery, database and sync to retry, offline, storage and reconnect tests. Union with mandatory checks, prior regressions and policy-required sampling. Deduplicate by case and target. Record why each case was included or excluded.

Check graph revision, visibility, missing dependencies, generated code, dynamic imports, shared configuration and tool changes. Expand to package, integration or full suite on uncertainty. Missing visibility cannot establish non-impact. Request an authorized broader check. Compare selected runs with periodic full runs on the same revision. Track missed failures and selection recall. Disable unsafe exclusions, invalidate affected results and repair the mapping before restoring optimization.

For 50,000 tests at 200 ms, eight workers, 8% affected and 1,000 additional mandatory cases, ideal time falls from 1,250 to 125 seconds. The [simulator](visuals/README.md#try-the-quality-examples) assumes disjoint additions and equal costs. Measure discovery, startup, queuing, contention and long-running shards separately.

# Supervisor benchmark and failure drills

[Performance protocol](performance.md) · [ADR-0036](../adr/0036-supervision.md) · FR-151 · Qualification plan only

**No numbers below are measured results.** Keep release-blocking correctness checks separate from initial performance targets. Publish failures and untested combinations. Do not buy provider traffic to run a synthetic fixture.

## Run sequence

```mermaid
flowchart TD
    Seed["Seed missions and expected outcomes"] -.-> Local["Personal host"]
    Seed -.-> Fleet["Team and distributed fleet"]
    Local -.-> Steady["Warm, idle, ramp and sustained load"]
    Fleet -.-> Steady
    Steady -.-> Fault["Inject failures and restore"]
    Fault -.-> Oracle{"Reconcile ledger, effects and evidence"}
    Oracle -.->|Mismatch| Block["Block promotion and preserve trace"]
    Oracle -.->|Clean| Soak["30 to 90 day endurance"]
    Soak -.-> Report["Repeat reconciliation and publish findings"]
    classDef default stroke-dasharray: 4 3
```

1. Pin source, workflow version, schema, policy, fixture seed, clock, region, OS, hardware, power mode, database settings, runner count, network conditions and sampling interval. Generate synthetic tenants with cross-project denials, sparse and dense DAGs, hot queues, sleeping timers, review dependencies and scoped approval waits. Derive expected operation IDs and budget totals independently of the engine.
2. Run personal trials on macOS, Windows and Linux with an embedded authority and no external workflow dependency where supported. Exercise cold start, UI close, prolonged idle, sleep, wake, disk pressure and sustained progress. Record coordinator, UI, model and graph resources separately. Run fleet workloads on documented server hardware. Never infer laptop requirements from fleet numbers.
3. Start with a no-fault baseline. Exercise each dimension separately, then a combined workload. Record warmup and sample duration, ramp shape, repetitions, achieved rate, failure count and saturation point. Use reproducible model and billing stubs for deterministic comparison. Separate real-provider observations when explicitly authorized.
4. Record P50/P95/P99, maxima, sample counts, timeout rates and queue age per tenant and priority. Include unsuccessful operations in denominators. Retain raw traces with redacted inputs, fixture manifests, independent oracle results, before/after resource windows and rollback evidence.

## Fleet workload

| Dimension | Target | Verification |
|---|---:|---|
| Concurrent projects | 1,000 | Measure isolation, fairness and critical-path delay |
| Registered agents | 10,000 | Check eligibility scan and revocation latency |
| Active agents | 1,000 | Observe leases, runner load and bounded fan-out |
| Historical tasks | 1,000,000 | Page without materializing history in the UI |
| Active tasks | 100,000 | Exercise WIP, dependency release, priority aging and cancellation |
| Scheduling decisions per second | 1,000 | Count unique committed decisions and report useful dispatches separately |
| Historical events | 100,000,000 | Validate cursor replay, compaction and restore |
| Concurrent blockers | 1,000 | Check incident deduplication and continued independent progress |
| Supervisor failovers | 10,000 | Accumulate repeated epoch changes and stale-leader returns |
| Continuous operation | 30–90 days | Run 30 days, extend to 90 for long-term qualification and state the duration achieved |

## Pass criteria

- Require zero lost acknowledged checkpoints, unauthorized actions, tenant leaks, over-allocation, invalid completions and duplicate protected effects in the corpus. For non-idempotent uncertain sinks require quarantine with zero blind repeats. Report unresolved cases separately.
- Target non-model scheduling P95 below 100 ms from ready event admission to persisted decision, with queue wait and end-to-end delay also reported. Target lost-runner detection below 30 seconds from injected loss under the test policy. Target replacement leadership below 30 seconds from failure to the first safe scheduling decision with a reachable authority and eligible standby. Report configured lease, heartbeat and grace periods. Measure recovery of the actual task separately.
- Require zero idle model tokens during an empty interval without scheduled AI work. Track resident memory, handles, threads, timers, queues, sockets, dead processes and cache sizes after matched idle periods on days 1, 7, 30, 60 and 90 where applicable. Separate expected durable history growth from live retained state. Investigate sustained growth or cleanup failures even below an absolute budget.
- Track cost per accepted criterion, retries per successful task, first-pass quality, missed deadlines, false stall alarms and time blocked on human decisions. Never trade policy or required quality for throughput.

## Failure matrix

| Injection | Required observation |
|---|---|
| Kill the server before dispatch, after external success and before receipt persistence | Replay outbox once logically. Recover the receipt or quarantine the outcome |
| Partition the leader, promote another, then return the stale process and old runner | One current epoch. Reject delayed commands, duplicate events and stale acknowledgments |
| Revoke a grant mid-task, withdraw a device and leave a prompt open | No new unauthorized effect. Restore only authorized state. Continue independent work |
| Stop planner, rate-limit provider, expire credentials or stall tool while logs flow | Bound retries, reroute eligible decisions and avoid token loops |
| Remove reviewer or invalidate a previously green artifact | Acceptance remains blocked until independent current evidence exists |
| Exhaust funds concurrently, delay a charge and replay a settlement | Reproduce the [$20 race](controls.md#reserve-before-dispatch) across recovery |
| Disable Neo4j, fill disk, then interrupt the authority in separate trials | Degrade only dependent graph work. Never acknowledge an undurable save. Suspend unsafe dispatch |
| Upgrade during a timer wait, restore a backup and inject duplicate notifications | Recover compatible runs, reconcile external effects and deduplicate delivery |
| Run the [21-day mission](supervision.md#a-21-day-acceptance-exercise) with a virtual clock and real restarts | Reconcile all revisions, approvals, expenses and evidence. Keep elapsed-time soak evidence separate |

Repeat the same fixtures against the workflow candidates behind the common interface. Capture resource footprint, packaging, upgrade and operator effort as well as latency. A short CI smoke run proves only that fixture. Promotion requires an explicit review of the achieved scope and recovery trace.

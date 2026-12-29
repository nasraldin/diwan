# Backup and disaster recovery benchmark

[ADR-0045](../adr/0045-recovery.md) · Qualification plan · All figures are targets or synthetic workloads

## Adaptive scheduling

Reserve disk and I/O for critical logs and checkpoints first. Within [resource limits](resource-lifecycle.md), throttle compression, reads, upload concurrency and background hydration on contention, thermal pressure or battery. Pause optional work at a verified boundary. Resume with hysteresis and jitter. Escalate predicted RPO breaches without overriding device consent or resource ceilings. Show actual lag even under automatic retry.

```mermaid
flowchart TD
  A[Measure pressure and coverage] --> B[Reserve critical journal capacity]
  B --> C{Deadline at risk?}
  C -->|Yes| D[Alert and prioritize permitted work]
  C -->|No| E{Headroom available?}
  D --> E
  E -->|Yes| F[Stream bounded batches]
  E -->|No| G[Checkpoint optional transfers]
  F --> A
  G --> A
```

| Metric | Target | Evidence |
|---|---|---|
| Idle backup CPU | Under 0.05% of one core | Include scheduled wakeups over 24 h |
| Additional idle RAM | Under 10 MB | Matched post-idle resident delta |
| Base active backup RAM | Under 128 MB | Peak engine working set during streaming |
| Backup history open p95 | Under 100 ms | Request to first useful bounded page |
| Recovery point lookup p95 | Under 100 ms | Scope and time to eligible result |
| Cached recovery plan p95 | Under 500 ms | Selection to verified preview |
| Pause p95 | Under 1 s | Request to durable safe boundary |
| Resume p95 | Under 2 s | Authorization to first verified progress |
| UI frame time regression | Under 5% | Matched p95 against no-backup control |
| Orphan processes | Zero | Post-cancel and post-crash inventory |
| Unbounded memory growth | Zero | Comparable post-idle minima across cycles |

Measure engine, external database and helper costs separately and in aggregate. Record build, profile, platform, hardware, cache, bandwidth, change rate, compression, concurrency, input hashes, warm-up and raw distributions. Use matched controls and at least 100 trials per latency cell. Include failed and interrupted runs in reliability results. Measure elapsed time to verified service, full hydration and the latest complete recovery boundary for each failure domain.

## Scale matrix

| Campaign | Target |
|---|---|
| Personal and large personal | 10 GB and 100 GB |
| Team, enterprise and large distributed | 1 TB, 10 TB and 100 TB |
| Conversations, events and artifacts | 10 million, one billion and 10 million |
| Agents and indexed recovery points | 10,000 and one million |
| Concurrent backup jobs and interrupted transfers | 1,000 and 10,000 |
| Continuous mixed operation | 90 days |

Run each scale independently before combining. Label simulated scale separately from actual bytes restored. Verify counts, hashes, access denials, committed cursors, external receipts and resource release after every case.

## Twenty fault cases

| Cases | Injection | Required result |
|---|---|---|
| 01–02 | Power loss during backup, then during restore | No partial publication. Resume verified stages without touching source. |
| 03–04 | Corrupt chunk, missing incremental link | Reject affected points and explain the last complete alternative. |
| 05–06 | Disk full, disconnect at 99% upload | Preserve journal reserve and resume validated chunks. |
| 07–08 | Whole host loss, primary database loss | Recover independently and prove single ownership. |
| 09–10 | Backup destination outage, missing recovery key | Expose degraded scope and require authorized alternate recovery. |
| 11–12 | Incompatible release, revoked grants in old copy | Refuse unsafe activation and prove current denial before reads. |
| 13–14 | Duplicate agent start, outage mid-deployment | Fence stale attempts and reconcile effects before replay. |
| 15–16 | Zone partition, agent attempts protected deletion | Block split ownership and retain immutable data. |
| 17–18 | One project among thousands, supervisor crash mid-restore | Verify scope isolation and resume from durable journal. |
| 19–20 | Failed failover, failed failback | Preserve one proven authority or hold writes until resolved. |

Block release for any detected corruption accepted as valid, preventable duplicate effect, revived revoked permission, cross-user disclosure, unauthorized deletion, loss of committed data within the declared protection boundary, silent RPO breach or unbounded memory growth. Report uncovered intervals explicitly. Never claim a recovery profile from throughput alone.

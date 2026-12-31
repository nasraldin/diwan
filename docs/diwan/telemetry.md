# Local telemetry, tracing and privacy

[ADR-0043](../adr/0043-observability.md) · [Health](observability.md) · [Resource ceilings](reliability-benchmarks.md) · [Offline calculators](visuals/README.md#try-the-reliability-examples)

## Collection and placement

Use Rust `tracing` for structured events and spans, `tracing-subscriber` for filtering and routing, native OS APIs for baseline counters and [OpenTelemetry signals](https://opentelemetry.io/docs/concepts/signals/) for interoperability. External delivery is off by default. Optional OTLP to an approved collector can feed Prometheus metrics, Grafana dashboards, Loki logs or Tempo traces. Optional Sentry crash reporting requires explicit consent. Support approved SIEM integration. Advanced Linux eBPF diagnostics require separate availability, permission and time limits. None is a compulsory Community service.

| Deployment | Local or shared defaults |
|---|---|
| Personal Lite | In-memory counters, bounded logs and health checks |
| Personal Balanced | Adaptive capture, local history, flight recorder and authorized repairs |
| Team Server | Scoped fleet health, incident history and shared alerts, optional OTLP |
| Enterprise / Distributed | Distributed tracing, optional collectors, SIEM and external dashboards |

## Six diagnostic profiles

Initial personal settings. Adaptive is the diagnostic default independent of installation, performance, autonomy and networking. The effective budget is the smallest applicable limit. Detailed retention is a maximum for that capture. Shorter category limits, privacy rules and byte caps win.

| Profile | Interval s | Normal trace sample | Disk MiB | Detailed days | Use |
|---|---:|---:|---:|---:|---|
| Minimal | 60 | 0% | 16 | 1 | Essential health and critical signals |
| Adaptive | 15 | 1% | 64 | 7 | Automatic scoped investigation |
| Balanced | 10 | 5% | 128 | 7 | Standard steady collection |
| Detailed | 5 | 20% | 256 | 3 | Temporary component detail |
| Debug | 1 | 100% | 512 | 1 | Targeted debugging |
| Forensic | 1 | 100% | 1,024 | 1 | Separately authorized evidence |

```mermaid
flowchart TD
 A["Shared low-cost collection"] --> B{"Anomaly confirmed"}
 B -->|No| A
 B -->|Yes| C{"Scope and budget permit"}
 C -->|Yes| D["Increase affected sampling"]
 C -->|No| E["Report limited evidence"]
 D --> F["Capture and diagnose"]
 F --> G{"Stable or time expired"}
 G -->|Yes| H["Restore prior settings"]
 G -->|No| I["Bounded investigation"]
 I --> G
 H --> A
```

Require a target, owner, consent where applicable, byte limit and automatic expiry for each elevated session. Stop on revocation, budget exhaustion or deadline even if recovery fails. A 100% request covers only eligible scoped traces and cannot bypass caps. Never activate a new permission. Use shared scheduling, event-driven collection, fixed rings, lazy detail, batched writes, asynchronous export and no per-agent polling, permanent profiling or routine AI calls. Back off optional signals under pressure. Expose drop counts through bounded local counters even when an exporter fails.

## Trace contract

![One request across components](visuals/obs-trace.svg)

```yaml
trace_id: trace_8241
span_id: span_021
parent_span_id: span_020
project_id: posta
task_id: task_482
operation_id: op_482_033
attempt_id: attempt_02
agent_id: agent_backend_01
runner_id: runner_ahmed_mac
component: mcp.gitlab
operation: pipeline.status
duration_ms: 800
outcome: success
```

Illustrative internal references only. Generate conforming IDs for export. Validate incoming trace context, strip unapproved baggage and link retries by operation with distinct attempts. Measure local durations on monotonic clocks and flag wall-clock uncertainty across hosts. Compare the critical path, avoiding double counting nested or parallel spans. In the example inference contributes 5.8 of 8.4 seconds, about 69%. Investigate queueing and dependencies before inferring cause.

Keep high-cardinality IDs in permission-filtered detail only. Allowlist low-cardinality metric dimensions such as component class, outcome and phase. Bound distinct series, bucket overflow and report rejected labels. Never label metrics by task, message, user, prompt or arbitrary input. See [Prometheus naming guidance](https://prometheus.io/docs/practices/naming/).

## Retention and pressure

| Data | Proposed maximum or owner |
|---|---|
| Live counters | Bounded memory during use |
| Raw metrics / minute aggregates | 24 hours / 7 days |
| Hourly / daily aggregates | 90 days / one year |
| Debug logs | Up to one hour or earlier investigation expiry |
| Normal / error logs | 7 / 30 days |
| Sampled traces | 3 days |
| Incident reports | 90 days |
| Reviewed reliability knowledge | Project knowledge policy |
| Security audit | Separate [mandatory audit policy](security-operations.md#security-center-and-audit) |

Roll up before expiry within scope. Record coverage, units and sample counts. Preserve distribution summaries for percentiles. Never average p95 values. Apply holds, deletion and access changes across raw data and derivatives. Count index, spool and snapshot bytes against storage limits. At 100 agents × 10 optional messages/s × 300 bytes × 86,400 seconds the raw volume is 25.92 GB/day. Keeping 5% with assumed 4× compression yields 0.324 GB/day before indexes. This estimate cannot size mandatory records.

## Flight recorder and bundle

![Bounded recorder](visuals/obs-recorder.svg)

Reuse network and resource history by reference. Keep changes in resources, latency, queues, connections, process lifetimes, activation and release, reason codes, approved configuration changes, versions and waits. Example trigger protects up to five minutes before and one minute after within a byte cap. Coalesce overlapping incidents, bound concurrent captures and expire snapshots. A crash can lose RAM and the post-window. Use a small crash-safe metadata journal when needed, detect torn entries, report missing coverage and avoid recording full process memory.

```mermaid
flowchart TD
 A["Authorized local fields"] --> B["Allowlist and redact"]
 B --> C["Scan and replace identifiers"]
 C --> D{"Final scan passes"}
 D -->|No| E["Block and explain"]
 D -->|Yes| F["Preview exact contents"]
 F --> G["Compress and protect locally"]
 G --> H{"Separate sharing consent"}
 H -->|No| I["Keep local or expire"]
 H -->|Yes| J["Recheck destination and policy"]
```

Exclude keys, passwords, tokens, environment variables, prompts, chats, source code, personal files, screenshots and raw dumps by default. Filter before persistence and again on export. Use bundle-local pseudonyms, recheck access and bind consent to destination and exact reviewed bytes. Encrypt sensitive approved archives, minimize retention and record access. A team Supervisor sees only shared operational signals. Local Only forbids external diagnostic delivery and cloud analysis. Fail closed on scan failure. Never upload a report to GitHub automatically. See [sensitive data handling](https://opentelemetry.io/docs/security/handling-sensitive-data/).

The [bundle simulator](visuals/README.md#try-the-reliability-examples) starts with versions, system summary, metrics, sanitized errors and health. Traces, sanitized crash report and reviewed non-sensitive settings require separate selection. No real collection or sharing occurs.

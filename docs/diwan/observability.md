# Observability and component health

[Infrastructure operations](infrastructure-intelligence.md) · Correlate service signals and capacity across deployments.

[Project delivery](devops-recovery.md) · Verify customer recovery and protect newer writes.

[ADR-0043](../adr/0043-observability.md) · [Telemetry](telemetry.md) · [Self-healing](self-healing.md) · [Operations](reliability-operations.md) · [Evidence](reliability-benchmarks.md)

## Starting point at 43a79da

| Beta evidence | Boundaries to preserve and extend |
|---|---|
| [HTTP health](../../node/internal/api/health.go) | GET or HEAD on `/v1/health` returns 200 when the database migration check passes and 503 otherwise. This alone cannot certify project progress or UI responsiveness |
| [Supervisor](../../node/internal/supervisor/supervisor.go) and [status](../../node/internal/supervisor/status.go) | Defaults include checks every 5 s, unhealthy after 3 failures, 3 s check timeout, 120 s start timeout, exponential delays from 1 to 30 s and a limit of 5 restarts per service in 5 minutes |
| [Rotating log](../../node/internal/supervisor/log.go) | Default 10 MiB per file and three prior files. Synchronous writes can drop lines on disk failure. Keep mandatory audit independent and make diagnostic loss visible |
| [Resource operations](resource-operations.md), [network observability](network-operations.md) and [extension operations](extension-operations.md) | Reuse anomaly detection, Performance Time Machine, Connection Flight Recorder and extension health evidence. These are design contracts. Avoid duplicate probes, recordings or recovery owners |

## Logical ownership

```mermaid
flowchart TD
 A["UI, services and runners"] --> B["Telemetry engine"]
 B --> C["Local filtering and quotas"]
 C --> H["Health engine"]
 C --> D["Diagnostics engine"]
 C --> N["Anomaly detection"]
 H --> I["Incident engine"]
 N --> I
 D --> R["Root cause analysis"]
 I --> R
 I --> S["Reliability engine and SLOs"]
 R --> P["Recovery engine"]
 P --> T{"Policy and evidence"}
 T -->|Eligible| X["Self-healing executor"]
 T -->|Restricted| U["Operator review"]
 D --> E["Diagnostic export with consent"]
```

These ten responsibilities live behind Rust interfaces. Share scheduling, scoped storage and policy. Telemetry owns ingestion. Health evaluates freshness. Diagnostics captures bounded evidence. Anomaly detection compares cohorts. Incidents group impact. Analysis ranks explanations. Reliability tracks service objectives. Recovery plans and budgets attempts. Self-healing executes permitted actions. Export prepares reviewed reports. Neither a model nor a renderer owns these loops.

## Twelve observation domains

| Domain | Required signals |
|---|---|
| Application | Cold and warm startup, input latency, crashes |
| UI rendering | Frame distribution, dropped frames, GPU memory, retained views |
| System resources | CPU, memory, disk, GPU, battery, process tree |
| Agent runtime | Progress, waiting reason, failures, orphaned work |
| Supervisor | Decisions, retries, repair outcomes and cost |
| AI providers | Tokens, latency, quotas, price coverage |
| Database | Query latency, pool saturation, locks and wait age |
| Storage | Growth, remaining space, I/O and maintenance |
| Network | RTT, throughput, reconnects and oldest queued item |
| Tools and MCP | Calls, failure class, deadline and resource use |
| Skills and plugins | Version, activation, crashes and retained allocations |
| Security | Scoped denials, access attempts and isolation decisions |

Monitor the observer separately. Count lost measurements, queue pressure, capture age, exporter backlog, collection cost and overdue probes. A failed observer yields Unknown or reduced coverage. Never recursively emit a log per dropped log.

## Health contract

Every engine, module, service, extension, widget and agent declares an owner, expected lifecycle, dependencies, supported checks, evidence freshness, progress criteria, resource ceilings, release method, failure modes and recovery policy. Unknown or unsupported signals stay explicit. Independent host evidence outweighs unverified plugin claims.

```yaml
component_id: diwan.gitlab.connector
component_type: plugin
version: 1.3.0
lifecycle: active
health: degraded
availability: limited
trust: approved
checks:
  liveness: healthy
  readiness: healthy
  progress: delayed
  dependencies: degraded
metrics:
  latency_p95_ms: 850
  error_rate_percent: 4.2
  memory_mib: 48
  queue_depth: 12
recovery:
  automatic: true
  max_attempts: 3
  cooldown_seconds: 60
last_successful_check: 2026-12-29T10:30:00Z
```

The example is synthetic. Keep lifecycle, health, availability and trust independent. A busy healthy worker may have zero slots. A revoked but responsive component must be quarantined. Liveness checks process responsiveness without requiring optional dependencies. Readiness checks admission for the requested work. Progress checks deadlines for the current phase. Dependency checks identify upstream impairment. Never wake a sleeping service merely to probe it.

| Display state | Interpretation |
|---|---|
| Disabled / Dormant / Sleeping | Explicitly off / installed without demand / released for conservation |
| Starting / Healthy | Initializing within deadline / passing applicable checks |
| Degraded / Blocked | Reduced service / known wait for permission, resource or dependency |
| Unresponsive / Unhealthy | No timely response / evidence violates health criteria |
| Recovering / Failed | Repair in progress / allowance exhausted or definitive failure |
| Quarantined / Unknown | Isolated by policy / insufficient recent evidence |

![System health dashboard](visuals/obs-health.svg)

Marsad exposes authorized fleet summaries and bounded drill-down. The example shows 26 days 14 hours of uptime, 124 healthy and four blocked agents, two incidents recovering and one waiting. Sleeping Neo4j is expected without demand. Show age, coverage and reason in text in Arabic and English. Majlis receives actionable summaries. A closed window releases subscriptions while service monitoring continues.

## Independent supervision

![Restart ownership](visuals/obs-watch.svg)

Use launchd on macOS, systemd where available on Linux and Service Control Manager on Windows. Nominate one restart owner per component. The OS manages the optional minimal external Rust watchdog. It checks Core liveness without AI or a database, preserves minimal crash evidence, enforces restart limits and can select a permitted known-good configuration. Personal Lite can use OS supervision directly. Core manages service recovery and project Supervisor health. The AI Supervisor coordinates projects. Never let multiple layers independently restart one process. Persist attempt budgets across process restarts and test an unavailable watchdog.

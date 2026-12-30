# Infrastructure intelligence, servers, Kubernetes, cloud and operations

[ADR-0053](../adr/0053-infrastructure.md) · FR-464–483 · Community target · [Illustrated guide and offline lab](visuals/README.md#try-the-infrastructure-examples)

## A night without a deployment

At morning handover, Posta is serving users normally. At 02:10 disk growth suggested 36 hours to full. A previously approved temporary-file policy reclaimed 18 GB and the independent check confirmed free space and mail health. A rising memory baseline opened a reproduction task. A certificate expires in twelve days and renewal awaits approval. Each statement links to a timestamp, resource generation, evidence and owner. This is a synthetic briefing.

![Continuous operations](visuals/inf-cycle.svg)

Use event-driven Rust modules in the central service or personal installation. Load provider SDKs and collectors only for active bindings. No model, graph process or cloud session on the startup path. Continuous operations require an available authorized host. If the supervisor goes offline, checkpoint observations and surface the gap. Only explicitly delegated local steps with valid authority may continue.

The resource manager budgets Diwan and agent hosts. Execution environments isolate tasks. Delivery owns promotion and rollback. Observability collects signals. Infrastructure correlates managed resources outside and across releases. Knowledge projects relationships. The supervisor prioritizes work and delegates to eligible runners. Policy and audit remain independent. One machine may have several roles without a shared grant.

## Twenty-four modules

| Responsibility | Contract |
|---|---|
| Infrastructure Manager | Own lifecycle, quotas and cancellation per organization |
| Provider Manager | Load negotiated adapters on demand |
| Connection Manager | Bind identity, expiry and reconnect state |
| Inventory Manager | Commit authorized snapshot deltas and cursors |
| Resource Identity Manager | Resolve provider scope and incarnation |
| Topology Engine | Project time-bounded relationships |
| Server Manager | Normalize host health without exposing personal data |
| Kubernetes Manager | Share authorized watches and track controller ownership |
| Cloud Manager | Map accounts, regions, quotas and billing scopes |
| Network Manager | Relate declared routes, DNS and certificates |
| Storage Manager | Track volumes, headroom and retention obligations |
| Database Operations | Assess replication, saturation and restore evidence |
| Health Evaluator | Combine freshness, customer signals and component status |
| Capacity Planner | Test placement, redundancy and quota constraints |
| Forecasting Engine | Estimate threshold crossings and uncertainty |
| Anomaly Detector | Compare seasonal baselines and recent changes |
| Operations Planner | Produce scoped alternatives and stop conditions |
| Runbook Engine | Execute approved steps via existing effect ledger |
| Maintenance Manager | Reserve change windows and coordinate drains |
| FinOps Engine | Reconcile bills with usage and potential savings |
| Dependency Analyzer | Bound affected services and identify unknown paths |
| Compliance Manager | Report deviations against versioned policies |
| Incident Coordinator | Group symptoms and assign incident tasks |
| Evidence Collector | Reference redacted observations and verification receipts |

## Contracts

[Inventory and graph](infrastructure-inventory.md) · [Platforms](infrastructure-platforms.md) · [Predictions and reliability](infrastructure-intelligence.md) · [Authority](infrastructure-authority.md) · [Operations Center](infrastructure-operations.md) · [Registry](infrastructure-registry.md) · [Benchmarks](infrastructure-benchmarks.md)

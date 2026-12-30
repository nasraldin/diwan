# Infrastructure Center and operating profiles

[Workflow automation](workflow-scheduling.md) · Use fenced occurrences for maintenance windows.

[Infrastructure](infrastructure.md) · [Permissions](infrastructure-authority.md) · [Offline examples](visuals/README.md#try-the-infrastructure-examples)

![Portfolio](visuals/inf-center.svg)

All layouts including Majlis consume one authorized projection. Show health, coverage, predictions, pending approvals, cost period, active operations and incident history. Use indexed filters, virtualized rows, bounded graph neighborhoods, visible-only updates and cursor-based history. Release subscriptions on navigation. Cross-project totals require independent authority.

## Six infrastructure profiles

| Profile | Collection policy |
|---|---|
| Lightweight | Local summaries, minimal retention and manual detail |
| Adaptive | Default. Tune cadence by activity, severity and resource budget |
| Homelab | Respect sleeping devices, battery and intermittent links |
| Kubernetes | Prefer shared watches and namespace-level rollups |
| Multi-Cloud | Partition by account, region and provider quotas |
| Mission Critical | Reserve independent verification, redundancy and escalation capacity |

`infrastructure.profile=adaptive` is independent of deployment, performance and authority. Suggested fallback intervals are 5–10 seconds for critical, 15–30 seconds for production, 60 seconds for normal, 2–5 minutes for development and 10–30 minutes for idle. Sleeping resources wait for a signal. Prefer push, jitter retries, cap cardinality and queue size, expose drops and slow collection under pressure. Keep bounded summaries and references to optional time-series backends and object storage. Do not copy every metric or log into project history.

## Twelve capabilities

| ID | Feature | Acceptance check |
|---|---|---|
| INF-X1 | Living Infrastructure Map | Reflect a changed dependency without leaking hidden paths |
| INF-X2 | Infrastructure Time Machine | Compare two authorized snapshots under current membership |
| INF-X3 | Predictive Failure Intelligence | Report uncertainty and suppress stale forecasts |
| INF-X4 | Blast Radius Simulator | Deduplicate users and withhold incomplete impact |
| INF-X5 | Autonomous Runbooks | Stop after revocation or an exhausted retry budget |
| INF-X6 | Infrastructure Digital Twin | Replay synthetic load with no live effects |
| INF-X7 | Intelligent FinOps | Reconcile shared cost and verify savings after changes |
| INF-X8 | Smart Maintenance Planner | Avoid overlapping drains and recheck capacity before each batch |
| INF-X9 | Root Cause Intelligence | Rank evidence and counterexamples separately from confirmed cause |
| INF-X10 | Infrastructure Compliance | Show policy version, drift, exception owner and expiry |
| INF-X11 | SLO & Error Budget Manager | Distinguish time and request windows and gate releases |
| INF-X12 | Autonomous Operations Briefing | Link overnight interventions, unresolved risks and owners to receipts |

![Maintenance window](visuals/inf-maintenance.svg)

Bind maintenance to a timezone, freeze calendar, change owner and recovery deadline. Reserve capacity across projects, drain one approved batch, verify readiness and service indicators, then release the reservation. Stop on a missed window or reduced redundancy. Escalate to the incident owner and reschedule remaining work.

## Proposed CLI

Use the same scoped read and proposal contracts from UI, CLI and supervisor. Every command below is a target. A plan cannot apply changes.

```text
diwan infra list
diwan infra overview
diwan infra inventory
diwan infra health
diwan infra topology
diwan infra drift
diwan infra impact resource-01
diwan infra forecast resource-01
diwan server list
diwan server inspect server-01
diwan server health server-01
diwan server metrics server-01
diwan cluster list
diwan cluster inspect production
diwan cluster health production
diwan cluster capacity production
diwan cloud accounts
diwan cloud resources
diwan cloud costs
diwan cloud forecast
diwan runbook list
diwan runbook inspect storage-maintenance
diwan runbook plan storage-maintenance
diwan maintenance list
diwan maintenance calendar
diwan slo list
diwan slo status posta-api
diwan slo budget posta-api
diwan incident list
diwan incident inspect INC-2048
```

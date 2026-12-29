# Reliability operations and operator features

[ADR-0043](../adr/0043-observability.md) · [Playbooks](self-healing.md) · [Diagnostic profiles](telemetry.md) · [Interactive examples](visuals/README.md#try-the-reliability-examples)

## Ten features

| ID | Feature | Operator acceptance example |
|---|---|---|
| OBS-X1 | System Health Center | Show last healthy time, scope and freshness. Distinguish sleeping Neo4j from an unavailable required dependency |
| OBS-X2 | AI Diagnostic Assistant | Answer a permitted Arabic or English question about slowdown with evidence and uncertainty. Preserve deterministic diagnosis when AI is unavailable |
| OBS-X3 | Incident Time Machine | Reconstruct metrics, versions, process and connection state at the incident. Replay zero external effects |
| OBS-X4 | Memory Leak Hunter | Compare matched post-idle windows and identify a retaining owner before escalating profiling |
| OBS-X5 | Automatic Recovery Center | Preview revision, rights, cost, attempts, stop control and verification outcome. Prevent concurrent repairs |
| OBS-X6 | Dependency Health Map | Show authorized dependencies and impact without exposing other projects. Degrade gracefully without Neo4j |
| OBS-X7 | Reliability Lab | Reproduce isolated failures, test repairs and verify no live credentials, production effects or leftover resources |
| OBS-X8 | Privacy-safe Diagnostic Bundle | Preview a sanitized report offline. Block secret fixtures and require separate release consent |
| OBS-X9 | Predictive Failure Detection | Estimate disk or memory exhaustion with sample coverage and confidence. Abstain on insufficient evidence |
| OBS-X10 | Reliability Knowledge Base | Retrieve a versioned solution, show success denominator and expiry, and reject incompatible reuse |

## Incidents and alerts

| Severity | Example | Response |
|---|---|---|
| SEV-1 | Active compromise or data-loss risk | Immediate containment and human escalation |
| SEV-2 | Essential service down | Urgent recovery and notification |
| SEV-3 | Project performance degraded | Bounded repair and impact-based notice |
| SEV-4 | Isolated extension issue | Local repair and grouped report |
| SEV-5 | Improvement opportunity | Periodic review |

Fingerprint by permitted scope, dependency, symptom and revision. Group repeats within a bounded window. Escalate on increased severity, scope or missed deadline. Never silence urgent safety events. Record incident ID, estimated impact start, detection, scope, allowed devices and projects, evidence, hypotheses, actions, cost, verification, downtime, follow-up owner and reviewed learning. Use UTC with localized display. Track open, acknowledged, mitigating, verifying, resolved and reopened transitions.

![Incident timeline](visuals/obs-incident.svg)

INC-00241 is a synthetic SEV-3 regression affecting 12 tasks. The trace shows eight seconds to detection and 42 seconds from detection to recovery. Verify trusted rollback, improvement against a matched workload and continued progress before closing. Keep credential expiry as a separate example from this version regression.

## SLOs and budgets

Follow [SRE monitoring principles](https://sre.google/sre-book/monitoring-distributed-systems/) for latency, traffic, errors and saturation. Add work progress, evidence integrity and recovery. The following targets require calibration. For each cohort publish window, denominator, sample count, exclusions, missing observations and dependency impact. Record end-to-end user impact alongside internal measurements. Never silently exclude provider outages.

| Indicator | Proposed target and method |
|---|---|
| Central API availability | HA 99.95%, Single Node 99.9%. Measure good service time over eligible time with representative authenticated probes |
| Acknowledged durable event loss | Zero. Reconcile committed IDs after faults |
| Unauthorized recovery actions | Zero. Compare dispatch with effective policy and receipts |
| Critical incident detection | p95 below 10 s from known onset to detection |
| Local service failure detection | p95 below 20 s from injected failure to confirmed failure |
| Recoverable component restoration | p95 below 60 s from detection to verified readiness and progress |
| UI input responsiveness | p95 below 50 ms from input to visible frame |
| Eligible automatic recovery | At least 95% independently verified stable recoveries over all preclassified eligible incidents including exhausted attempts |
| Diagnostic secret exposure | Zero in capture, storage and authorized exports |
| False positive critical alerts | Below 2% of adjudicated critical alerts. Publish unreviewed count and missed incidents separately |

A zero denominator yields insufficient data. For a time-based objective multiply eligible minutes by one minus the target fraction. At 99.95% over 30 days this allows 21.6 minutes. Eight minutes consume 37.04%, leaving 13.6. Count overlapping outage intervals once. Monitor short and long windows. If the budget is exhausted, halt expansion of the implicated release and allow policy-approved fixes. Integrity gates are absolute.

## Operating cost

![Illustrative monthly operating cost](visuals/obs-cost.svg)

Reconcile with [AI accounting](ai-economics.md) by canonical charge ID. Track inference, servers, isolated environments, storage and backup, transfers, telemetry collection and export. Attribute failed remediation and repeated work as subsets of existing charges to prevent double counting. Split measured, estimated and unknown amounts. In the example, $5 of $260 is 1.92% for observation.

## Planned CLI

Preserve the canonical `diwan` executable. The following is a target command inventory. Verify actual availability before documenting commands as shipped. Support scoped, redacted structured output even when the renderer cannot start. Keep status, inspection, dry-run and planning side-effect free. A repair revalidates plan digest, rights, budgets and current state. Export never implies sending.

```sh
diwan status
diwan health
diwan health --all
diwan health --watch
diwan doctor
diwan doctor --explain
diwan doctor --fix
diwan doctor --dry-run
diwan diagnostics collect
diwan diagnostics inspect
diwan diagnostics export
diwan diagnostics profile --duration 60s
diwan diagnostics memory
diwan diagnostics resources
diwan diagnostics subscriptions
diwan metrics
diwan metrics watch
diwan metrics export
diwan logs
diwan logs follow
diwan logs search
diwan traces list
diwan traces inspect
diwan incidents list
diwan incidents inspect
diwan incidents resolve
diwan recovery status
diwan recovery plan
diwan recovery apply
diwan safe-mode
diwan benchmark
diwan benchmark baseline
diwan benchmark run
diwan benchmark compare
```

Example doctor report with healthy Core, database, storage, network, agent runtime and policy, a memory retention warning and a plugin compatibility issue. Show two findings, one eligible repair, and direct the operator to `diwan doctor --dry-run`. Never mark an incident resolved solely because a command returned success.

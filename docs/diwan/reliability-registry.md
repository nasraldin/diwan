# Reliability registry

[ADR-0043](../adr/0043-observability.md) · [Catalogue](registries.md) · FR-281

Eight groups of six logical views. Each heading names its accountable owner. Join existing component, resource, network, grant, incident, effect, storage and charge records by scoped ID and revision. Bind provenance, allowed readers, freshness, retention and deletion policy to each projection. A view cannot create permissions, a new restart owner or an independent copy of personal evidence.


## Observability governance / Platform

| ID | View | Record and acceptance check |
|---|---|---|
| OBS-01 | Observable Component | Owner and lifecycle · Refuse missing cleanup contract |
| OBS-02 | Telemetry Signal | Source and unit · Mark unsupported data unknown |
| OBS-03 | Telemetry Schema | Versioned fields · Reject unexpected private payload |
| OBS-04 | Instrumentation | Probe ownership · Remove hooks after unload |
| OBS-05 | Observability Profile | Six modes · Restore Adaptive on capture expiry |
| OBS-06 | Telemetry Policy | Consent and scope · Enforce Local Only |

## Metrics and performance / Resource manager

| ID | View | Record and acceptance check |
|---|---|---|
| OBS-07 | Metric Definition | Unit and distribution · Reject unit mismatch |
| OBS-08 | Metric Aggregation | Rollup window · Preserve sample count |
| OBS-09 | Performance Baseline | Pinned cohort · Reject unmatched comparisons |
| OBS-10 | Performance Regression | Absolute and relative gates · Detect frame drift |
| OBS-11 | Resource Drift | Retained allocations · Distinguish warm cache |
| OBS-12 | Metric Cardinality | Series budget · Reject IDs as labels |

## Logging and tracing / Telemetry

| ID | View | Record and acceptance check |
|---|---|---|
| OBS-13 | Log Definition | Allowed structured fields · Drop secrets before storage |
| OBS-14 | Log Category | Class and retention · Expire debug separately |
| OBS-15 | Trace Definition | Operation correlation · Link separate attempts |
| OBS-16 | Span Definition | Parent and duration · Avoid double counting |
| OBS-17 | Sampling Policy | Coverage and expiry · Limit affected scope |
| OBS-18 | Flight Recorder | Ring ownership · Bound simultaneous captures |

## Health and reliability / Reliability

| ID | View | Record and acceptance check |
|---|---|---|
| OBS-19 | Health Check | Deadline and freshness · Never wake dormant services |
| OBS-20 | Component Health | Independent status axes · Reject stale claims |
| OBS-21 | Dependency Health | Upstream status · Locate impaired dependency |
| OBS-22 | Service Level Indicator | Measurement and denominator · Expose missing samples |
| OBS-23 | Service Level Objective | Target and window · Separate HA and single node |
| OBS-24 | Error Budget | Remaining allowance · Deduplicate outage intervals |

## Diagnostics / Diagnostics

| ID | View | Record and acceptance check |
|---|---|---|
| OBS-25 | Diagnostic Check | Scoped procedure · Prove dry-run safety |
| OBS-26 | Diagnostic Evidence | Source and visibility · Hide unrelated logs |
| OBS-27 | Anomaly Definition | Threshold and cohort · Exclude ordinary long builds |
| OBS-28 | Root Cause Analysis | Ranked hypotheses · Record counterevidence |
| OBS-29 | Dependency Correlation | Authorized edges · Degrade without graph |
| OBS-30 | Diagnostic Bundle | Reviewed manifest · Reject changed export bytes |

## Incidents and alerts / Operations

| ID | View | Record and acceptance check |
|---|---|---|
| OBS-31 | Incident | Scope and owner · Reopen on relapse |
| OBS-32 | Incident Severity | Five levels · Escalate increased impact |
| OBS-33 | Incident Timeline | Ordered transitions · Handle clock skew |
| OBS-34 | Alert Rule | Predicate and timeout · Test critical detection |
| OBS-35 | Alert Deduplication | Fingerprint window · Group related alerts |
| OBS-36 | Incident Escalation | Contact and deadline · Preserve urgent notice |

## Recovery and self-healing / Recovery

| ID | View | Record and acceptance check |
|---|---|---|
| OBS-37 | Recovery Playbook | Revision and compatibility · Reject unreviewed action |
| OBS-38 | Recovery Action | Expected effects · Refuse extra privilege |
| OBS-39 | Recovery Attempt | Persistent allowance · Survive restart |
| OBS-40 | Recovery Verification | Progress and stability · Reject false recovery |
| OBS-41 | Quarantine | Revocation reference · Require separate trust review |
| OBS-42 | Safe Mode | Seven entry paths · Restore Majlis independently |

## Operations and learning / Engineering

| ID | View | Record and acceptance check |
|---|---|---|
| OBS-43 | Telemetry Retention | Byte and time limits · Apply earlier expiry |
| OBS-44 | Telemetry Export | Destination and grant · Reject unsolicited upload |
| OBS-45 | Observability Cost | Canonical charge · Avoid retry double billing |
| OBS-46 | Reliability Knowledge | Version and confidence · Reject expired fix |
| OBS-47 | Observability Benchmark | Revision and fixture · Reproduce matched comparison |
| OBS-48 | Observability Health | Drop and backlog counters · Expose collector failure |

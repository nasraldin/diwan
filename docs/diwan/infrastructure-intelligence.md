# Forecasting, service reliability and FinOps

[Infrastructure](infrastructure.md) · [Try the calculations](visuals/README.md#try-the-infrastructure-examples)

## Decision evidence

1. Deterministic Rust checks enforce constraints and expiry even without AI.
2. Robust statistics compare equivalent traffic, time of week and resource generations.
3. Time series estimate horizon, range and uncertainty. Backtest on held-out windows and track false alarms, lead time and missed incidents by workload.
4. An optional budgeted model explains sanitized evidence and alternatives. It cannot convert a prediction into permission.

Suppress estimates on insufficient samples, gaps, clock skew or a changed regime. Display sample age, confidence, seasonal baseline and counterevidence. Rank recent changes and common dependencies as hypotheses. Seek an independent check before attributing cause.

## Twelve forecasts

| Risk | Leading evidence | Next check |
|---|---|---|
| Disk exhaustion | Net growth and free inodes | Retention and time to threshold |
| Memory leak | Rising post-GC floor | Matched-load reproduction |
| CPU saturation | Run queue and throttling | Burst versus sustained load |
| Database saturation | Pool wait, locks and lag | Query latency and replica capacity |
| Queue backlog | Arrival minus completion rate | Oldest item and drain time |
| Certificate expiry | Served validity interval | Renewal owner and lead time |
| Backup failure | Missed runs and growing duration | Latest verified recovery point |
| API rate limit | Remaining quota and reset | Projected demand through reset |
| Kubernetes capacity | Unschedulable requests | Placement after one failure |
| Cloud budget overrun | Committed and forecast usage | Billing lag and reservation coverage |
| Hardware degradation | Thermal and device health trends | Independent sensor reading |
| Service degradation | Latency tail and error burn | Customer journeys across regions |

![Storage forecast](visuals/inf-disk.svg)

At 82% of 500 GB with stable growth of 4 GB/h, the 95% threshold is 16.25 hours away and full capacity 22.5 hours away. Compute max(0, capacity × (threshold − used fraction)) divided by positive growth. Report already reached separately from zero or negative growth. This linear scenario is independent of the overnight briefing.

## SLO and error budgets

Posta examples target API and authentication availability of 99.95%, mail and attachments 99.9%, search p95 below 200 ms and sync delay under 30 seconds. Define eligible events, good events, window, exclusions and missing-sample handling per SLI. A percentile alone cannot determine failed-event counts.

![Service budget](visuals/inf-slo.svg)

For time-based availability multiply eligible minutes by (1 − objective). At 30 days and 99.95%, 21.6 minutes are available. After 14 minutes, 7.6 remain. For request-based budgets use eligible requests and observed failures instead. Compare short and long [burn windows](https://sre.google/workbook/alerting-on-slos/) against the allowed bad fraction. At low volume require adequate samples or supplemental probes. Missing data stays unknown. Sustained rapid burn pauses discretionary releases, increases QA scrutiny and prioritizes reliability and capacity review. Keep authorized incident recovery available.

## Cost attribution and simulation

Reconcile invoice period, currency, commitments, credits and metered usage per account. Allocate shared costs once with versioned weights and an explicit unallocated remainder. Display actual, estimated, forecast and realized savings separately. Alert on anomalies and predicted budget crossings. Reserve worst-case incremental cost atomically before execution and settle against receipts.

![Monthly opportunity](visuals/inf-cost.svg)

Review rightsizing, idle and orphaned resources, storage tiers, nonproduction schedules, Kubernetes requests, reserved and spot capacity, network egress and log retention. Require ownership, disruption tolerance and durability checks. A savings estimate never permits deletion. The illustrative monthly total falls from $2,480 to $1,804, a potential $676 per month or $8,112 annualized before transition costs.

![Capacity model](visuals/inf-capacity.svg)

CPU-only lower bound is ceil(demand / (allocatable cores × utilization target)) + spare nodes. At 30 cores, 8 per node, 70% and one spare this gives seven nodes versus ten at $120 each, potentially $360/month. Check RAM, disk, zones, quotas, placement, failure domains, PDBs and latency before accepting.

Run a digital twin against an isolated versioned snapshot with synthetic load and no live credentials or write channels. At constant demand ten nodes at 48% imply six at 80%, five at 96% and six at 104% with 30% more traffic. Values above 100% represent unmet demand. Compare against observed history, publish assumptions and invalidate the model when inputs change. A simulation cannot certify safe placement.

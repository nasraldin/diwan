# Scheduling and missed occurrences

[Workflow Engine](workflows.md) · [Schedule simulator](visuals/README.md#try-the-workflow-examples)

## Twelve schedule types

| Rule | Meaning |
|---|---|
| One-time | A specific instant or resolved local time |
| Fixed interval | Every 15 minutes from a fixed anchor |
| Fixed delay | 15 minutes after the last completion |
| Cron | Validated expression with an explicit dialect and timezone |
| Calendar | Last working day of the month |
| Business hours | Organization working days and hours |
| Time window | Only between 01:00 and 05:00 local time |
| Dependency based | After a verified prerequisite |
| Resource aware | When an authorized device has capacity |
| Cost aware | Within an eligible cost window |
| Deadline based | Reserve enough lead time before delivery |
| Adaptive | Choose among allowed windows using measured load |

Store original wall time, IANA zone, calendar version, rule revision, resolved UTC occurrence and timezone database version. Preview future dates including organization holidays, exclusions and country-specific weekends. Explicitly choose skip or move forward for nonexistent spring times and first, second or both for repeated fall times. Persist the chosen fold. Recompute unclaimed future dates after rule updates and review material changes. Preserve already claimed occurrence identities.

Use a durable due-time index and bounded batches. A fenced leader or partition owner claims due work with a uniqueness constraint on schedule and logical occurrence. Atomically persist claim, dispatch intent and next due cursor. A late leader cannot dispatch with an expired generation. Use authoritative time for persisted deadlines and monotonic elapsed time for local sleeps. Reconcile after clock jumps. A restart time never becomes a new scheduled identity.

## Six overlap policies

![Overlap](visuals/wf-overlap.svg)

| Policy | Behavior while another run owns the concurrency key |
|---|---|
| Skip | Record a skipped occurrence and reason |
| Queue One | Retain one pending occurrence for equivalent coalescible work |
| Queue All | Bound the FIFO backlog and expose overflow |
| Allow Parallel | Bound concurrent independent operations |
| Cancel Previous | Request cancellation and record the superseding intent |
| Replace After Safe Stop | Wait for verified quiescence and settled effects before starting the replacement |

Scope queue coalescing by tenant and workflow. Separately acquire a fenced write lease on the canonical protected target across all definitions, manual runs and agents. For example, two definitions deploying to the same tenant, environment and route must contend for one lease. Never include a workflow ID in that target identity. Default writes to Queue One. Coalesce equivalent refreshes only. Distinct invoices need separate keys or a bounded durable queue. Do not discard distinct obligations. Cancellation cannot authorize overlapping conflicting writes. Hold the successor if a prior effect remains unknown.

## Catch-up after outage

Choose skip, one consolidated recovery or bounded backfill. Enumerate actual eligible occurrences from the last committed cursor, enforce a lookback window and cap, then apply overlap, deadlines, approval freshness, budget and capacity. Keep skipped, coalesced and excess counts visible. Spread backlog starts to avoid a thundering herd. Never infer permission from missed time.

For three ordinary days at 08:00 Dubai there are three missed daily slots. One catch-up proposes one run. Hourly scheduling gives 72 missed slots and at most 20 candidates under the lab's example cap. Actual scheduling uses calendar transitions. Fixed delay depends on completion and cannot infer missed starts from elapsed time alone.

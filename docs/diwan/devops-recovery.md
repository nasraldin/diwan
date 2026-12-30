# Rollout health, incident response and recovery

[Infrastructure operations](infrastructure-intelligence.md) · Correlate service signals and capacity across deployments.

[Delivery Engine](devops.md) · FR-454–458 · [Authority](devops-authority.md)

## Ten deployment strategies

| Strategy | Selection and limits |
|---|---|
| Recreate | Explicit downtime allowance and restart proof |
| Rolling Update | Mixed-version compatibility, surge and minimum healthy capacity |
| Blue-Green | Verify parallel environment, switch route, retain previous capacity |
| Canary | Representative traffic, qualified routing and a stable control cohort |
| Progressive Delivery | Gate each increase by health, exposure and approval |
| Feature Flags | Scope audience and validate both code paths |
| Shadow Deployment | Isolate mirrored requests, redact data and suppress all real writes, mail and payments |
| Ring Deployment | Promote through named user or device groups |
| Regional Rollout | Limit regional blast radius, verify replication and residency |
| In-Place Update | Qualified host, verified backup and explicit interruption plan |

![Blue and green route](visuals/cd-blue.svg)

Prefer canary for sensitive services with sufficient volume and safe routing. An illustrative ladder is 1%, 5%, 10%, 25%, 50%, 100%. A plan may start at 5%. Pin step size, dwell, sample size, maximum exposure, cohort assignment and abort policy. Check effective routing, long-lived sessions and background consumers separately. Traffic shares cannot bound independent queue processing. At 100% retain a verified comparison strategy and observe for the approved period before retiring old capacity.

## Seven health layers

| Layer | Signals |
|---|---|
| Infrastructure | CPU, RAM, disk, network |
| Runtime | Restarts, OOM, process state |
| Application | Readiness, exceptions and probes |
| API | Error rate, latency and timeouts |
| Dependencies | Database, cache and queue health |
| Business | Login, message delivery and synchronization |
| User experience | Frame latency, crashes and journey completion |

![Healthy infrastructure with real delivery failures](visuals/cd-health.svg)

Use safe synthetic transactions and dedicated accounts. Check source identity, timestamps, freshness, missing series and denominator. Compare equivalent regions, clients and cohorts in the same interval against stable and historical baselines. Require sufficient requests, multiple observation windows and sustained evidence. Separate a shared outage from a candidate-specific regression. For low volume extend observation or request qualified alternatives. On missing monitoring mark Unknown, withhold promotion and use only authorized containment. Never promote on absent data.

Illustration only. At 10% exposure, 5,000 requests show 3.8% errors versus 0.2% stable and p95 420 ms versus 180 ms. CPU 48% and memory 1.2 GiB remain within budget. The lab uses an inclusive 2% error or 350 ms latency threshold and at least 1,000 observations. Define actual service-specific SLOs, severe incident triggers, sample policy and windows before deployment.

```mermaid
flowchart TD
 A[Degradation signal] --> B[Withhold next step]
 B --> C{Outcome known?}
 C -->|No| D[Reconcile provider state]
 C -->|Yes| E{Reliable sustained evidence?}
 E -->|No| F[Observe or investigate]
 E -->|Yes| G{Safe compatible target?}
 G -->|No| H[Contain and plan repair]
 G -->|Yes| I{Current authorization?}
 I -->|No| J[Request approval]
 I -->|Yes| K[Execute bounded recovery]
 K --> L{Recovery verified?}
 L -->|Yes| M[Monitor recovered service]
 L -->|No| N[Incident and escalation]
```

## Ten recovery types

| Type | Evidence before declaring recovery |
|---|---|
| Traffic Rollback | Route restored, sessions drained and capacity healthy |
| Application Rollback | Known-good digest running against compatible data |
| Configuration Rollback | Effective settings and current secret bindings verified |
| Feature Rollback | Correct audience disabled and side effects checked |
| Infrastructure Rollback | Approved compensating plan applied and actual state reconciled |
| Database Recovery | Separately authorized restore or repair with consistency and write reconciliation |
| Release Rollback | Distribution halted or channel corrected, remaining installed exposure recorded |
| Regional Rollback | One region restored without violating replication constraints |
| Component Rollback | Dependent contracts still compatible |
| Forward Recovery | New fix independently verified and promoted under fresh approval |

Check target health, spare capacity, artifact retention, schema, grants and [writer authority](devops-authority.md) again. The default automatic plan permits one attempt. A failed or uncertain recovery opens an incident and prohibits oscillation. Only separately approved finite multi-step plans may continue after a confirmed outcome. Never assume rollback undoes messages, payments or other external effects.

## Six migration classes

| Class | Required treatment |
|---|---|
| Additive | Verify locks, capacity and authorization before automatic execution |
| Backward Compatible | Test mixed-version reads and writes in both directions |
| Data Transformation | Representative rehearsal, consistency checks and compensation plan |
| Destructive | Explicit approval and verified preservation |
| Irreversible | Human review and validated forward repair |
| Large Data Migration | Resumable batches, pressure limits and progress receipts |

![Expand, migrate and contract](visuals/cd-schema.svg)

Add `primary_email` beside `email_address`. During migration maintain compatible writes, backfill resumably, reconcile concurrent updates and validate counts and values. Remove the old column only after the recovery window closes, consumers are proven retired and the new recovery floor is approved. Block an older incompatible binary after contraction. Retire superseded code promptly. Pre-release breaking changes remain possible under the actual data policy.

A pre-deploy backup cannot protect subsequent writes by itself. Verify [recovery objectives](recovery-profiles.md), point-in-time availability, restore rehearsal, data loss estimate, reconciliation and separate authorization. Never overwrite newer production writes as a side effect of a code rollback.

## Incident exercise

![Posta incident timeline](visuals/cd-incident.svg)

INC-2048 begins at 02:00 with 5%, grows to 10% at 02:05 and detects 3.8% errors at 02:08. Freeze at 02:09, independently verify authorization and compatibility at 02:10, confirm traffic restored at 02:11, verify business and service recovery at 02:16 and assign investigation at 02:18. Link release, changes, incident severity, affected cohorts, metrics, logs, actor, receipts and outstanding liabilities. Track service recovery separately from root cause closure.

Assign scoped diff and log analysis, reproduce in isolation, preserve a failing regression case, repair, then request independent review and a fresh promotion. Share sanitized lessons in [organizational memory](memory.md) only within authorized visibility. Escalate including the last confirmed state, uncertainty, cost and next safe options.

# Operations authority and bounded recovery

[Infrastructure](infrastructure.md) · [Delivery authority](devops-authority.md) · [Interactive refusal cases](visuals/README.md#try-the-infrastructure-examples)

## Six operating modes

| Mode | Maximum behavior |
|---|---|
| O0 Observe Only | Default. Read allowed signals and display recorded status |
| O1 Diagnose | Run authorized non-mutating checks |
| O2 Recommend | Prepare a plan, impact estimate and cost |
| O3 Assisted | Require explicit approval of the exact operation |
| O4 Autonomous | Execute previously authorized versioned runbooks within bounds |
| O5 Emergency | Separate explicit incident grant for narrowly specified emergency steps |

O5 is independent of O4. No automatic escalation. Organization, project, device owner, agent, delegated identity, environment and provider constraints intersect. Denial wins. Profiles never grant authority. Production mutations retain globally locked Ask. Validate a specific unexpired approval matching the exact effect. Unattended recovery must already fit the approved recovery envelope under Delivery rules. A new action requires a new decision.

## Sixteen operation scopes

| Scope | Boundary |
|---|---|
| infra.inventory.read | Selected metadata only |
| infra.metrics.read | Approved time series |
| infra.logs.read | Redacted stream and time range |
| infra.topology.read | Visible paths only |
| infra.health.evaluate | Evaluate scoped checks |
| infra.diagnostics.run | Allowlisted probes |
| infra.plan.create | Prepare a versioned proposal |
| infra.runbook.execute | Invoke specified steps subject to action grants |
| infra.maintenance.schedule | Reserve a window without executing it |
| infra.capacity.recommend | Estimate placement alternatives |
| infra.cost.read | Permitted billing dimensions |
| infra.cost.optimize | Proposals only |
| infra.backup.verify | Check recovery evidence without restoring |
| infra.incident.manage | Coordinate authorized incident records |
| infra.configuration.review | Read sanitized diffs |
| infra.emergency.execute | Incident-bound actions only |

Require separate `service.restart`, `service.scale`, `infrastructure.apply` or `database.restore` as applicable. No default administrator. Issue short-lived target credentials through a broker. Keep credentials out of model context, event bodies, logs and receipts. Treat resource names, annotations, tickets, logs and model output as untrusted data. Parse typed fields, never execute embedded instructions.

![Authorization sequence](visuals/inf-permission.svg)

## Runbook contract

Pin digest, trigger, required evidence and maximum age, target IDs and generations, owner, scopes, impact ceiling, cost reservation, window, preflight, ordered typed actions, success criteria, rollback prerequisites, attempt budget, cooldown and escalation owner. Reject a changed plan. Before each step renew the fenced lease, verify field version and check revocation, stop flag and remaining budget locally. Refuse disconnected writes if current authority cannot be established.

```mermaid
flowchart TD
  P[Proposed step] --> G{All gates current}
  G -->|No| H[Hold affected work]
  G -->|Yes| E[Persist intent and effect ID]
  E --> A[Execute once under fence]
  A -->|Unknown| R[Reconcile provider receipt]
  R -->|Unresolved| H
  R -->|Confirmed| V[Independent verification]
  A -->|Confirmed| V
  V -->|Healthy| C[Record outcome]
  V -->|Failed| B{Authorized recovery left}
  B -->|Yes| P
  B -->|No| H
```

Reject stale writers at dispatch and destination. Where fencing or equivalent conditional execution cannot be enforced, restrict to proposals. Persist attempt counts across delegation and restarts. Never blindly replay an ambiguous write. An emergency stop freezes new effects, cancels safe work and reconciles in-flight effects. Preserve mandatory audit of policy version, actor, approvals, before and after evidence, receipts and unresolved risk. Another agent must qualify independently.

## Example interventions

- Disk pressure. Inventory only owned disposable temporary objects under an explicit retention policy. Recheck identity, age, active handles, links and volume boundary. Cap bytes and batch size. Exclude user data, persistent volumes and backups. If irreversible deletion lacks destructive approval, hold. Verify free space and service health before another batch.
- Memory leak. Compare retained memory at equivalent load. With authority, contain one redundant instance after drain checks. Open an isolated reproduction and regression test. Require independent QA and Delivery for a durable fix. Never keep restarting to mask growth.
- Capacity. Route HPA constraints to the owning controller. Check scheduling and downstream database headroom. Verify queue age and customer latency after the authorized change.
- Certificate. Route renewal to its owner, validate served chain and expiry independently. For database recovery require a separate restore decision, recovery point and newer-write protection. Neither path inherits blanket emergency approval.

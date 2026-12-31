# Event ingestion, routing and triggers

[Workflow Engine](workflows.md) · [Scheduling](workflow-scheduling.md) · [Effects](workflow-recovery.md)

Prefer push. For sources without events use scoped polling with a durable cursor, backoff, jitter and quota. Do not poll once per waiting agent. A source with no sequence or reconciliation API cannot promise gap detection. Report coverage explicitly.

![Event routing](visuals/wf-events.svg)

## Twenty-four triggers

| Trigger | Example |
|---|---|
| Manual | Authorized operator starts a run |
| Schedule | Daily review |
| Interval | Every 15 minutes |
| Cron | Custom expression |
| Calendar | First business day |
| Webhook | Authenticated GitHub delivery |
| Git event | Push or pull request |
| Issue event | Issue opened |
| Workflow event | Upstream run completed |
| Agent event | Attempt failed |
| Supervisor event | Mission replanned |
| File event | Arrival in an approved directory |
| Database event | Authorized change feed |
| Message event | Selected channel received a message |
| Email event | Linked mailbox received mail |
| API event | Approved external request |
| Infrastructure event | Capacity pressure |
| Monitoring event | SLO burn |
| Cost event | Budget threshold |
| Security event | Grant revoked |
| Resource event | Eligible GPU became available |
| Approval event | Bound approval recorded |
| Knowledge event | Reviewed knowledge promoted |
| Composite event | All predicates satisfied for one candidate |

## Proposed envelope

CloudEvents-inspired example. Use authenticated binding metadata to determine organization, source and project. Reject payload claims that conflict with it. Version schemas and validate size, timestamp, subject, type, replay protection and content before routing. Bind webhook authentication to the original request and source.

```json
{
  "specversion": "1.0",
  "id": "evt-4821",
  "source": "/integrations/github",
  "type": "diwan.github.issue.opened.v1",
  "subject": "posta/issues/127",
  "time": "2026-12-30T08:00:00Z",
  "organizationid": "org-nasr",
  "projectid": "posta",
  "correlationid": "issue-127",
  "causationid": "evt-4819",
  "data": {"issue": 127, "priority": "high"}
}
```

Map external event names to pinned trigger versions. In one authority transaction insert the inbox identity, durable event and routing intent. Acknowledge only after commit. Each subscription has its own delivery identity and checkpoint. Commit consumer decisions, run requests and transactional outbox records with cursor advancement. Relay outbox messages at least once. Preserve accepted work during broker outages. Deduplicate again at the receiving authority. No distributed transaction across engines is assumed.

Partition ordering by the required subject and source sequence. Buffer gaps within limits, request source reconciliation where possible and never advance a contiguous watermark past a missing required event. Keep event time distinct from receipt time. Expire correlation windows explicitly. Retain encrypted events per policy and deduplication evidence through redelivery and recovery horizons. Replays default to isolated projections with no live effects.

## Composite release gate

```mermaid
flowchart TD
  A[QA proof] --> C[Correlate by project and digest]
  B[PR approval] --> C
  C --> D{Current evidence}
  D -->|No| W[Wait for change or expiry]
  D -->|Yes| E{Capacity and budget}
  E -->|No| W
  E -->|Yes| F{Incident active}
  F -->|Yes| W
  F -->|No| G[Recheck policy and reserve]
  G --> H[Request one release run]
  W --> C
```

Bind every predicate to the same project, release, commit and artifact. Invalidate old evidence on material change. Recheck live conditions at dispatch. A missing incident signal is unknown. Debounce repeated evaluations and cap waiting by deadline.

Track origin, correlation, causation, depth and visited transitions. Suppress self-triggers by default. Skip semantic no-ops, such as an issue update that changes no relevant field. Bound event depth, retries, queue size and execution spend. Apply fair limits per organization, project and source. Reserve control capacity for cancellations and revocations. Park poison deliveries in a scoped dead-letter queue with redacted cause, attempt count and original key. A reviewed redrive keeps that key and cannot bypass policy.

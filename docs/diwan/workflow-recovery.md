# Idempotency, reconciliation and compensation

[Workflow Engine](workflows.md) · [Durable state](workflow-runtime.md) · [Invoice and retry simulations](visuals/README.md#try-the-workflow-examples)

## Four identities

| Boundary | Stable logical key | Check |
|---|---|---|
| Event | Organization, authenticated source, event ID | One accepted envelope with independent subscription receipts |
| Run | Workflow binding and trigger occurrence or business request | Scheduled runs use schedule ID and original occurrence |
| Step | Run, step, iteration and branch | Commit one accepted result across attempts |
| External effect | Organization, operation, business ID and intended occurrence | Preserve the key and payload digest across retries and delegation |

Scope every key to the tenant. For manual starts persist a caller request ID. Include destination and intended business occurrence where repeat actions are legitimate. Reject the same key with different inputs. Maintain durable uniqueness and explicit retention horizons. An expired provider key does not make a retry safe. Never key a business effect by model, agent, device, worker, attempt or segment.

## Invoice INV-2026-4821

Five deliveries of the same event produce one logical request and four duplicate receipts. The service may send the invoice before the runner records success. Persist immutable intent and reserve authority and cost before dispatch. A replacement runner fences its predecessor, reads the prior ledger and checks destination capabilities before any further write.

```mermaid
flowchart TD
  A[Durable inbox] --> B{Existing request}
  B -->|Yes| C[Read current result]
  B -->|No| D[Commit intent and reserve]
  D --> E[Authorized dispatch]
  E -->|Verified| R[Store receipt]
  E -->|Unclear| Q[Reconcile destination]
  Q -->|Confirmed| R
  Q -->|Protected key or settled absence| P{Current retry gates}
  P -->|Allowed| E
  P -->|Denied| H[Hold affected action]
  Q -->|Unknown| H
  R --> F[Commit step and outbox]
```

- Confirmed delivery consumes the existing receipt. A duplicate in progress returns pending status.
- A service guaranteeing idempotency for the exact request and active key window permits a same-key retry after all gates. Recheck key scope, payload and late arrivals.
- With lookup only, read authoritative state under read permission. An empty cache or delayed search is insufficient. Require proven absence and settlement of earlier writes before another attempt.
- With no trustworthy guarantee, keep unknown effects unresolved. Escalate with evidence. Resume independent work.

The target is at-least-once delivery and effectively-once outcomes where the destination contract permits. An arbitrary legacy application cannot guarantee exactly-once external effects.

## Failure classification

| Condition | Response |
|---|---|
| Network timeout | Reconcile before retrying a write |
| Rate limit | Honor Retry-After |
| Agent offline | Reassign to an eligible host |
| Model unavailable | Select a permitted qualified model |
| Missing permission | Request authority or use an independently allowed alternative without evading denial |
| Invalid input | Hold and correct the input |
| Resource exhaustion | Reduce parallelism or requalify placement |
| Cost ceiling | Pause new spending |
| External outage | Open a circuit breaker and probe within bounds |
| Definition error | Suspend affected version |
| Unknown effect | Reconcile independently |
| Duplicate event | Return recorded status |
| Worker crash | Restore checkpoint and pending intents |
| Lost lease | Fence former writer |
| Human unavailable | Escalate to an authorized alternate |
| Data conflict | Resolve by policy or request review |

Support fixed, linear and exponential backoff. For retry k starting at one use min(cap, initial × factor^(k−1)) before jitter. With five total attempts, 5 seconds initially, factor 2 and cap 300, waits are 5, 10, 20 and 40 seconds. Add bounded jitter and respect provider minimums. If the required delay exceeds the deadline, stop. Persist per-step and shared retry budgets across failover, including cost and time. Persist the chosen due instant. Cap half-open probes and isolate providers. A fallback agent, provider or environment needs independent authorization and the original effect key.

## Saga compensation

![Compensation](visuals/wf-saga.svg)

If health verification fails after creating a temporary environment, reserving capacity, preparing a test database and deploying, reverse only eligible completed dependencies. Revert the approved release, inspect test data, release unused reservations and remove only an owned disposable environment with authorization. Never overwrite newer configuration or shared resources.

Define compensators as independently authorized, budgeted, idempotent workflows with their own receipts and verification. Conditional configuration restore requires an unchanged version. Email may require an approved correction. Financial actions require a separate authorized adjustment. Deleted data requires a qualified restore path. Preserve partial progress and escalate failed compensation. Restoring an old backup starts with effects disabled. Compare current external records, newer writes, grants and deletion history before any dispatch.

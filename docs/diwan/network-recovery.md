# Runner health, delivery and self-healing communication

[Workflow automation](workflow-events.md) · Persist accepted events and isolate subscription cursors.

[Distribution target](../diwan/distribution-updates.md) · Recheck trust and reconcile active work before version changes.

[Reliability target](../diwan/self-healing.md) · Protect state, preserve unrelated work and verify progress before closing a recovery.

[ADR-0042](../adr/0042-communication.md) · [Authority](communication.md) · [Supervisor recovery](continuity.md) · [Network profiles](network-operations.md)

## A live socket can carry a blocked task

![Four runners with different health signals](visuals/net-health.svg)

| Independent observation | Evidence | Supervisor response |
|---|---|---|
| Connection | Authenticated traffic, RTT and last contact | Reconnect and check lease |
| Runner | Service acknowledgements and available capacity | Probe service, isolate a failing runner |
| Agent | Process status and adapter progress | Restart only under valid policy |
| Execution | Checkpoint movement, stage-specific deadlines or structured block | Diagnose actual wait, avoid declaring a long build stuck on silence alone |
| Dependency | Tool availability, quota, provider and credential state | Wait within cap or select an authorized alternative |

Report a blocked operation immediately with task, attempt, phase, reason code, missing capability, last confirmed progress and deadline. Omit private paths, credentials and unrelated device metrics. Show only shared signals. A heartbeat alone cannot prove progress or renew authority.

## Operation identity

```yaml
operation_id: op_482_033
task_id: task_482
attempt_id: attempt_02
agent_id: agent_backend_01
execution_generation: 42
action: github.pull_request.create
idempotency_key: posta-search-task-482
expected_revision: 18
deadline_seconds: 60
retry:
  max_attempts: 3
  reconcile_before_retry: true
```

Keep the logical operation and effect key stable across attempts. Scope them by tenant, action and canonical target. Bind a request digest. Reject changed content using the same key. A fresh attempt gets a new attempt ID and current generation. Persist intent before dispatch, compare expected revision and fence at commit. Persist outcome and return the original receipt on redelivery. Keep deduplication evidence for the full retry horizon. Reject ambiguous expired keys. Never reuse a personal credential on another machine.

```mermaid
stateDiagram-v2
 [*] --> Pending
 Pending --> Dispatched
 Dispatched --> Accepted
 Accepted --> Running
 Running --> Committed
 Committed --> Acknowledged
 Dispatched --> Unknown
 Accepted --> Unknown
 Running --> Unknown
 Committed --> Unknown: receipt lost
 Unknown --> Reconciling
 Reconciling --> Committed: effect confirmed
 Reconciling --> Pending: same protected key or settled absence, reauthorized
 Reconciling --> Failed: definitive failure
 Running --> Failed: definitive failure
 Pending --> Cancelled
 Running --> Cancelled: confirmed stopped without effect
```

Pending means queued, Dispatched means sent, Accepted means received, Running means executing, Committed means durable effect and Acknowledged means receipt confirmed. A timeout, disconnect or cancellation request alone proves none of Failed, Cancelled or Committed. At-least-once delivery gives effectively-once processing only for effects with enforced deduplication or sufficient reconciliation.

**Lost GitHub response.** A PR creation may succeed before the reply disappears. Look up the operation receipt and uniquely correlated target evidence. An existing matching PR completes the operation. Apply the [common effect rule](workflow-recovery.md). Retry only with an identical request under a still-valid provider key guarantee, or after authoritative absence and proof that every earlier write can no longer commit. Recheck current authority, lease and budget. Uncertain evidence parks only this action, preserves its cost reservation and alerts the owner. Never infer absence from a failed lookup. A local fence cannot retract a request already accepted by another system.

## Ahmed loses connectivity during Posta task 482

![Illustrative 32 of 50 step recovery timeline](visuals/net-recovery.svg)

The example assumes a portable checkpoint with accessible artifacts, confirmed effects through step 32 and proof that step 33 is absent and earlier requests can no longer commit. Times illustrate the sequence. The configured lease governs actual timing.

```mermaid
flowchart TD
 A["Ahmed holds generation 41"] --> B{"Disconnected"}
 B --> C{"Lease still valid"}
 C -->|Yes| D["Reconnect and verify ownership"]
 C -->|No| E["Fence generation 41"]
 E --> F{"Reconcile effect"}
 F -->|Unknown| P["Park affected action"]
 F -->|Known| G["Select eligible runner"]
 G --> H["Issue generation 42"]
 H --> I["Resume first unconfirmed safe step"]
 J["Late result from 41"] --> K["Reject stale commit"]
 K --> L["Review isolated evidence"]
```

Do not grant the next writer while an incompatible lease can still commit. An authenticated returning runner may submit quarantined evidence for review without regaining write authority. A valid reconnect still checks the current generation. If work is device-bound, wait for authorized export or replan from earlier verified inputs. Disconnected work stops at the earliest applicable grant, lease or budget expiry.

## Recovery policy

1. Detect the failure class. Capture the last confirmation, remaining deadline, recovery allowance, artifact coverage and dependency impact. Continue independent branches.
2. Try a bounded repair. For a permission prompt, seek an allowed implementation or request the exact missing right. For disconnection, reconnect with jitter. For quota, inspect approved providers and cooldown. For pressure, reduce concurrency and release idle capacity. For unknown external effects reconcile first.
3. Check another qualified agent on the same healthy runner, another authorized device, then an isolated pool within delegation. Re-evaluate destination, owner consent, device policy, isolation, cost and capacity at each transition. Never delegate to bypass a denial. Without an eligible route, park the affected branch with reason, owner and next review time.
4. Acquire a fresh fenced assignment, restore verified state, issue distinct attempt credentials and record the outcome. Limit retries and switches by time, count and cost. On repeated failures open a circuit, alert once and test recovery gradually.

[Run the scenario](visuals/README.md#try-the-network-examples) with a missing grant, offline device, provider limit, memory pressure or uncertain effect.

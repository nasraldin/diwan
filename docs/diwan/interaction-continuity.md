# Outcome evidence, journal and session mobility

[Workflow automation](workflow-recovery.md) · Reconcile effects before recovery or replay.

[Interaction Engine](interaction.md) · [Independent QA](quality.md) · [Session recovery](session-recovery.md)

## Six interaction evidence levels

| Level | Meaning | Posta test message 4821 |
|---|---|---|
| IV0 | Action dispatched | Driver accepted the Send input |
| IV1 | UI acknowledged | Application displayed success |
| IV2 | Visual state verified | Correct message appeared in Sent |
| IV3 | Persistent state verified | Record survived a fresh open and read |
| IV4 | Independent verification | Separate authorized provider check matched the reference |
| IV5 | End-to-end verification | Controlled recipient confirmed the expected content and identity |

![Posta evidence](visuals/int-evidence.svg)

Define preconditions, expected result, required level, mandatory assertions, permitted independent sources, timeout and failure handling before dispatch. These levels describe interaction evidence alongside existing QA gates. The acting agent cannot lower the requirement, edit baselines, fabricate receipts or approve its own result. Bind each check to operation ID, target, revision, observer, timestamp, expected and observed values or protected references and evidence digest. Reject stale, unrelated or contradictory proof. A toast cannot prove delivery.

In the lab all six checks are required in sequence. Missing intermediate proof leaves that example open. In production define the applicable evidence set per journey up front. Have independent QA validate the exact task outcome using a separate read or external receipt, with a controlled recipient for delivery. Failed assertions create a defect or bounded recovery. Missing evidence is unresolved.

## Durable interaction journal

![Lost response](visuals/int-journal.svg)

Before dispatch commit the logical operation ID, intent digest, target incarnation, expected previous state, controller generation, approval reference, attempt budget and reconciliation key to the existing effect ledger. Distinguish preparation, dispatch, acknowledgment, verified commit, confirmed absence, failure and unknown. Use provider idempotency when supported. Reuse the same logical ID across attempts. Record attempts separately.

```mermaid
flowchart TD
  P[Check target and authority] --> I[Persist intent]
  I --> D[Dispatch under lease]
  D -->|Response| V[Check required outcome]
  D -->|Lost connection| U[Freeze replay]
  V -->|Insufficient| U
  U --> R{Independent reconciliation}
  R -->|Confirmed| V2[Collect remaining proof]
  R -->|Proven absent| G{Safe retry permitted}
  G -->|Yes| P
  G -->|No| H[Hold and escalate]
  R -->|Unknown| H
  V -->|Verified| C[Close with evidence]
  V2 -->|Complete| C
  V2 -->|Incomplete| H
```

Ahmed's ERP runner disconnects after Save on PR-4821. Fence the old controller. An authorized replacement reads the authoritative purchase register by reference and compares fields. A match prevents another Save. A delayed search result or empty cache cannot prove absence. Only authoritative absence after outstanding writes are settled, valid permission and remaining attempts permit retry. Without reliable lookup or idempotency, exactly-once effects cannot be guaranteed. Escalate unresolved cases. Apply this rule to mail, publishing, accounts, deletion, infrastructure, financial operations and releases.

## Portable logical checkpoints

```yaml
session_id: interaction-4821
organization_id: org-nasr
project_id: posta
agent_id: qa-agent-07
environment: isolated-browser
device: runner-03
application: posta-web
state: running
checkpoint: 183
identity:
  account_binding: posta-qa
  credential_grant: grant-824
verification:
  required: IV5
  completed: IV2
lease:
  generation: 12
  owner: runner-03
```

Bindings are references. Recheck validity, identity, model eligibility and device permission on the destination. Persist the last committed step, workflow digest, pending effect IDs and sanitized evidence atomically. Preserve the same agent ID for migration. For delegation record the replacement identity and provenance. Never inherit another actor's grants.

```mermaid
flowchart TD
  A[Interrupt and fence] --> B{Original session available}
  B -->|Yes| C[Authorized reattach]
  B -->|No| D{Approved compatible snapshot}
  D -->|Yes| E[Restore isolated guest]
  D -->|No| F[Fresh session and broker login]
  C --> G[Revalidate state]
  E --> G
  F --> G
  G --> H{Pending effect}
  H -->|Yes| I[Reconcile before continuing]
  H -->|No| J[Resume logical step]
  I -->|Resolved| J
  I -->|Unclear| K[Park affected step]
```

Transfer task context, workflow progress, authorized history, redacted evidence and logical step. Rebuild semantic references after observing the destination. Gate URLs separately and strip sensitive parameters. Do not transfer passwords, personal clipboard or personal profiles. Cookies, tokens and raw captures are excluded by default, including through snapshots. Reject snapshots whose secret boundary cannot be proven. Cross-OS continuation may require reopening the application. Never promise process migration or replay raw input.

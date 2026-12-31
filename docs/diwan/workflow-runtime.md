# Durable state and version changes

[Workflow Engine](workflows.md) · [Recovery](workflow-recovery.md) · [Approvals](workflow-authority.md)

![Durable waits](visuals/wf-waits.svg)

## State contract

Persist workflow ID, immutable definition version and digest, run ID, segment, state revision, completed and pending steps, active branches, typed variables, protected artifact references, timers, pending signals, approval bindings, retry counters, cost ledger, effect receipts, resource reservations, compensation status, checkpoint sequence and history. Keep credentials outside snapshots.

Commit important transitions with an expected revision and lease generation. Atomically record decisions, new wait registrations, checkpoint and outgoing intents. Resolve signal-before-wait by correlating a durable inbox with wait registration. A signal, timer and cancellation racing for the same transition compete against one state revision. Audit losing decisions. Late messages cannot resurrect terminal runs.

```mermaid
stateDiagram-v2
  [*] --> Created
  Created --> Validating
  Validating --> Queued
  Validating --> Failed
  Queued --> Running
  Running --> WaitingEvent
  Running --> WaitingTimer
  Running --> WaitingApproval
  Running --> WaitingResource
  WaitingEvent --> Running
  WaitingTimer --> Running
  WaitingApproval --> Running
  WaitingResource --> Running
  Running --> Suspended
  Suspended --> Recovering
  Running --> Recovering
  Recovering --> Running
  Recovering --> NeedsReview
  NeedsReview --> Recovering
  Running --> Compensating
  Compensating --> Compensated
  Compensating --> NeedsReview
  Running --> Completed
  Running --> Failed
  Running --> Cancelled
```

A wakeup requests revalidation. A denied or expired approval cannot enable the protected step. Honor cancellation and revocation in every nonterminal state. Fence outstanding writers, reconcile effects and record completed, failed, cancelled or compensated outcomes accurately. Park only dependent work when a branch is blocked.

## Months without resident workers

A 30-day approval needs a durable wait and an indexed deadline. Release threads, agents, guest sessions, open transactions and unused capacity. Preserve financial obligations explicitly. Reacquire resources and recheck identity, policy, cost, inputs and artifacts before continuing. Capture time, randomness, external responses and model decisions as history so replay never calls a model or service for an old decision.

Use incremental checkpoints and indexed snapshots. Keep recent state hot, older history warm and authorized immutable audit archives cold under retention policy. Compact only after validating restore and retaining required receipts. Rotate long histories using continue-as-new semantics. Seal the old segment at a sequence boundary and atomically publish the successor or recover through an idempotent handoff intent. Preserve logical identity, timers, unread signals, approvals, budgets, pending effects and deduplication keys. Admit one writer and route late signals exactly once into the logical inbox. Restore from a verified snapshot plus bounded tail. Reject gaps.

## Five version policies

![Version timeline](visuals/wf-versions.svg)

- **Pin Existing.** Active runs use their immutable plan and compatible worker build by default.
- **New Runs Only.** Point future admissions to the published revision by default.
- **Migrate at Checkpoint.** Move selected runs at a verified safe boundary.
- **Controlled Restart.** Resume an approved stage after reconciling prior effects.
- **Emergency Suspension.** Fence unsafe versions and hold affected work for review.

Before migration validate typed state mapping and schema compatibility. Settle outstanding effects, transfer timers and signals, preserve spend and attempt counters, revalidate approvals against changed inputs, simulate, authorize and record the migration receipt. Retain a tested recovery plan. Reject an incompatible mapping. Pinning logic never freezes credentials or security policy.

Run IDs identify one logical execution. Attempt IDs, device changes and segment rotation cannot reset limits. On authority migration stop admission to the old owner, reconcile history and external receipts, fence it, validate the destination and resume under one new generation. No live dual dispatch.

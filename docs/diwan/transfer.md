# Checkpoint and transfer protocol

[Session target](session-recovery.md) · Distinguish live reattachment from verified reconstruction. Hold unresolved effects.

[Identity target](../diwan/identity-sharing.md) · Keep owner, scoped binding and execution identity distinct. Sharing never transfers ownership.

[Recovery target](../diwan/recovery-continuity.md) · Fence obsolete writers and reconcile uncertain effects before replay.

[Communication target](../diwan/network-recovery.md) · Reconcile effects before retry, check authority on delegation and reject late generations.

[Model handoff and accounting fixture](ai-economics.md) · ADR-0040

[Rebudget evidence on model transfer](retrieval.md) · ADR-0039

[Resource contract](resource-operations.md) · Confirm destination capacity before committing ownership and release source reservations after fencing.

**[Security target](../diwan/security-operations.md#stop-and-revoke).** Check lease freshness, outstanding effects and incident scope before promoting a replacement writer.

**[Supervision target](../diwan/continuity.md).** On handoff carry forward the logical retry count, outstanding reservations and uncertain effects. Reconcile before repetition.

[Diwan](README.md) · FR-123 · Proposed interoperability contract

**Guarantee under test.** Preserve confirmed progress and one authorized writer per effect scope. A confirmed checkpoint has durable metadata and verified reachable artifacts at the project authority. A local save is visibly pending until acknowledged. Unsynced edits may be lost. Model internals, hidden reasoning, in-flight tokens, a process image and browser cookies are outside the portable contract.

## Portable envelope

![Agent A and task 42 survive the transfer from Mac to Linux. Epoch 13 supersedes epoch 12.](visuals/handoff.svg)

**Illustration** · Agent A and task 42 survive the transfer from Mac to Linux. Epoch 13 supersedes epoch 12.

| Field group | Required contents |
|---|---|
| Identity | Schema version, tenant, project, agent and profile revision, task, run, attempt, epoch and monotonic sequence |
| Mission | Goal, constraints and acceptance criteria |
| Plan | Completed steps, dependency edges, current boundary and next safe action |
| Working context | Decision summary, knowledge revisions, evidence references and unresolved questions |
| Execution | Event cursor, completed outputs, pending requests and verification status |
| Workspace | Repository, base revision, staged and unstaged patch, permitted untracked files, artifact digests and toolchain manifest |
| Tools | Operation IDs, input digests, intent and receipts, uncertain outcomes |
| Collaboration | Delegated tasks, inbox cursor, reviewers and pending approvals as references |
| Resources | Spent and reserved budget, deadlines, required capabilities and placement constraints |
| Recovery | Reason, previous checkpoint, retries, last error and compatibility metadata |

Exclude personal history, raw credentials and private runtime state. Reject absolute paths, traversal, escaping links and incompatible case collisions. Preserve executable bits and test line endings on Windows. Recreate dependencies from verified manifests. Keep checkpoints encrypted and scoped. Store deltas with periodic full snapshots, bounded journals and compaction only after verifying a replacement restore point. Retain references pinned by active runs.

## Safe transfer

```mermaid
sequenceDiagram
    participant A as Old runner
    participant C as Authority
    participant B as New runner
    A->>C: Publish verified artifacts and cursor
    C-->>A: Confirm checkpoint
    C->>C: Revoke lease and advance epoch
    B->>C: Authenticate and claim new attempt
    C-->>B: Scoped checkpoint and fresh lease
    B->>B: Rebuild and validate workspace
    B->>C: Reconcile pending effects
    B->>C: Commit verified next step
    A->>C: Late result with old epoch
    C-->>A: Reject stale writer
```

1. Save adaptively on timers, milestones, blockers, before sensitive actions and on migration. For planned moves pause at a safe boundary. On disconnect use the last confirmed checkpoint. For performance relocation include transfer and cold provisioning cost.
2. Upload immutable chunks first. Verify hashes, actor, epoch and expected sequence. Atomically persist the manifest pointer, event and outbox. Duplicate publication returns the prior receipt. Corrupt state falls back to a verified ancestor with an explicit replay warning. Never roll back the external effects ledger.
3. Serialize lease changes at the authority. Use server time, expiry, renewable grants and a monotonic epoch. Reject stale writes in storage and at every controlled effect gateway. Stop an isolated runner before local authority expires. If an external tool cannot be fenced, require reconciliation or human release before replacement writes.
4. Select an eligible destination, provision an isolated workspace, verify base and patches, reacquire credentials and recheck grants and budget. Reuse a session only with explicit compatibility and consent. Otherwise build a fresh context from the envelope. Replay safe reads, revalidate outputs and run the next step.
5. Use an idempotency key stable across retries for each logical effect. Persist intent before dispatch. If a crash occurs after creating a PR but before receipt, query the host by operation reference. Adopt the existing PR if matched. Retry only with safe deduplication or proof of absence. An uncertain deployment or email blocks that effect. Preserve the record across time travel.
6. Confirm progress before draining the source. Quarantine late patches for comparison. Never silently overwrite a divergent workspace. Cancel obsolete attempts and release reservations once.

**Required fixtures.** Sleep a Mac at checkpoint 28 and restore on Linux with another provider. Reconnect the Mac with stale epoch 12 after epoch 13 commits. Fail one artifact upload, corrupt a delta, revoke a grant during restore, duplicate an event and lose a receipt. Assert no false acknowledgement, no stale commit, no repeat of an uncertain effect and no fresh budget on retry.

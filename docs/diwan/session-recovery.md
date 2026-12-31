# Session handoff and recovery

[Interaction Engine](interaction-continuity.md) · Fence old input and reconcile pending effects before resuming.

[Environment target](environment-continuity.md) · Fence old writers, reconcile effects and preserve the last verified copy.

[Project target](project-worktrees.md) · Protect the personal checkout and isolate each writing attempt.

[Sessions](sessions.md) · [Agent transfer](transfer.md) · [Continuity](continuity.md) · [Recovery lab](visuals/README.md#try-the-session-examples)

## Three distinct operations

![Choose continuity by evidence](visuals/ses-recovery.svg)

**Reattachment** changes the client. The same process must still be available and authorized. **Migration** moves resumable work to another runner as a new fenced attempt. **Recovery** reconstructs only what verified durable state supports. Prefer a managed isolated host for long team jobs within policy and budget. Show the execution device and expected recovery level before starting, when detaching and when availability changes.

```mermaid
sequenceDiagram
    participant M as Mac
    participant S as Core
    participant R as Runner
    participant T as Tablet
    M->>S: Start authorized session
    S->>R: Start attempt
    R-->>S: Persist progress
    M->>S: Detach
    R-->>S: Continue and checkpoint
    T->>S: Authenticate and request attachment
    S-->>T: Scoped screen and ordered tail
    T->>S: Request control
    S->>R: Fence old writer and install new epoch
    R-->>S: Acknowledge exclusive control
    S-->>T: Enable input
```

If the Mac hosts the process, sleeping it may suspend the work. Losing the UI alone must not stop a healthy host. A background server cannot turn an unavailable laptop into a live PTY. Never silently launch a duplicate command to simulate continuity.

## Losing Ahmed’s runner

1. Detect loss of heartbeat and attach an incident ID to the affected attempt.
2. Distinguish loss of connectivity from a confirmed exit. Mark uncertain outcomes.
3. Retry with bounded jitter, deadline, cost and cancellation.
4. Verify the last committed sequence, artifacts, workspace state and checkpoint digest.
5. Revoke old authority. Require effective fencing or verified expiry at relevant effect boundaries.
6. Reconcile pending operations against provider receipts and target state. Hold unknown effects when exclusion or outcome cannot be proven.
7. Within grants and placement policy, choose a different eligible agent on a healthy device or an isolated supervisor runner. Reserve resources first.
8. Restore authorized files and environment references. Reissue scoped credentials after fresh checks.
9. Resume at a safe boundary under a new attempt and lease. Validate output, tests and forward progress.
10. Audit cause, evidence, handoff, cost and outcome. On old-host return reject stale writes, quarantine divergent artifacts and compare before importing.

## Recovery manifest

Illustrative logical checkpoint for Posta. Resolve references inside an authenticated envelope containing tenant, policy revision, schema, integrity evidence, creation time, artifact digests, operation receipts and adapter capabilities. Stored lease data is historical and confers no access.

```json
{
  "session_id": "session-1042",
  "conversation_id": "conversation-28",
  "branch_id": "main",
  "agent_id": "atlas",
  "project_id": "posta",
  "runner_id": "runner-03",
  "attempt": 4,
  "lease_epoch": 17,
  "last_committed_sequence": 184392,
  "checkpoint_ref": "checkpoint-884",
  "workspace_snapshot_ref": "workspace-172",
  "pending_approvals": ["approval-28"],
  "recovery_policy": "managed",
  "status": "running"
}
```

Capture permitted working directory, shell profile reference, environment template, Git state, saved worktree changes, terminal snapshot, retained scrollback, task metadata, command completion receipts and application-specific checkpoints. Exclude passwords, tokens, complete environments and private memory. Commit referenced artifacts before publishing a consistent manifest and watermark. Keep the prior verified generation until validation. Recheck pending approvals, resource limits, policy, tombstones and revocations on restore.

Checkpoint before high-risk work, model change, transfer, human approval or a long external wait, after subtasks, under resource pressure and periodically by profile, risk and recovery cost. Commit wake conditions with the checkpoint or reconcile through a durable outbox. If mandatory capture fails, block dependent effects and report the reduced recovery level. Ephemeral sessions cannot perform work that requires unavailable durability.

## Advertised recovery levels

| Level | Required evidence and user-visible result |
|---|---|
| Exact Reattach | Same healthy process and generation. Rebuild its live display. |
| Native Resume | Verified tool resume token reference and compatible adapter. Show the tool’s actual coverage. |
| Checkpoint Resume | Verified continuation at an acknowledged application boundary. |
| Environment Reconstruction | Recreate authorized files and environment. Identify missing live process state. |
| Context Recovery | Recover permitted history, decisions and objective only. |
| Manual Recovery | Explain missing evidence, unresolved effects and required human action. |

An unsaved Vim buffer may be lost if the host fails. Never present a transcript as restored process memory. Show missing intervals and require confirmation before consequential recovery with reduced coverage. Disaster restore uses [recovery controls](recovery-continuity.md) and fresh authentication. Never revive a live access session or a previous lease from backup.

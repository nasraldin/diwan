# Restore a system without repeating its work

[Workflow automation](workflow-recovery.md) · Reconcile effects before recovery or replay.

[Infrastructure operations](infrastructure-authority.md) · Recheck the exact operation and reconcile unknown effects before delegation.

[Project delivery](devops-recovery.md) · Verify customer recovery and protect newer writes.

[Environment target](environment-continuity.md) · Fence old writers, reconcile effects and preserve the last verified copy.

[Project target](project-integration.md) · Preserve revisions and require fresh combined evidence before integration.

[Session target](session-recovery.md) · Distinguish live reattachment from verified reconstruction. Hold unresolved effects.

[Identity target](../diwan/identity-administration.md) · Revoke only affected grants and reconcile outstanding work before reassignment.

[ADR-0045](../adr/0045-recovery.md) · [Recovery kit](recovery-trust.md) · [Failover and failback](recovery-profiles.md)

## From bare device to essential service

1. Boot signed independent Recovery on a clean machine. Verify the kit, reauthenticate, authorize scope and inventory available bases, increments, logs, object versions and capacity. Keep the original intact.
2. Select the latest complete point within scope or an explicit instant with timezone. Show missing time, affected projects and exclusions. Preserve newer work and capture a pre-operation point wherever possible.
3. Restore to isolation with writes to production and outbound tools disabled. Pin compatible readers and journal operation ID, stage, verified ranges and generation. After interruption resume verified stages only. Discard corrupt staging without touching the source.
4. Restore key access, identity and current policy. Reapply deletion and revocation records through the present. Remap paths and principals, deny unmapped grants and reenroll devices. Verify object hashes, constraints, workflow cursors, budgets and audit continuity.
5. Compare and selectively merge where possible. Require controlled approval for destructive replacement. Fence every prior writer and issue a fresh authority generation before serving changes. Never switch back to an older snapshot over subsequent writes.
6. Recover identities and reconcile tasks, then test reads, permitted fixture writes, access denial and continued progress. Admit work only when its dependencies are verified. Report core RTO and remaining hydration separately.

![Progressive restore](visuals/dr-progress.svg)

For a 10 TB installation prioritize identity and keys, Core database and execution logs, projects and agents, active workspaces and required files, recent files, graph and search, then history and archive. Throttle background hydration. Mark unavailable results explicitly. Never interpret a missing index as an empty project.

## Point-in-time and selective recovery

![Timeline](visuals/dr-timeline.svg)

| Store | Restore path |
|---|---|
| PostgreSQL | [Base backup and continuous WAL](https://www.postgresql.org/docs/current/continuous-archiving.html) on a compatible timeline. Restore the cluster in isolation, then extract the authorized project closure. |
| SQLite | [Online Backup API](https://www.sqlite.org/backup.html) and a complete application journal for deterministic replay. Reject unsupported instants and gaps. |
| Neo4j | Rebuild from authoritative events or use a compatible verified projection and catch up. |
| Object storage | Resolve exact version IDs and verify content before attachment. |
| Agent runtime | Validate durable checkpoints, workspace changes and tool receipts. |
| Workflow engine | Align durable workflow history, timers, cancellations and task state. Suppress live effects. |
| Search | Rebuild from permitted inputs and switch after revision and policy checks. |

Example incident at 14:35. At 16:00 select 14:34 in a stated timezone. Preview 86 minutes of subsequent work. Compare agent, Posta-only and all twelve project scopes. Resolve dependencies and identity conflicts before selective merge. Time selection cannot reverse a real deployment.

![Posta recovery comparison](visuals/dr-diff.svg)

The separate yesterday 14:30 fixture compares 2,840 files to 2,812 and 428 tasks to 415. Preserve the 28-file and 13-task net differences for review. Counts alone cannot reveal edits, replacements or deletions. Compare IDs, versions, content hashes and relationships.

## Day 17 · Central server lost

Twelve projects, 48 agents, 120 in-flight tasks, six builds and three deployments share the outage. Recover on a standby or a clean server. Preserve agent ID, personality, instructions, authorized long-term memory, mission, progress, execution checkpoint, permitted workspace diff, receipts and remaining budget. Retain pending approvals for review. Never revive credentials, sessions or active leases. Verify checkpoint schema, source digest, model capability, tool versions, grants and remaining spend before assigning a new attempt on another device or model.

![Five decisions after an outage](visuals/dr-tasks.svg)

```mermaid
sequenceDiagram
  participant S as Supervisor
  participant J as Durable journal
  participant P as Provider
  participant R as Runner
  S->>J: Read intent, operation ID and receipt
  S->>P: Query deployment by original identity
  alt Confirmed complete
    S->>J: Record result and charge once
  else Proven absent and replay permitted
    S->>J: Reserve fresh fenced attempt
    S->>R: Resume with same effect key
  else Unknown or conflicting
    S->>J: Hold affected operation and escalate
  end
  S->>R: Release independent verified tasks
```

Persist intent and transactional outbox together. Bind an idempotency key to scope, payload and logical effect across attempts. Reject changed payloads. Deduplicate receipts and canonical charges through the replay horizon. A lost journal tail can hide an intent. Reconcile provider history across the entire uncovered interval before releasing affected operations. If identifiers or evidence are missing, never infer absence from timeout. Prevent blind redelegation and quarantine uncertain budget reservations. Process cancellation and approval expiry before replay. Keep other projects moving.

Test [Standard recovery](recovery-profiles.md) with the source laptop gone and a deletion or revocation after backup. Without the independent current journal, expose no affected content and keep the usable-service clock running. Replay and verify all three frontiers before reopening.

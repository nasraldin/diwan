# Backup security, recovery keys and drills

[ADR-0045](../adr/0045-recovery.md) · [Security](security.md) · [Recovery procedure](recovery-continuity.md)

## Authority matrix

| Operation | Agent | Supervisor | Recovery administrator |
|---|---|---|---|
| Request backup | Policy scope | Allowed in scope | Allowed in scope |
| Verify integrity | Limited evidence | Allowed | Allowed |
| Isolated restore drill | Limited fixture | Scoped delegation | Allowed |
| Restore project | Deny by default | Explicit delegation | Authorized scope |
| Replace production | Deny | Approval required | Controlled approval |
| Delete immutable copy before expiry | Deny | Deny | Deny |
| Change retention | Deny | Propose | Delegated change |
| Extract raw encryption keys | Deny | Deny | Deny |

All operations require current identity, target scope and audit. Bind sensitive enterprise actions to independent multi-person approval covering the exact manifest, destination, diff and expiry. An agent cannot approve its own request. Keep backup writer credentials separate from administration, deletion and key custody. Limit adapters to authorized objects. Use object lock where qualified or independent offline media. Preserve holds and pending deletion obligations. Revoke access immediately and track immutable copy expiry separately.

## Offline recovery kit

![Recovery kit](visuals/dr-kit.svg)

At first enablement offer a protected kit with encrypted recovery material, location references, installation identity, trusted release information, offline instructions and a verification checklist. Keep it separate from the primary host and backups. Test authorized recovery on a clean device. Record key IDs and custody evidence only. Keep old versions recoverable for dependent retained sets during rotation, rewrap and verify before retirement. Revoke compromised access and reissue the kit. There is no universal Diwan decryption key. Losing every authorized decryption path can make data unrecoverable.

Verify signed manifests against independent trust roots before decoding untrusted content. Quarantine restores with bounded expansion, no production credentials and no live tool execution. Enforce current revocations, deletions, tenant membership and policy before exposing any content, including previews, derived results and private memory. If current evidence cannot be obtained, keep affected scope sealed. Use tamper-evident audit outside the restored rollback boundary.

## Automated drills

```mermaid
flowchart TD
  A[Select point and scope] --> B[Isolate with egress denied]
  B --> C[Restore and verify objects]
  C --> D[Check access and agent state]
  D --> E{All checks pass?}
  E -->|Yes| F[Record measured evidence]
  E -->|No| G[Degrade protection and alert]
  F --> H[Dispose and verify cleanup]
  G --> H
```

Run only synthetic provider interactions. Block production networks, mail, deployments, webhooks, scheduled jobs and external effects. Test negative access, a known sample read, fixture writes and checkpoint replay. Capture manifest, environment, software versions, scope, durations, gaps and cleanup evidence. A leaked sandbox or incomplete drill fails verification. Preserve sanitized evidence independently.

| Exercise | Default cadence |
|---|---|
| Backup integrity | Every set |
| Incremental chain validation | Daily |
| Sample file restore | Daily |
| Database restore | Weekly |
| Project recovery | Weekly |
| Full disaster recovery | Monthly |
| Recovery key verification | Every 90 days |
| Failover simulation | Monthly for HA |

Adapt timing to available resources. Keep overdue checks visible with owner, next attempt and last verified coverage. Never convert a skipped exercise into a pass.

Test [Standard recovery](recovery-profiles.md) with the source laptop gone and a deletion or revocation after backup. Without the independent current journal, expose no affected content and keep the usable-service clock running. Replay and verify all three frontiers before reopening.

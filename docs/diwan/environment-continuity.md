# Lifecycle, transfer and safe cleanup

[Execution environments](environments.md) · FR-415–418

## Durable state

Persist owner, tenant, project, task, attempt, environment, workspace, provider ID, operation ID, lease epoch, revision, plan digest, grants, deadlines, spend and evidence references. Write intent before effects and record receipts before acknowledging success. Use conditional transitions. On restart reconcile nonterminal operations against provider inventory.

```mermaid
stateDiagram-v2
  [*] --> Requested
  Requested --> Resolving
  Resolving --> Authorized
  Authorized --> Reserved
  Reserved --> Provisioning
  Provisioning --> Validating
  Validating --> Ready
  Ready --> Running
  Running --> Checkpointing
  Checkpointing --> Running
  Checkpointing --> Suspended
  Suspended --> Validating
  Running --> Collecting
  Collecting --> ExportVerified
  ExportVerified --> Cleaning
  Cleaning --> Destroyed
  Provisioning --> Failure
  Running --> Failure
  Cleaning --> Failure
  Failure --> Reconciliation
  Reconciliation --> Validating
  Reconciliation --> Collecting
  Reconciliation --> Quarantined
  Quarantined --> Reconciliation
```

Any failed transition enters reconciliation if resources or effects might exist. Denial before acquisition records a reason and releases holds. Cancellation follows collection for existing work. An unknown external effect blocks replay until the receipt is established or explicitly adjudicated. Bound retries by attempt count, time and remaining spend. The supervisor can delegate independent work while the affected step waits.

## Ownership and lifetime

| Owner | Permitted disposition |
|---|---|
| Diwan Managed | Destroy only verified owned resources after retention checks |
| User Managed | Detach and release grants. Preserve the original VM and volumes |
| Marsa Managed | Remove authorized Diwan children only. Leave shared VM and engine intact |
| Organization Managed | Follow delegated reset and retention policy with receipt |
| External Provider | Release the explicit allocation and confirm provider outcome |

Ephemeral is a lifetime independent of ownership. Expiry requests reconciliation. It cannot confer deletion authority.

## Four transfer modes

![Migration and writer fencing](visuals/env-transfer.svg)

| Mode | Use and limit |
|---|---|
| Workspace Transfer | Transfer verified files and diffs. Restart tools on a compatible destination |
| Environment Reconstruction | Rebuild from lock and authorized inputs across architectures. Recompile native artifacts |
| Application Checkpoint | Resume a supported application version from validated logical progress |
| VM Snapshot Transfer | Require matching provider format, architecture, CPU features, device model, restore policy and secret exclusion |

For a planned move freeze input, checkpoint the Git base, working changes, authorized untracked manifest, lock, dependency references, task state, evidence, test results, pending operations and scoped context. Verify encrypted export and durable receipt outside the guest. Fence the previous writer, reconcile outstanding effects and reauthorize destination, residency, cost and grants. Provision a fresh attempt, restore, verify and issue the new writer epoch. Keep agent identity and task history. Never copy ambient credentials or claim process continuity after reconstruction.

If a laptop disappears, fence first and use the last acknowledged checkpoint. Disclose any gap. Preserve late edits as a separate recovery candidate. A returning runner cannot publish or renew the old lease. If no verified copy exists, hold dependent work and retain the source.

## Environment Center

All four built-in styles and extensions use the same scoped projections. Show actual isolation, owner, template, image, snapshot, health, spend, cleanup, quarantine and eligible Marsa deep link. Page history and subscribe only to visible rows. Attach read-only terminal, desktop, browser, files, logs, resources, network, processes, ports, test results, screenshots and timeline on demand. Stop capture at last detach except explicitly authorized recording. Execution continues.

![Viewer and control handoff](visuals/env-viewer.svg)

For takeover, wait for a safe point, pause automation, revoke its input lease and acquire an exclusive epoch. Deny input during an unresolved sensitive effect. On release or disconnect fence the human writer, inspect changes and revalidate grants and application state before resuming automation. Audit transitions without retaining sensitive frames.

## Three cleanup paths

![Reclaimable and protected bytes](visuals/env-cleanup.svg)

1. **Immediate.** Stop writes, collect results, verify export and check dirty data, references, owner and retention. Revoke temporary credentials, ports and networks promptly even on failure. Stop owned processes and remove eligible resources only with proof. Confirm absence before releasing capacity.
2. **Scheduled.** Dry-run expired cache entries, logs, images, snapshots and worktrees. Recheck references and revisions at deletion. Deduplicate shared bytes. Example eligible cache 12.4 GB, layers 8.6 GB and temporary files 4.2 GB total 25.2 GB. Protect edits 2.8 GB and user volumes 18.5 GB totaling 21.3 GB.
3. **Crash recovery.** Compare actual inventory with journal and ownership receipts. Retry confirmed pending steps idempotently. Quarantine uncertain orphans, isolate access and notify the owner. Preserve the last copy of any work. Never run global prune. Record unresolved bytes and retry deadlines.

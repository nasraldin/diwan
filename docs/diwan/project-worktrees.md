# Worktrees, isolation and safe reclamation

[Environment target](environment-provisioning.md) · Use reviewed locks, separate writable roots and trust-scoped caches.

[Projects](projects.md) · [Repository authority](project-git.md) · [Isolation](isolation.md) · [Storage simulator](visuals/README.md#try-the-project-examples)

## From the beta to the target

The [Go runner](../../node/internal/runner/home/worktree.go) guards paths, refuses existing branches for new tasks and uses a task worktree linked to a main clone. Preserve these fixtures and the [hardened Git contract](../14-security-and-privacy.md). The target uses managed repository storage outside the user's clone and independent writable roots per writing attempt. Preserve manual edits, untracked files and the user's checkout, index and Git metadata. Do not repoint an active beta worktree in place.

![Protected checkout and three isolated workspaces](visuals/pm-worktrees.svg)

[Linked worktrees](https://git-scm.com/docs/git-worktree) separate checkouts. They share repository administration. Restrict shared object storage to compatible principals in one trust domain. Use independent repositories or authorized snapshots across tenants and incompatible trust levels. Enforce filesystem and process boundaries, containers, microVMs, dedicated VMs or remote managed runners according to risk. Quotas and worktrees alone provide no security boundary.

Only a trusted Git broker may change shared metadata. Protect Git configuration, hooks, attributes, refs, credentials and administrative paths at OS level. Keep the hardened executable, fixed environment, explicit repository selection, path and link checks, driver restrictions and transport separation. Enforce the same boundaries for shells, plugins and direct processes. Deny untrusted execution where enforcement is unavailable. Preserve DIW-402 as a separate implementation concern.

## Lifecycle and pool

```mermaid
flowchart TD
    Request --> Reserve["Authorize and reserve"]
    Reserve --> Base["Verify pinned base"]
    Base --> Create["Create writable root"]
    Create --> Sandbox["Initialize isolation"]
    Sandbox --> Active
    Active --> Checkpoint --> Review
    Active --> Interrupted --> Checkpoint
    Review -->|Changes requested| Active
    Review --> Integrated --> Inspect["Check reclamation"]
    Inspect -->|Dirty or uncertain| Preserve["Preserve and quarantine"]
    Inspect -->|Eligible| Cleanup["Remove owned resources"]
```

| Pool state | Transition evidence |
|---|---|
| Available | Verified clean template, no private state |
| Preparing | Pinned dependencies and image digest |
| Reserved | Task, attempt, repository, runner, expiry and fencing generation |
| Active | One acknowledged writer with a fresh writable layer |
| Suspended | Verified checkpoint and wake condition |
| Reviewing | Immutable revision available to independent readers |
| Cleaning | Exclusive reclamation lease after writers drain |
| Quarantined | Unexpected files, stale identity, uncertain outcome or failed cleanup |
| Archived | Retained recovery references under policy |

Resolve an owned path under `.diwan/worktrees/<project>/<repo>/<attempt>`. Use server-issued filesystem-safe IDs. Reserve the path and branch transactionally. Recheck current generation on every privileged mutation. On transfer fence the prior attempt, preserve its snapshot, create a fresh workspace and resume only verified work. A stale runner may submit evidence for reconciliation but cannot publish.

Default cleanup to a dry-run inventory. Verify identity, expected ref, process exit, active leases, linked checkouts, dirty index, tracked, ignored and untracked changes, unpushed commits, verified backups, holds and retention. Preserve unknown content and require an authorized decision. Recheck under exclusive ownership immediately before removal. Remove only owned resources, verify the result and audit reclaimed bytes. Retry interrupted cleanup from its journal. Never blindly prune, reset or delete a failed workspace. A retention deadline only makes it eligible for inspection.

## Storage and performance

Share read-only base images, verified content-addressed dependencies and Git objects within scope. Key caches by trust domain, platform, architecture, toolchain, lockfile and digest. Verify provenance, prevent writes to shared entries and quarantine corrupt content. Prefer new writable layers and supported copy-on-write. Never reuse another identity’s writable state, installed credentials or surviving processes.

Use lazy checkout and diff generation, sparse paths, incremental repository indexing, shared scoped watchers, event coalescing, bounded Git process pools and incremental parsing. Rescan affected roots after watcher overflow. Schedule maintenance under budgets, suspend eligible idle environments and cap disk per project. Warm the pool only for likely authorized demand. Release speculative reservations under pressure.

![Independent clones and managed storage](visuals/pm-storage.svg)

For N compatible workers, history H, checkout W, dependencies D and shareable fraction f, estimate full clones as `N × (H + W + D)` and managed storage as `H + N × W + D × (f + N × (1 − f))`. At N=20, H=2 GB, W=1 GB, D=4 GB and f=80%, compare 140 GB with 41.2 GB. Exclude changing build outputs, logs and backups. Record measured disk blocks separately from apparent file sizes.

# Repository management and external systems

[Project delivery](devops-infrastructure.md) · Respect GitOps and reconcile drift before writes.

[Quality target](quality-review.md) · Validate trusted receipts and current approvals on the exact combined candidate.

[Projects](projects.md) · [Project lifecycle](../17-first-run-and-project-lifecycle.md) · [Connector contract](../platform/integrations-sync-and-migration.md)

## Boundaries

```mermaid
flowchart TB
    Project["Project engine"] --> Manager["Repository manager"]
    Policy["Policy and credentials"] --> Manager
    Manager --> Git["Git operations"]
    Manager --> Forge["Forge adapters"]
    Git --> Local["Local Git"]
    Git --> Remote["Authorized transport"]
    Forge --> GitHub
    Forge --> GitLab
    Forge --> Other["Other hosts"]
    Sync["Webhook and reconciliation"] --> Forge
```

Use modular Rust, hardened Git CLI for mutations, versioned provider adapters, SQLite local metadata and PostgreSQL team authority. Git owns versioned content. Diwan records intent, evidence, receipts and projections. Native file watchers sit behind a Rust interface. Bound Tokio jobs and use Rayon for CPU analysis. Compare `gix` with CLI for read-heavy operations under [qualification](project-benchmarks.md).

| Target | Integration boundary |
|---|---|
| GitHub and GitHub Enterprise | Native adapters with per-installation capability discovery |
| GitLab and GitLab Self-Managed | Native adapters with instance-specific checks |
| Bitbucket Cloud and Bitbucket Data Center | Distinct adapters |
| Azure DevOps | Repository and PR adapter |
| Gitea and Forgejo | Versioned adapters with explicit capability tests |
| Generic Git | Git transport, no assumed forge or CI API |
| Local repository | Offline refs and local verified integration |
| Non-Git project | Scoped filesystem or artifact delivery, no Git prerequisite |

Declare API versions, host identity, allowed endpoints, auth scopes, rate limits, branch protections, checks, review identities, queue and conditional merge capabilities. Negotiate by repository. Unsupported operations stay unavailable. Never degrade into an unprotected direct write.

Support monorepos, multiple repositories, nested repositories, submodules, Git LFS, sparse checkout, partial clone when supported, multiple remotes, fork-based work, policy-approved mirroring and local-only projects. Authorize every nested repository, object source and remote separately. Pin submodule revisions. Verify LFS object identity and distinguish pointer-only content. Fetch missing objects through approved transport outside local operations. Refuse incomplete snapshots when required content is missing.

## Branch policy and Git actions

Default to trunk-based development with short-lived branches. Also support GitHub Flow, GitLab Flow, GitFlow, release branches, fork-based development and custom rules. Keep target, naming, allowed merge methods, signing and retention in reviewed policy.

Use `diwan/POS-142-oauth-refresh` for a single branch. For competing solutions reserve the prefix and create `diwan/POS-142-oauth-refresh/candidate-a` and `diwan/POS-142-oauth-refresh/candidate-b` without a parent ref of the same name. If an ordinary branch exists, allocate a distinct prefix. Validate names, case collisions, ownership, expected base and current lease before creating refs. Never adopt an existing ref by name alone.

| Action | Default boundary |
|---|---|
| Read status or diff | Automatic within authorized scope |
| Create worktree | Automatic after resource reservation |
| Create branch | Automatic in a permitted namespace |
| Commit | Automatic after applicable checks, attribution and signing policy |
| Push task branch | Explicit delegation, expected remote revision and scoped credentials |
| Create draft PR or update PR | Delegated publication only |
| Approve own PR | Deny |
| Merge protected target | Verified integration and policy gates, no direct agent writes |
| Force push | Deny by default. Preserve recovery references before authorized history rewrites. |
| Delete user branch or discard user changes | Separate explicit human confirmation for the exact change |
| Modify branch protection | Administrator approval |
| Modify CI security policy | Security approval |
| Production release | Human gate by default, independent of merge |

Record actor, task, attempt, operation ID, expected refs, resulting object IDs, signing evidence and outcome. On lost response read the actual remote state and provider receipt before retrying. A non-matching result requires reconciliation. An offline operation remains pending until current remote rights and refs are confirmed.

## Coordinated change sets

![Four repositories and one delivery boundary](visuals/pm-repos.svg)

A change set owns the task link, dependency order, per-repository owner, base, head, candidate, checks, PR, integration receipt and compensation plan. Pin a version matrix and test combinations before publication. For example, expand the core API first, verify old clients, then update web and iOS and enable infrastructure routing last. Remove transitional behavior only after verified cutover and explicit scope.

Cross-repository updates can partially succeed. Freeze dependent steps, reconcile each receipt and preserve successful outcomes. If the iOS update fails, keep routing disabled, confirm existing clients still work and either repair forward or submit an independently reviewed compensating change. Do not report the whole set delivered until every required receipt and cross-repo check matches.

## External work management

Target GitHub Issues, GitHub Projects, GitLab Issues, GitLab Boards, Jira, Linear, Azure Boards, Trello, Asana, ClickUp, Notion and generic REST or webhooks. Retain the separate knowledge and migration connectors in the [integration contract](../platform/integrations-sync-and-migration.md).

Support Import Only, Export Only, Read Only, One-way Sync, Two-way Sync, External Authority and Diwan Authority. Scope by tenant, connector, entity and field. Example authority mapping gives Jira priority, Diwan assignment and GitHub PR status. A remote Done event cannot establish local quality evidence.

Authenticate deliveries. Deduplicate by source and delivery ID, preserve source revision and common baseline, prevent echo with origin and operation IDs and persist the cursor with applied changes. Reconcile delayed or missing events against current provider state. For divergent edits preserve both values and request resolution unless ownership resolves them. Reauthorize on retry, propagate tombstones, audit cutovers and isolate a failing connector.

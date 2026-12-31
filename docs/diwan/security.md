# Who authorizes an agent?

[Workflow automation](workflow-authority.md) · Separate workflow rights from business effects.

[Interaction Engine](interaction-authority.md) · Separate control, viewing and business authority.

[Infrastructure operations](infrastructure-authority.md) · Recheck the exact operation and reconcile unknown effects before delegation.

[Project delivery](devops-authority.md) · Retain locked production Ask and separate approval for bounded recovery.

[Quality target](quality-review.md) · Validate trusted receipts and current approvals on the exact combined candidate.

[Environment target](environments.md) · Resolve the boundary for each operation. A worktree cannot provide OS isolation.

[Project target](project-worktrees.md) · Protect the personal checkout and isolate each writing attempt.

[Session target](session-terminal.md) · Require independent terminal grants. A shared agent grants no shell access.

[Workspace target](ui-packages.md) · Install declarative data only. Review new behavior independently.

[Identity target](../diwan/identity-access.md) · Enforce tenant scope and current authority before reads, delivery, billing and effects.

[Recovery target](../diwan/recovery-trust.md) · Enforce current deletion and revocation records before restored reads.

[Distribution target](../diwan/distribution-updates.md) · Recheck trust and reconcile active work before version changes.

[Reliability target](../diwan/telemetry.md) · Keep bounded diagnostics private, reuse existing evidence and preserve independent mandatory audit.

[Communication target](../diwan/network-operations.md) · Check session authority independently of heartbeat traffic and bound diagnostics.

[Extension contract](tooling.md) · Filter discovery before loading schemas and reauthorize effects after delegation.

[Scoped object references and verified deletion](data-lifecycle.md) · ADR-0039

[Resource contract](resources.md) · A capacity reservation cannot authorize execution. Recheck local consent at dispatch.

[ADR-0037](../adr/0037-security.md) · FR-152–154 · DIW-1016 · Planned trust boundaries

![An agent can request work but only a trusted local runner can admit it.](visuals/device.svg)

Ahmed shares a backend agent with Posta. The team receives an advertised capability. It cannot browse his home directory, reuse his accounts, import his private memory or administer his Mac. A server administrator may further restrict sharing. Only the owner can expand the local grant through a trusted surface, and project restrictions still apply.

## Enrollment and local control

```mermaid
flowchart TD
    Owner["Local owner reviews device and server"] -.-> Grant["Select project, tools and expiry"]
    Grant -.-> Pair["Enroll distinct device and runner identities"]
    Pair -.-> Channel["Runner initiates authenticated encrypted channel"]
    Channel -.-> Request["Receive scoped, signed request"]
    Request -.-> Local{"Valid request and current local grant?"}
    Local -.->|No| Refuse["Deny and report scoped reason"]
    Local -.->|Yes| Check["Verify isolation, limits and lease"]
    Check -.-> Run["Execute inside approved boundary"]
    Run -.-> Report["Return permitted evidence only"]
    classDef default stroke-dasharray: 4 3
```

Verify the [runner identity guarantees](../adr/0015-runner-identity-and-channel.md) on the active channel. Reject unsupported peers before granting work. Confirm the pairing identity and project locally. Bind a single-use enrollment to its audience and expiry. Store device keys locally, rotate on compromise and revoke old sessions on removal. No general remote shell or inbound administration port. Verify request issuer, audience, freshness, task, operation ID, signature, policy revision and current lease. Deduplicate repeats. Reject unexpected revisions or clock uncertainty that prevents validation.

The local security agent is a trusted runner component outside the workload. It creates the restricted environment, meters usage, monitors descendants and stops access on withdrawal. Keep grant storage, updates and emergency controls inaccessible to workloads. Device discovery never enrolls a tool. Show last use, live jobs, upcoming expiries, data destinations and an immediate local stop.

![A sample sharing profile bounds CPU, memory, concurrent work and owner grants.](visuals/sharing.webp)

[Try device sharing](visuals/README.md#try-the-security-examples). The example grants one project 40% CPU, 8 GiB and two concurrent jobs. Also constrain supervisors, folder roots and operations, tools, model accounts, storage, time zone, days, charging, battery, thermal pressure, idle state, unattended operation and expiry. An extra folder requires an explicit local picker, exact rights and confirmation. If a required hardware or OS limit cannot be enforced, decline that placement. Never inherit SSH access, browser sessions, desktop input or system administration.

## Identity and trust

| Identity pair | Lifetime and boundary |
|---|---|
| User / organization | Authenticate the person and resolve current tenant membership separately. Removing membership terminates derived delegation |
| Device / runner | Hardware enrollment and service instance have different keys and revocation records. Reinstall requires fresh verification |
| Agent / supervisor | Persistent profile and temporary management assignment. A replacement receives no automatic increase in authority |
| Workload / execution | Ephemeral isolated principal and unique attempt with a fenced epoch. Destroy access when work ends |
| Tool / service | Pin tool version and schema. Bind service credentials to one intended audience and workload |
| Session / extension | Expiring authenticated interaction and independently verified package identity. Neither can impersonate the owner |

For Adam, Ahmed's agent, transfer the stable agent ID, approved project knowledge and confirmed task state. Recreate a workload and grants at the destination. Leave credentials and personal context behind. [Portable state](transfer.md) defines what can move.

| Evidence tier | Example | Consequence |
|---|---|---|
| T0 | External text or unknown artifact | Treat as data with provenance |
| T1 | New agent, tool or extension | Restricted evaluation and strong isolation |
| T2 | Approved agent revision | Eligible within its explicit scope |
| T3 | Managed runner with current verification | Eligible for matching organizational controls |
| T4 | Reviewed enforcement component | Narrow security duties, independent audit and controlled updates |

Record verifier, scope, evidence revision, expiry and revocation. Reassess after configuration or publisher changes. These are evidence categories, never additive privileges. Good history, trust tier and owner status do not replace a grant.

## Permission resolution

![A device veto overrides an automatic branch push.](visuals/permissions.webp)

[Compare five mandatory restrictions](visuals/README.md#try-the-security-examples). The example assumes a valid task grant. It illustrates only the final intersection.

```mermaid
flowchart TD
    Input["Typed operation and authenticated identity"] -.-> Role["Role, resource relationship and attributes"]
    Role -.-> Rules["Resolve catalog, scope overrides, locks and floors"]
    Rules -.-> Caps["Intersect capability, tenant, project, owner, device, task and runtime"]
    Caps -.-> Valid{"All mandatory facts available?"}
    Valid -.->|No| Deny["Refuse affected effect"]
    Valid -.->|Yes| Decision{"Effective mode"}
    Decision -.->|Off| Deny
    Decision -.->|Ask| Approval["Exact approval or independent quorum"]
    Decision -.->|Notify| Notice["Record notification obligation"]
    Decision -.->|Auto| Local["Local effect check"]
    Notice -.-> Local
    Approval -.->|Valid and current| Local
    Local -.->|Changed or expired| Deny
    Local -.->|Admitted| Receipt["Effect and scoped receipt"]
    classDef default stroke-dasharray: 4 3
```

1. Authenticate the actor and delegation chain. Combine role membership (RBAC), verified resource relationships (ReBAC), environment and sensitivity attributes (ABAC), an operation-specific capability and mandatory policy. A graph suggestion cannot supply authority.
2. Retain [existing precedence](../07-settings-and-policies.md#2-scopes-inheritance-locks) for ordinary settings. Apply mandatory restrictions afterwards. Off vetoes. Ask requires current approval. Notify creates a durable notification duty even if Ask also applies. Auto still needs grants. Missing authority, malformed policy, an unavailable required check or an undecidable request denies the effect.
3. Bind temporary permission to subject, tenant, project, supervisor, task, exact operation and input digest, resource, destination, expiry, allowed uses, data scope, budget and policy revision. Reserve use atomically with admission. Recheck revocation, identity, limits, scope, destination and epoch immediately before each effect. Replayed receipts do not consume a second use. Quarantine unknown outcomes.
4. A mandatory project denial survives every model, runner and sandbox. A device-only veto excludes that device. A different independently authorized host may act only after fresh checks, safe transfer and review of data location. Never shop for a weaker policy. Keep mandatory approvals on production, default-branch merge and sensitive changes. Agents cannot read secret values or alter binding rules.

## Granular actions

Extend the [single action catalog](../07-settings-and-policies.md). The following names illustrate target coverage. Reuse existing IDs and preserve locks. Register any new action with schemas, owner, risk, grant requirements and deny-by-default behavior before exposing it. Do not infer write from read, publish from write or execute from edit.

| Family | Operation examples | Bound resource |
|---|---|---|
| Files | files.read, files.write, files.create, files.delete, files.move, files.execute, files.export, files.write.sensitive | Enforced root, real file identity, both sides of a move, size and count |
| Git | git.clone, git.read, git.commit, git.push, git.pr.open, git.pr.review, git.merge, git.force_push, repo.settings.change | Account, repository, ref, candidate digest and branch protections |
| Network | network.http.read, network.http.write, network.domain.connect, network.internal.connect, network.external.upload, network.listen | Actual destination, method, direction, payload class and quota |
| Infrastructure | container.create, container.start, container.stop, vm.create, vm.destroy, kubernetes.read, kubernetes.apply, deploy.staging, deploy.production | Owned resource, namespace, environment, cost and artifact |
| Agents and knowledge | agent.create, agent.delegate, agent.change_model, memory.read, memory.write, memory.share, memory.promote, knowledge.export | Subject, scope, recipient, model residency and current evidence |

Example of a proposed grant, independent of wire format. A denied path wins even inside an allowed tree.

```yaml
action: files.write
scope:
  project: posta
  paths: ["src/**", "tests/**"]
deny:
  paths: [".env*", "**/.env*", ".github/workflows/**", "infrastructure/production/**", "**/credentials/**"]
limits:
  max_files_per_task: 100
  max_total_bytes: 50000000
execution:
  isolation: sandbox
  unattended: true
expires_in: 8h
```

Resolve against trusted directory handles and validate the actual opened target at use. Reject escaping links, reparse points, ambiguous case or normalization, stale handles and concurrent path replacement. Apply totals across descendants and retries. Validate removal and rename separately. A pattern match or CLI hook alone cannot enforce containment.

Continue to [environment selection](isolation.md), [data flows](data-trust.md) and [incident recovery](security-operations.md).

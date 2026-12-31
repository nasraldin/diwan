# Administration and employee lifecycle

[ADR-0046](../adr/0046-identity.md) · [Installation roles](../adr/0032-member-roles.md) · [Edition boundary](../23-editions-and-commercial-boundary.md)

## Roles and separation of duties

Preserve one installation role per person on an installation. Owner controls installation lifecycle and owner assignments. Admin manages allowed operations and subordinate roles. Member works in granted scopes. Viewer is read-only. Protect the last Owner transactionally, including concurrent removal, directory changes and demotion. Require a successor before voluntary departure. If a compromised last owner must be suspended, block access immediately and use verified ownership recovery. Never leave a compromised session active to satisfy a count.

Define the following as configurable scoped templates subject to installation ceilings. A title cannot make a Viewer a writer. Keep system operations, organization administration, project administration, data access, agent control and finance independently granted.

| Template | Responsibility and boundary |
|---|---|
| Organization Owner | Institutional ownership and successor approval within the organization |
| Organization Admin | Membership and organization settings within delegated limits |
| Security Admin | Policy and incident response without automatic project content access |
| Identity Admin | Directory and membership mappings without secret extraction |
| Billing Admin | Charges and quotas without code or chat visibility |
| Infrastructure Admin | Hosts and runners without automatic conversation access |
| Team Lead | Team assignments within granted projects |
| Project Manager | Project scope, milestones and ownership coverage |
| Human Supervisor | Intervene and delegate under current policy |
| Developer | Implement changes within permitted environments |
| Reviewer | Review evidence under independence constraints |
| QA Engineer | Test in approved environments |
| Guest | Narrow resource access with expiry |
| Auditor | Read permitted evidence without mutation |
| External Contractor | Contract-bound scope and end date |

## Joining

```mermaid
flowchart TD
  A[Expiring invitation] --> C[Verify identity and intended tenant]
  B[Directory provisioning] --> C
  C --> D[Accept or reconcile membership]
  D --> E[Apply reviewed team and project mappings]
  E --> F{Personal sharing requested?}
  F -->|No| G[Use organization resources]
  F -->|Yes| H[Local owner reviews exact scope]
  H -->|Decline| G
  H -->|Consent| I[Issue independent binding]
```

Bind single-use invitations to server, organization, intended identity, permitted role, inviter and expiry. Recheck inviter authority at redemption. Resolve duplicate joins idempotently. Prepare projects, teams, institution-owned agents, skills, tools, workspace styles, budgets, security policies and environment rights. No group mapping or invitation may share personal resources.

## Leaving Company A

![Ahmed leaves one organization](visuals/iam-exit.svg)

1. Commit suspension and increment the membership generation. Deny new authorization at the authority immediately.
2. Invalidate A's scoped sessions, refresh paths, delegations and sharing bindings. Preserve independent contexts, including B on the same server.
3. Stop new dispatch to that membership and notify connected clients and runners.
4. Fence old leases and reject late generations. Record last contact and pending cleanup.
5. Reconcile in-flight deployments, tool receipts, reservations and charges before any retry.
6. Move eligible work to an approved successor from the latest authorized checkpoint. Keep unrelated work running.
7. Retain project decisions, approved solutions, institutional workflows, tests, artifacts and audit. Replace custodians of institution-owned assets.
8. Rotate affected shared credentials and invalidate dependent grants. Keep personal identity, agents, private settings, skills, projects, subscriptions and secrets with their owner.
9. Track managed-device cleanup. Require short-lived offline rights and device-bound protection. Disallow sensitive downloads to unmanaged devices. Reapply policy before syncing or restoring. Mark disconnected erasure unconfirmed.
10. Issue a scoped report with timestamps, authority revisions, outstanding effects, successor, rotation status and unresolved copies. Retry pending steps idempotently.

```mermaid
sequenceDiagram
  participant A as Authority
  participant S as Supervisor
  participant R as Runner
  participant D as Device
  A->>A: Suspend membership and advance generation
  A->>S: Block dispatch and fence leases
  S->>R: Stop affected attempts
  alt Device reachable
    R-->>A: Return receipts and cleanup evidence
  else Device offline
    A->>A: Track unconfirmed copies
    D->>A: Reconnect and check current policy
    A-->>D: Refuse old session and require cleanup
  end
  S->>S: Reconcile before eligible reassignment
```

Rejoining creates a fresh membership generation. Never revive previous personal bindings or expired approvals. Preserve historical attribution under the applicable retention policy.

## Administration Center

![Company A dashboard](visuals/iam-admin.svg)

Expose these twenty modules through permission-filtered views. Filter counters and alerts as strictly as individual records.

| Area | Modules | Example check |
|---|---|---|
| Structure | Organization Overview, People, Teams, Groups, Projects | Flag missing project owners without exposing private projects |
| Access | Roles, Permissions, Policies, Identity Providers, Access Requests | Show expiring grants and approval independence |
| Execution | Agents, Devices, Runners, Resource Center, Cost Center | Attribute usage to the correct organization |
| Assurance | Security Center, Audit Center, Compliance Center, Knowledge Governance, Lifecycle Management | Trace membership, release review and incomplete offboarding |

Community includes multiple organizations and servers, ordinary teams, local authentication, passkeys, MFA, sharing, the vault, project permissions, supervisor delegation, isolation and local audit/export without commercial user caps. Enterprise adds corporate SSO, SCIM, directory synchronization, advanced delegated administration, centralized compliance reporting and cross-installation policy distribution. Keep the same policy checks if an optional integration disappears.

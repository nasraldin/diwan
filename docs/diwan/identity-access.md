# Effective access and tenant isolation

[ADR-0046](../adr/0046-identity.md) · [Security](security.md) · [Permission simulator](visuals/README.md#try-the-identity-examples)

## One Rust authorization engine

Combine RBAC for role ceilings, ABAC for time, actor and device attributes, ReBAC for membership and project edges, capabilities for narrow delegation, mandatory policy for constraints and just-in-time grants for temporary exceptions within those ceilings. Compile policies to versioned immutable rules. Missing scope, stale authority or any applicable denial wins. Never union permissions across organizations or combine two partial grants into a more powerful operation. An approval cannot supply a missing entitlement.

```mermaid
flowchart TD
  A[Verify session and audience] --> B[Resolve current membership and project]
  B --> C[Intersect role, binding and device limits]
  C --> D[Check purpose, isolation and budget]
  D --> E{Decision}
  E -->|Denied| F[Safe reason and audit]
  E -->|Approval required| G[Bind approval to exact request]
  G -->|Approved| A
  G -->|Expired or refused| F
  E -->|Allowed| H[Issue short lived capability]
  H --> I{Still authorized at effect?}
  I -->|No| F
  I -->|Yes| J[Execute once and record receipt]
```

Honor Off, Ask, Notify and Auto at the action boundary. Notify requires authorization. Revalidate an approval against principal, operation, input digest, destination, scope, revision and expiry. A supervisor cannot override local refusal. A human's permitted delegation cannot outlive their authority. Validate [every request](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), including subscriptions, messages, background work and effects on a persistent stream.

## Request evidence

Illustrative resolved context for an agent operation. Resolve the account, audience, action, actor chain, purpose and applicable grant from trusted records. Client-supplied IDs are selectors only.

```json
{
  "organization_id": "org_a",
  "membership_id": "membership_482",
  "team_id": "backend",
  "project_id": "posta",
  "agent_binding_id": "binding_142",
  "task_id": "task_782",
  "session_id": "session_12",
  "policy_revision": 42,
  "lease_generation": 8
}
```

Compare organization, membership, policy, grant and lease generations at reservation and mutation. Serialize revocation with authorization for new effects at the authority. On a revision mismatch discard cached permission and re-resolve. A missed invalidation cannot authorize a protected write. Require fresh online proof for privileged external effects. Reconcile an operation already sent. Local veto can only narrow execution.

Store a decision ID, scoped reason codes, applicable revisions, expiry and evidence references. Return a sanitized explanation with the next permitted action. Keep unrelated memberships, secrets and restricted policy details out of responses. Audit denials without providing a resource enumeration channel.

## Three placements

| Placement | Use | Isolation proof |
|---|---|---|
| Shared database and shared schema | Multi-organization default | Tenant-qualified keys, scoped repositories and PostgreSQL row-level security as defense in depth |
| Dedicated database | Stronger data separation | Resolve the connection from verified tenant routing and segregate backup authority |
| Dedicated installation | Independent operational boundary | Separate enrollment, keys, services, administration and recovery |

Use restricted runtime roles. Bind database scope per transaction and reset pooled connections before reuse. Reject missing scope on reads, writes, joins and background jobs. Explicit privileged maintenance uses a separate audited path. Key caches and cursors by server, tenant, principal, applicable scope and revision. Partition event streams, object paths, search and vector indexes, Neo4j traversal, local storage, encryption domains and backup sets. Apply authorization before ranking, counting, resolving relationships or delivering notifications.

Do not promise secrecy from a host operator with control of plaintext. If that threat is in scope, require independent key custody and client-side encryption for protected content. Restrict server search, indexing and inference accordingly. Reject placement if the required confidentiality cannot be enforced.

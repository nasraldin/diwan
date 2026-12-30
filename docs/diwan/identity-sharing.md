# Atlas · share an agent without transferring ownership

[Workflow automation](workflow-authority.md) · Separate workflow rights from business effects.

[Interaction Engine](interaction-authority.md) · Separate control, viewing and business authority.

[Session target](session-terminal.md) · Require independent terminal grants. A shared agent grants no shell access.

[ADR-0046](../adr/0046-identity.md) · [Runtime](runtime.md) · [Team grants](teams.md) · [Sharing lab](visuals/README.md#try-the-identity-examples)

## Four ownership forms

![Ownership and portability](visuals/iam-owners.svg)

| Form | Owner and portability | On departure |
|---|---|---|
| Personal Agent | Person controls identity, private configuration and permitted skills across devices. | End affected bindings. Retain the personal agent. |
| Organization Agent | Institution owns the identity. Assign custodians independently. | Replace the departing custodian and rotate delegated access. |
| Project Agent | Project controls authorized experience. Move only with approved project ownership and data scope. | Retain the agent and reassign supervision. |
| Shared Agent Template | Rights holder licenses a reviewed definition. Record version and provenance. | Each instantiation has fresh identity, credentials and empty private memory. Follow license and withdrawal terms. |

Require explicit selection and show owner, custodian and exit consequences before creation. A template is a reusable definition. Never present it as a live principal. Joining, sharing, changing model, paying for inference or appointing a supervisor cannot change ownership.

```mermaid
flowchart TD
  A[Inventory transferable assets] --> B[Preview included and retained items]
  B --> C{Rights and both parties confirmed?}
  C -->|No| D[Keep original ownership]
  C -->|Yes| E[Drain and fence old attempts]
  E --> F[Recheck manifest and owner revision]
  F --> G{Same trust boundary?}
  G -->|Yes| H[Commit versioned owner change]
  G -->|No| I[Accept scoped successor with private lineage]
  H --> J[Audit and reissue approved grants]
  I --> J
```

Bind approval to source, destination, scope, digest and expiry. Review licenses, memory, prompts, skills, secrets, pending work, costs and dependencies. Exclude sessions, credentials, private memory and third-party content without redistribution rights. For cross-authority moves stage an inert successor, keep the source fenced until acceptance is reconciled and retire only the transferred scope. Preserve private exclusions. On uncertainty never activate both or retry a transfer blindly. Reauthorize every destination binding.

## Sharing is off by default

![Atlas across three trust domains](visuals/iam-bindings.svg)

Start with **Capability Only** after affirmative consent. Bind a distinct opaque ID to owner, server, organization, team, project, supervisor, capability and expiry. Issue separate execution identities, sessions, isolated runtimes, tool profiles, memory namespaces, audit histories, resource budgets and model policies. The owner alone sees the cross-organization mapping. Do not expose a stable global agent ID to peers.

| Mode | What crosses the boundary |
|---|---|
| Capability Only | Named operation and permitted result |
| Agent Template | Reviewed definition under license |
| Skill Sharing | Selected versioned skill |
| Live Agent | Authorized requests to the owner's isolated executor |
| Compute Only | Isolated capacity with no personal agent access |
| Managed Agent | Institution-managed runtime under explicit custody |
| Temporary Delegation | One task or a bounded time window |
| Project-Scoped Agent | One project's execution context |
| Knowledge Contribution | Reviewed release with provenance |
| Dedicated Agent | Reserved execution identity and resources for one team |

| Example binding | Operations | CPU | RAM | Jobs | Monthly ceiling | Unattended |
|---|---|---:|---:|---:|---:|---|
| Company A · Posta backend | Read, edit, tests, branch and PR | 40% | 8 GB | 2 | $50 | Yes |
| Company B · Internal API | Read and review only | 20% | 4 GB | 1 | $15 | No |
| Open source · Public repo | Public read and suggestions | 10% | 2 GB | 1 | $5 | No |

These are explicit example grants. No production deployment by default. Bind file roots, network destinations, tool operations, authorized inference accounts, spend, schedule, timezone and local emergency stop. Never forward a personal subscription or key. Confirm provider terms. With a 12 GB device ceiling, three simultaneous full requests for 14 GB must queue or reroute eligible work. Reserve atomically against the device and correct organization before dispatch. Do not expose other tenants to explain contention.

Revoke a single binding without affecting the others. Invalidate descendant grants, fence its leases, close scoped sessions and scrub the sandbox. Hold uncertain effects for [reconciliation](recovery-continuity.md). A new grant requires new consent. The same agent may run concurrently only with verified isolation and available capacity.

## Nine memory scopes

![Knowledge release boundaries](visuals/iam-memory.svg)

Private belongs to the individual. Personal Agent is restricted to its personal context. Session and Task expire with their scopes. Project, Team and Organization require current membership and purpose. Approved Shared Knowledge names exact recipients. Public requires publication rights and license compliance.

A PostgreSQL lesson from A cannot enter B automatically. Source code, customer names, schema and incident details stay in A. A published general skill can be used under its license. A newly derived lesson needs provenance, rights review, explicit release and a clean destination copy. Redaction alone grants nothing. Intersect all source restrictions before retrieval and generation.

Apply the same rules to embeddings, vector results, graph edges, prompt caches, model context, tuned weights, tool outputs, logs, traces, notifications and backups. Never reuse a provider thread or ambient CLI configuration across bindings. Rebuild derived stores with current revocations. If provenance or isolation cannot be established, deny transfer.

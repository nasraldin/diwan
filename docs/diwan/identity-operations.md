# Identity operations and workspace switching

[Project target](project-operations.md) · Execution profiles never expand authority.

[Session target](session-operations.md) · Use the Session Center across styles and keep Balanced independent of installation.

[Workspace target](ui-operations.md) · Preserve independent style preferences across devices, memberships and installation presets.

[ADR-0046](../adr/0046-identity.md) · [Interactive examples](visuals/README.md#try-the-identity-examples) · [Benchmarks](identity-benchmarks.md)

## Ten features

| ID | Feature | Acceptance exercise |
|---|---|---|
| IAM-X1 | Personal Identity Vault | Link two verified servers locally and remove one without touching the other. |
| IAM-X2 | Organization Switcher | Change windows with requests pending and suppress stale results. |
| IAM-X3 | Agent Sharing Center | Edit and revoke Atlas in A while B keeps its separate grant. |
| IAM-X4 | Permission Simulator | Preview read, edit and production gates without executing a tool. |
| IAM-X5 | Access Explainability | Report the blocking constraint and permitted next action without disclosing other tenants. |
| IAM-X6 | Privacy Dashboard | Inspect recipient, last use, expiry, destinations, limits and emergency stop. |
| IAM-X7 | Temporary Access Manager | Expire purpose-bound rights during an active subscription. |
| IAM-X8 | Smart Offboarding | Preserve project knowledge and reconcile pending actions after departure. |
| IAM-X9 | Organization Policy Templates | Preview versioned changes and reject escalation above installation or device limits. |
| IAM-X10 | Cross-Organization Conflict Detector | Detect overcommitted capacity locally without publishing the other consumer's identity. |

![Workspace switcher](visuals/iam-switch.svg)

## Context lifetime

Pin favorites, offer keyboard quick switch and allow independent windows with per-organization language, theme, style and notifications. Majlis remains the initial default. Allow Studio for work, Marsad for monitoring and Rukn for focus. Maintain independent navigation, drafts, clipboard export rules, task subscriptions and authentication context. Never redirect an in-flight mutation to the newly active organization.

```mermaid
flowchart TD
  A[Select context] --> B[Advance window generation]
  B --> C[Clear prior visible data]
  C --> D{Valid scoped session?}
  D -->|No| E[Request sign-in]
  D -->|Yes| F[Load bounded first page]
  F --> G{Context still current?}
  G -->|Yes| H[Render permitted results]
  G -->|No| I[Discard stale response]
```

Optional unified search requires explicit selection of destinations. Show where the query will go. Query each authority independently, then combine permitted results locally with source labels and no shared index. Recheck before opening. Personal dashboards aggregate permitted indicators locally only. Hide sensitive notification previews on lock. Suspending a view releases local subscriptions without cancelling server work.

![Privacy dashboard](visuals/iam-privacy.svg)

## Proposed CLI

Target grammar only. See [current commands](../user-guide/README.md#command-line) for the beta. Resolve names within the selected verified server. Show server and organization before sensitive changes. Require explicit target in automation and reject ambiguous names, missing approvals or changed plan revisions.

```text
diwan identity list
diwan identity inspect
diwan identity link
diwan identity unlink
diwan auth login
diwan auth logout
diwan auth sessions
diwan auth revoke
diwan org list
diwan org create
diwan org join
diwan org switch company-a
diwan org inspect
diwan org leave
diwan team list
diwan team create backend
diwan team members backend
diwan team invite
diwan team remove
diwan agent share atlas --org company-a --team backend --project posta --profile developer --dry-run
diwan agent shares atlas
diwan agent unshare atlas --org company-a
diwan access list
diwan access request
diwan access review
diwan access explain --agent atlas --project posta --action deploy
diwan admin users list
diwan admin memberships list
diwan admin policies list
diwan admin offboard ahmed --org company-a --dry-run
diwan admin audit
diwan admin security
```

A dry run cannot issue a grant. Redact structured output and exclude private account inventories from remote telemetry. Use the same action IDs, consent and receipts as desktop, web and supervisor requests.

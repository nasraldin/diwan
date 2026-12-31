# Integrations, synchronisation and migration

[Project connectors](../diwan/project-git.md#external-work-management) extend the adapter targets and define field ownership and reconciliation.

**Status:** accepted Community scope; not implemented. Requirement FR-70. The existing code-host package is a scaffold. [Edition boundary](../23-editions-and-commercial-boundary.md) · [Project lifecycle](../17-first-run-and-project-lifecycle.md).

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#connectors-sync-and-migration). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

## 1. Connector responsibilities

Community includes connectors for Jira, Confluence, GitHub, GitLab, Azure DevOps and Linear. Each connector states which records and operations it supports. A connector for work items does not automatically implement that service's repository, CI or document APIs.

| Connector concern | Responsibility |
|---|---|
| Code host | Repository provisioning, branches, change requests, checks and merge |
| Work system | External work items, links, comments and status mappings |
| Knowledge source | Documents and attachments with source references and permissions |
| Sync engine | Stable mappings, cursors, conflict detection, retries and loop prevention |
| Migration engine | Import plan, validation, reconciliation, export and recovery |

Keep credentials local to the authorised installation or runner according to the connection's role. Honour project access, secret storage and provider terms. External services may require the user's own subscription; no connector is required for local Community workflows.

## 2. Import and two-way sync

Before the first write, show the source, destination, supported fields, authority mapping and proposed changes. Record external IDs separately from Diwan IDs. Define which system controls each field or state; “two-way” must not mean both can silently overwrite the same value.

- Preserve source references and mapping versions.
- Detect concurrent edits and offer an explicit conflict-resolution flow.
- Deduplicate webhook/poll events and prevent write-back loops.
- Resume from stored cursors after disconnects; respect provider rate limits.
- Distinguish an unknown delivery outcome from a definite refusal before retrying a write.
- Never execute an imported task until readiness, project access and action policy allow it.
- Show unsupported fields, permissions and unavailable attachments in an import report.

Git and the configured CI system remain authoritative for repository and check results. For work-item fields, the accepted mapping identifies the authority. Diwan's native board is authoritative when no external sync controls those fields.

## 3. Full migration

Community supports full project migration within a connector's documented scope, not just a sample import. A migration includes discovery, a preview/dry run, transfer, reconciliation and a cutover decision. Report excluded records and unmapped fields; never call a migration complete merely because the API requests succeeded.

Preserve relationships, comments and attachments where the source exposes them and permissions allow. Export the mapping and results in open formats. Keep source data intact unless a separately authorised action changes it. A failure needs a resumable checkpoint and a recovery plan; no automatic deletion of the original project.

A startup may import Jira, run approved tasks, synchronise progress back and eventually move completely to Diwan using Community. Enterprise can coordinate the same process across departments, distribute connector policy, govern credentials and produce organisation-wide reconciliation/compliance reports. It does not own the ordinary connector, sync or migration engine.

## 4. Decisions and evidence

Choose connector schemas, provider-version support, field mappings and conflict rules per integration before coding. Verify a repeatable import, duplicate event, concurrent change, reconnect, deleted/revoked source record, partial attachment failure and full migration reconciliation. Show that one broken connector does not block unrelated local projects.

## Detailed integration semantics

The approved [connector, sync and migration specification](connector-sync-and-migration.md) defines five modes, three-way field ownership, polling, fenced coordination, permission-aware documents and cutover. Implementation tasks DIW-735–739 extend the code-host scaffold without conflating work items with PR/CI operations.

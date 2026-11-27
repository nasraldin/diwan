# Connector modes, synchronisation and migration

**Status:** approved target requirements; not implemented. Community scope. This specification does not claim runtime support.

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#connectors-sync-and-migration). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

The [Integration Hub overview](integrations-sync-and-migration.md) owns connector categories. This page defines execution semantics; ordinary connectors/sync/migration are Community.

## Five modes

| Mode | Authority |
|---|---|
| Read-only | External source owns records; Moca Studio mirrors authorised context |
| External-managed | External source owns business work; Moca Studio writes configured progress |
| Collaborative | Explicit per-field ownership governs both directions |
| Moca Studio-managed | Moca Studio owns work; selected information goes outward |
| Migrated | Reconciled cutover makes Moca Studio authoritative |

Federation can show several sources under these modes; matching titles are not identity. Preserve external IDs/URLs/revisions, mappings, custom types/fields, hierarchy, dependencies, comments, attachments and original values. Imported tasks must pass readiness, ownership, permission and dependency checks before agent assignment. Technical subtasks do not become external issues unless configured.

Cloud and Data Center Jira/Confluence need separate capabilities. GitHub/GitLab work APIs are distinct from code-host/CI APIs. Confluence pages enter a permission-aware document hierarchy, not one board task per page. Stage Azure DevOps/Linear and further providers; CSV/JSON gives a portable offline path. Source restrictions must survive document links and retrieval.

## Durable sync

One fenced coordinator per connection/project controls a PostgreSQL inbox/outbox and cursors. Compare the previous common fields with current external and local fields; apply authority rules or raise a conflict. Never use unqualified last-write-wins. Deduplicate delivery and suppress echoes from Moca Studio's own writes. Polling works behind a firewall; inbound webhooks are optional.

Handle pagination, rate limits, cursor expiry, backoff and full reconciliation. Unknown write outcome needs targeted verification before retry. Preserve attempted versus confirmed updates. External deletion/revocation must tombstone or restrict access without silently destroying local work. Remote operations use the node holding scoped credentials; agents submit typed progress/transition intents, not arbitrary API calls with a token.

Business board status differs from agent attempt status. Map claims/blockers/PRs/QA/release/deployment/business acceptance independently to provider-valid transitions. No universal Jira status names are assumed.

## Full migration

Discover → preview mappings/losses → initial import → validate counts/hierarchy/attachments → reconcile delta → approved authority cutover → retain fallback/export manifest. Expose inaccessible records and fidelity limits for authorship/timestamps/history/permissions. Final reconciliation must precede cutover. Keep source data intact; migration does not automatically delete external records. Partial imports/checksum failures remain resumable, not completed.

Acceptance: repeated import, duplicate/echo delivery, concurrent field edits, offline polling, unknown write response, restricted page, attachment failure and reconciled cutover without source deletion. Tasks: DIW-735–739.

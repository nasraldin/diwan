# Work-system connectors, sync and migration Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../../AGENTS.md) and the [engineering standards](../../../engineering/engineering-standards.md). One task (`P..`) is one pull request; the session that owns the task makes every change itself ([agent governance §7](../../../engineering/agent-governance.md#7-subagents-and-delegation)). No skill is required: none is adopted ([AI skills](../../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax; find each task's components and diagrams in the [traceability map](../../../architecture/traceability.md#platform-plan-tasks).

**Goal:** Import and execute eligible work, synchronise field-owned changes and reconcile an explicit migration cutover.

**Architecture:** Extend the existing modular server, runner and desktop. Keep authoritative work and policy separate from model judgement and derived knowledge. Implement vertical slices with versioned contracts; create packages only when an actual shared consumer warrants them.

**Tech Stack:** TypeScript connector SDK and durable inbox/outbox over PostgreSQL.

**Spec:** [FR-64–89](../../../02-product-requirements.md#218-approved-detailed-platform-requirements), [ADR-0016–0019](../../../adr/README.md) and the [platform specifications](../../../platform/), and the [master plan](README.md).

**Plan status:** approved for documentation and staged delivery on 10 November 2026. Runtime support and remaining task-level design choices are not implied. Permanent task keys: DIW-701–744, mapped in docs/15.

## Global constraints

- Owner decision, 10 November 2026: keep PostgreSQL and Temporal as the core, and use Neo4j for graph knowledge. Open-source Temporal can be self-hosted in production without a paid licence; Temporal Cloud is optional. The current embedded start-dev configuration is for development; production service configuration is separate operational work, not an Enterprise licence upgrade. SQLite migration and a replacement local executor are removed from scope. Other pending decisions and runtime implementation remain separate.
- Current source baseline: `aceb2d0`; documentation branch before this plan: `d40450f`. Rebase/read current source before executing any task.
- Preserve Node `>=26.13.0`, pnpm `12.18.0`, current TypeScript/catalog pins and existing package names unless a separately accepted decision changes them.
- Community is Apache-2.0, independently buildable/self-hostable and has no commercial user/project/runner/test quota. Enterprise implementation remains in a separate repository.
- Use TypeScript except the existing SwiftUI client; any new guest language needs an accepted exception.
- Natural British English and natural Modern Standard Arabic; glossary terms, logical CSS, accessible EN-LTR/AR-RTL light/dark states; code/IDs/data retain correct direction.
- Existing `AutonomyMode` values remain `off`, `ask`, `notify`, `auto`. Proposed `AutomationPreset` values are `assisted`, `supervised`, `autonomous`.
- Existing policy scope resolution uses specific overrides with locks/floors. Add mandatory restriction intersection explicitly; do not silently change `decide()` semantics.
- Current board columns and RunState remain unchanged unless a separately reviewed migration is accepted. Agent completion is not business acceptance.
- Mandatory Community infrastructure must have an approved open-source/self-hosted path. Optional external tools/SDKs retain their own terms; no unverified bundling or silent licence acceptance.
- Commands below are instructions for the implementation stage, not recorded results. Each task records the commands it actually ran, and their results, as evidence; `pnpm verify` must pass before a task is done.
- Work only on the task branch, update/commit root HANDOFF, sign off commits, keep accepted ADR history, never expose secrets and never push to main.
- Dependencies, runtime migrations, `.github/**`, `deploy/**` and `infra/**` require explicit task scope. They are not authorised by generic scaffolding steps.

## Review focus

1. A user loses connectivity midway through an external write: preserve uncertain outcome and reconcile before retry (P15/P37/P44).
2. A disposable environment holds the only copy of work: block deletion until export is verified (P08).
3. Access is revoked after preview/index data was cached: recheck access and invalidate derived caches (P21/P28/P30/P36).
4. A required device/test environment is unavailable: report unsupported/not-run and fail the required gate (P17/P18/P20).
5. A narrow child rule/preset conflicts with a mandatory local restriction: deterministic denial at the side-effect boundary (P03/P18).

---

## Domain boundary

Import and execute eligible work, synchronise field-owned changes and reconcile an explicit migration cutover. Each task below extends the current monorepo rather than creating independent services by default. Read the master dependency gates before execution.

## P35: Define work/document connector SDK and integration modes

**Task key:** DIW-735

**Depends on:** P04, P03
**Traceability:** REV-38; DIW-201/202 partial overlap; FR-70
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/integration.ts`
- `apps/server/src/integrations/connector.ts`
- `apps/server/src/integrations/mappings.ts`
- `apps/server/src/integrations/mappings.test.ts`
- `apps/desktop/src/renderer/integrations/setup.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Canonical work/readiness, permission-aware documents and external identity metadata.
- **Produces:** WorkConnector.discover(scope: ConnectorScope): Promise<ConnectorCatalog>; readChanges(cursor: ConnectorCursor): Promise<ConnectorChangePage>; applyIntent(intent: ConnectorIntent): Promise<ConnectorWriteResult>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- read_only_mode_forbids_writeback: UI and backend agree.
- custom_field_and_hierarchy_survive_mapping: provider-specific values retained.
- confluence_page_is_document_not_task: document hierarchy preserved.
- unsupported_transition_is_explicit: capabilities cannot be inferred from generic update support.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define five modes read-only/external-managed/collaborative/Diwan-managed/migrated and per-field authority.
- [ ] **4.** Persist connection/project/provider identity mappings, external revision, URLs, cursors and mapping versions.
- [ ] **5.** Keep code-host repository/PR APIs separate from work-item/document APIs; share auth only within scoped grants.
- [ ] **6.** Build mapping preview including unsupported fields/history/permission restrictions.
- [ ] **7.** Keep SDK public and connector operations typed; agents receive intent tools, never arbitrary token access.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/integrations/mappings.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P36: Implement Jira progress and permission-aware Confluence ingestion

**Task key:** DIW-736

**Depends on:** P35, P26, P24
**Traceability:** REV-39; FR-70
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/server/src/integrations/jira-cloud.ts`
- `apps/server/src/integrations/confluence-cloud.ts`
- `apps/server/src/integrations/atlassian.test.ts`
- `apps/server/src/integrations/document-access.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Connector scope, mapping, approved intents, external permissions and source references.
- **Produces:** JiraCloudConnector implements WorkConnector; ConfluenceCloudConnector implements DocumentConnector.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- unready_jira_task_not_dispatched: missing requirements/dependencies remain needs-review.
- qa_pass_does_not_imply_business_done: approved event mappings control transitions.
- restricted_page_content_not_exposed_via_link: task visibility cannot expand source permissions.
- pagination_partial_failure_retains_cursor: resumed import is idempotent.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Verify current official API/auth/terms for exact supported Cloud services before coding.
- [ ] **4.** Import selected issues/epics/iterations/custom fields/comments/attachments with permanent IDs and capability reports.
- [ ] **5.** Map validated progress, PR and QA evidence to allowed workflow transitions/comments.
- [ ] **6.** Import authorised Confluence page trees/revisions/attachments into knowledge documents with source ACL provenance.
- [ ] **7.** Treat Data Center as separate provider implementations, not a Cloud URL substitution.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/integrations/atlassian.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P37: Build durable sync and three-way conflicts

**Task key:** DIW-737

**Depends on:** P35, P36, P15 for remote coordinator fencing
**Traceability:** REV-40; FR-70
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/server/src/integrations/inbox.ts`
- `apps/server/src/integrations/outbox.ts`
- `apps/server/src/integrations/merge.ts`
- `apps/server/src/integrations/coordinator.ts`
- `apps/server/src/integrations/sync.test.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** External/current/local records, last common field snapshot, authority mapping and connector revisions.
- **Produces:** mergeFields(input: ThreeWayMergeInput): FieldMergeResult; processConnectorEvent(event: ConnectorEvent): Promise<SyncOutcome>; reconcileConnection(input: ReconcileConnection): Promise<ReconciliationReport>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- duplicate_webhook_processed_once: inbox identity stable across retries.
- writeback_echo_does_not_loop: own observed write resolves without another equivalent write.
- concurrent_description_edits_create_conflict: no implicit last-write-wins.
- unknown_write_result_verified_before_retry: avoid duplicate comments/transitions.
- offline_polling_recovers_without_public_listener: cursor/reconciliation catches missed changes.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Persist incoming dedup key and local/outgoing event atomically with state changes.
- [ ] **4.** Compare previous common/current external/current local values under per-field ownership.
- [ ] **5.** Fenced single coordinator per connection/project; send through scoped node holding credentials.
- [ ] **6.** Implement rate-limit/backoff, pagination, cursor expiry/full reconciliation and source deletion/revocation handling.
- [ ] **7.** Expose conflicts and attempted/confirmed write outcomes; preserve local work on rejected external transitions.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/integrations/sync.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P38: Migrate with reconciliation and explicit authority cutover

**Task key:** DIW-738

**Depends on:** P37
**Traceability:** REV-41; FR-70
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/server/src/integrations/migration.ts`
- `apps/server/src/integrations/migration.test.ts`
- `apps/server/src/integrations/reconciliation-report.ts`
- `apps/desktop/src/renderer/integrations/migration.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Connector catalog/mappings, imported identities, last sync state and source permission scope.
- **Produces:** planMigration(input: MigrationRequest): Promise<MigrationPlan>; reconcileMigration(id: string): Promise<MigrationReport>; cutoverMigration(input: ApprovedCutover): Promise<CutoverResult>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- attachment_or_count_mismatch_blocks_complete: API success alone is insufficient.
- unrecreatable_history_is_reported: preserve originals/references and explicit loss report.
- final_delta_required_before_cutover: authority cannot switch on a stale snapshot.
- source_never_auto_deleted: migration has no destructive source cleanup side effect.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Inventory counts, hierarchies, custom fields/users/workflows/attachments/docs and unsupported fidelity.
- [ ] **4.** Preview mappings; import initial snapshot idempotently and checkpoint progress.
- [ ] **5.** Validate counts/relationships/checksums where feasible; report inaccessible records distinctly.
- [ ] **6.** Coordinate accepted change freeze or bounded delta process; require admin approval for authority switch.
- [ ] **7.** Export migration manifest, unresolved report and fallback state; reconcile retries after interrupted cutover.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/integrations/migration.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P39: Add remaining work systems and offline import/export

**Task key:** DIW-739

**Depends on:** P35, P37
**Traceability:** REV-42; DIW-201/202; FR-70
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/server/src/integrations/github-work.ts`
- `apps/server/src/integrations/gitlab-work.ts`
- `apps/server/src/integrations/ado.ts`
- `apps/server/src/integrations/linear.ts`
- `apps/server/src/integrations/offline.ts`
- `apps/server/src/integrations/providers.test.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** WorkConnector/DocumentConnector conformance fixtures and approved provider scopes.
- **Produces:** Provider-specific connectors implementing declared read/write/document capabilities; importWorkArchive(input: WorkArchiveImport): Promise<ImportReport>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- codehost_pr_support_not_mistaken_for_issue_sync: capability declarations separate.
- self_hosted_api_difference_exposed: unsupported hierarchy/fields do not vanish.
- csv_json_import_preserves_external_identity: repeat import has no duplicate tasks.
- multi_source_federation_has_explicit_authority: same title is not identity.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Implement GitHub Issues/Projects and GitLab issues/boards/MRs evidence links with current API capability checks.
- [ ] **4.** Add Azure DevOps/Linear then Jira/Confluence Data Center with sandbox conformance fixtures.
- [ ] **5.** Provide CSV/JSON portable import/export with validation and source/mapping manifests.
- [ ] **6.** Schedule Notion/Trello/ClickUp/Asana/YouTrack/Redmine/OpenProject as individual demand-led adapters, using the same contract; no first-release promise.
- [ ] **7.** Run `pnpm --filter @diwan/server exec vitest run src/integrations/providers.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **8.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **9.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

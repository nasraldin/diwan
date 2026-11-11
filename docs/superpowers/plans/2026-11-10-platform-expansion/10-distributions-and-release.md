# Distributions, platform coverage and release Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../../AGENTS.md) and the [engineering standards](../../../engineering/engineering-standards.md). One task (`P..`) is one pull request; the session that owns the task makes every change itself ([agent governance §7](../../../engineering/agent-governance.md#7-subagents-and-delegation)). No skill is required: none is adopted ([AI skills](../../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax; find each task's components and diagrams in the [traceability map](../../../architecture/traceability.md#platform-plan-tasks).

**Goal:** Keep Community independent, define optional commercial extension behaviour and verify the supported platform matrix.

**Architecture:** Extend the existing modular server, runner and desktop. Keep authoritative work and policy separate from model judgement and derived knowledge. Implement vertical slices with versioned contracts; create packages only when an actual shared consumer warrants them.

**Tech Stack:** Existing build/client foundations; public versioned extension contracts; separate commercial implementation.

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

Keep Community independent, define optional commercial extension behaviour and verify the supported platform matrix. Each task below extends the current monorepo rather than creating independent services by default. Read the master dependency gates before execution.

## P40: Define public extension loading and Community independence

**Task key:** DIW-740

**Depends on:** P02; stable domain interfaces from implemented slices
**Traceability:** REV-43; FR-72–75; docs 23/24
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/extension.ts`
- `apps/server/src/extensions/manifest.ts`
- `apps/server/src/extensions/host.ts`
- `apps/server/src/extensions/host.test.ts`
- `docs/24-extensions-and-distributions.md`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Versioned public capability contracts, runtime authorisation and extension metadata.
- **Produces:** validateExtension(manifest: ExtensionManifest, host: HostApiVersion): ExtensionValidation; loadExtension(input: ExtensionLoadRequest): Promise<ExtensionHandle>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- community_boots_without_enterprise_or_license: no private import or entitlement lookup in CE core.
- incompatible_api_rejected_before_load: migration cannot run from unsupported module.
- extension_cannot_bypass_backend_policy: installed module does not gain universal access.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define manifest identity/version/API compatibility, declared services/views/permissions and lifecycle.
- [ ] **4.** Start with trusted/admin-installed extensions; distinguish in-process trusted code from sandboxed untrusted plugins explicitly.
- [ ] **5.** Keep public contracts Apache-2.0 and private implementation outside this repository.
- [ ] **6.** Define module-owned schema/export semantics, upgrade/disable recovery and public UI registration.
- [ ] **7.** Add dependency-graph/clean-build evidence when implementation begins; do not require a placeholder Enterprise module.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/extensions/host.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P41: Specify and implement safe offline Enterprise licensing

**Task key:** DIW-741

**Depends on:** P40; separate commercial task approval
**Traceability:** REV-44; Commercial scope; no CE runtime implementation now
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `docs/24-extensions-and-distributions.md`
- `commercial-repository: licensing/activation.ts`
- `commercial-repository: licensing/entitlements.ts`
- `commercial-repository: licensing/expiry.test.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Public extension manifest/version and adopted commercial contract requirements.
- **Produces:** Enterprise-only validateOfflineLicense(input: SignedLicense, clock: LicenseClock): EntitlementState; planExpiryRecovery(input: EntitlementTransition): RecoveryPlan.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- offline_activation_and_renewal_need_no_cloud: verified signed material works air-gapped.
- expiry_preserves_project_read_export: CE engineering/data access remains available.
- clock_rollback_handled_by_documented_policy: expiry cannot corrupt data or silently expand permissions.
- inflight_commercial_work_has_safe_terminal_path: no abandonment of partially applied governance change.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Choose signing, key rotation, activation binding, renewal, expiry/grace and recovery semantics through an ADR.
- [ ] **4.** Keep licensing data/module code private; core authorisation is not a commercial entitlement check.
- [ ] **5.** Enforce Enterprise entitlements in module backend and UI consistently.
- [ ] **6.** Provide downgrade/export/run-completion rules and tested restore procedures; no prices invented by implementation.
- [ ] **7.** Run `pnpm --filter @diwan/contracts exec vitest run ` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **8.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **9.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P42: Stage Enterprise governance modules without closing Community

**Task key:** DIW-742

**Depends on:** P40; relevant CE domains stable
**Traceability:** REV-45; Commercial scope
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `docs/23-editions-and-commercial-boundary.md`
- `commercial-repository: identity/`
- `commercial-repository: fleet/`
- `commercial-repository: portfolio/`
- `commercial-repository: compliance/`
- `commercial-repository: connector-governance/`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Public domain interfaces and accepted edition allocation.
- **Produces:** Separately reviewed commercial module plans for corporate SSO/SCIM, hierarchy, central policy/fleet, compliance/retention and portfolio/reporting.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- ordinary_project_roles_work_without_sso: basic security stays Community.
- connector_and_full_project_migration_work_without_governance: generic functionality not paywalled.
- node_count_does_not_disable_community: no artificial execution/collaboration quotas.
- central_policy_distribution_never_weakens_local_safety: mandatory checks still apply.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Prioritise real organisational needs after Community usage; split each commercial module into its own design and executable plan.
- [ ] **4.** Define identity mapping/provisioning and central administration separately from core authentication.
- [ ] **5.** Add fleet inventory/upgrade campaigns/approved catalogs with delegated audit controls.
- [ ] **6.** Define portfolio/compliance reporting from permission-aware evidence; local audit/export remains CE.
- [ ] **7.** Scope support/releases/training/service offerings independently from runtime feature gates.
- [ ] **8.** For documentation, validate local Markdown paths/headings and run `git diff --check`. For a commercial task, use the commercial repository’s agreed test command after its own implementation plan is accepted. Do not invent a passing result.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P43: Verify cross-platform clients and bilingual product flows

**Task key:** DIW-743

**Depends on:** P06, P13, P18, P22, P25, P29, P34, P38 as each ships
**Traceability:** REV-46; DIW-301–309/503/512–516/601–605; Notch track
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/desktop/src/main/safe-storage.ts`
- `apps/desktop/src/main/paths.ts`
- `apps/desktop/src/renderer/route.ts`
- `packages/i18n/src/locales/en.json`
- `packages/i18n/src/locales/ar.json`
- `docs/screens/README.md`
- `docs/15-roadmap-and-tasks.md`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Supported OS/architecture/provider matrix and each domain API.
- **Produces:** Release evidence manifest for desktop target combinations and staged web/iOS/Android client tasks.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- ar_mixed_code_direction_is_readable: paths/IDs/code remain isolated LTR.
- windows_process_cancel_cleans_tree: process lifecycle is platform-specific.
- linux_wayland_and_x11_status_explicit: tested desktop sessions are named.
- mobile_approval_rechecks_server_scope: notification delivery does not authorise an action.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define build/sign/update/rollback and credential-store implementations for each supported OS.
- [ ] **4.** Complete domain routes and project navigation through existing shell/IPC rather than replacing the desktop shell.
- [ ] **5.** Update EN/AR copy with glossary/native writing review and accessible light/dark layouts.
- [ ] **6.** Map web/iOS remote controls to existing DIW-301–309/503; preserve auth/revocation and offline result semantics.
- [ ] **7.** Keep Android client DIW-601–605 separately staged; target Android QA may ship earlier. Preserve Notch/text/language roadmap work without claiming it is implemented.
- [ ] **8.** For documentation, validate local Markdown paths/headings and run `git diff --check`. For a commercial task, use the commercial repository’s agreed test command after its own implementation plan is accepted. Do not invent a passing result.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P44: Close observability, backup and upgrade recovery

**Task key:** DIW-744

**Depends on:** All stateful slices before their release
**Traceability:** REV-01/43/46; DIW-115/502/510; FR-73
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/server/src/logger.ts`
- `apps/runner/src/redact.ts`
- `apps/server/src/operations/backup.ts`
- `apps/server/src/operations/restore.test.ts`
- `docs/14-security-and-privacy.md`
- `docs/13-tech-stack.md`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** PostgreSQL/Temporal state, Neo4j snapshot/projection manifests, artifact manifests, run/attempt/project identities and secret references.
- **Produces:** exportNodeState(input: BackupRequest): Promise<BackupManifest>; restoreNodeState(input: RestoreRequest): Promise<RestoreReport>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- backup_restore_retains_identity_and_artifact_links: counts/digests verified.
- redaction_applies_to_logs_traces_reports: secrets not reintroduced by new adapters.
- unknown_external_side_effect_reconciled_after_restore: rollback does not duplicate a deployment/writeback.
- upgrade_failure_keeps_recoverable_prior_state: no partially applied silent downgrade.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Correlate logs/metrics/traces with project/task/run/attempt/runner/operation without secret values.
- [ ] **4.** Keep telemetry local/exportable and optional remote sinks; no mandatory hosted observability.
- [ ] **5.** Back up transactional state, keys through approved secure procedure, artifact manifests and engine recovery metadata consistently.
- [ ] **6.** Define quiescence, version compatibility, migration forward/restore and user-visible recovery status.
- [ ] **7.** Specify dependency/licence/SBOM checks as explicit later tooling tasks; .github/deploy/infra changes need their own approved scope.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/operations/restore.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

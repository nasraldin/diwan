# Infrastructure, environments and releases Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../../AGENTS.md) and the [engineering standards](../../../engineering/engineering-standards.md). One task (`P..`) is one pull request; the session that owns the task makes every change itself ([agent governance §7](../../../engineering/agent-governance.md#7-subagents-and-delegation)). No skill is required: none is adopted ([AI skills](../../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax; find each task's components and diagrams in the [traceability map](../../../architecture/traceability.md#platform-plan-tasks).

**Goal:** Connect real infrastructure and promote verified immutable artifacts through configurable stages.

**Architecture:** Extend the existing modular server, runner and desktop. Keep authoritative work and policy separate from model judgement and derived knowledge. Implement vertical slices with versioned contracts; create packages only when an actual shared consumer warrants them.

**Tech Stack:** Typed deployment adapters, existing code-host boundary, approved target APIs and CLI tools.

**Spec:** [FR-64–89](../../../02-product-requirements.md#218-approved-detailed-platform-requirements), [ADR-0016–0019](../../../adr/README.md) and the [platform specifications](../../../platform/), and the [master plan](README.md).

**Plan status:** approved for documentation and staged delivery on 10 November 2026. Runtime support and remaining task-level design choices are not implied. Permanent task keys: DIW-701–744, mapped in docs/15.

## Global constraints

Apply [ADR-0052](../../../adr/0052-delivery.md) and [delivery gates](../../../diwan/delivery.md#delivery-engine-evidence-across-gates) across P31–P34. Historical stack pins below defer to the current ADRs and repository manifests. Preserve global production Ask and test bounded recovery per provider.

- Owner decision, 10 November 2026: keep PostgreSQL and Temporal as the core, and use Neo4j for graph knowledge. Open-source Temporal can be self-hosted in production without a paid licence; Temporal Cloud is optional. The current embedded start-dev configuration is for development; production service configuration is separate operational work, not an Enterprise licence upgrade. SQLite migration and a replacement local executor are removed from scope. Other pending decisions and runtime implementation remain separate.
- Current source baseline: `aceb2d0`; documentation branch before this plan: `d40450f`. Rebase/read current source before executing any task.
- Preserve Node `>=26.13.0`, pnpm `12.18.0`, current TypeScript/catalog pins and existing package names unless a separately accepted decision changes them.
- Community is Apache-2.0, independently buildable/self-hostable and has no commercial user/project/runner/test quota. Enterprise implementation remains in a separate repository.
- Use TypeScript except the existing SwiftUI client; any new guest language needs an accepted exception.
- Natural British English and natural Modern Standard Arabic; glossary terms, logical CSS, accessible EN-LTR/AR-RTL light/dark states; code/IDs/data retain correct direction.
- [ADR-0036](../../../adr/0036-supervision.md) sets Supervised, Balanced (default) and Autopilot over `off`, `ask`, `notify` and `auto`.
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

Connect real infrastructure and promote verified immutable artifacts through configurable stages. Each task below extends the current monorepo rather than creating independent services by default. Read the master dependency gates before execution.

## P31: Model environments, targets, connections and bindings

**Task key:** DIW-731

**Depends on:** P03, P04
**Traceability:** REV-22; FR-69
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/delivery.ts`
- `apps/server/src/delivery/registry.ts`
- `apps/server/src/delivery/registry.test.ts`
- `apps/server/src/routes/environments.ts`
- `apps/desktop/src/renderer/delivery/environments.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Project membership, secret references and eligible node connectivity.
- **Produces:** bindEnvironment(input: EnvironmentBindingDraft): Promise<EnvironmentBinding>; validateTarget(input: TargetValidationRequest): Promise<TargetValidation>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- one_stage_spans_multiple_targets: frontend Kubernetes and API VPS share QA without sharing connection grants.
- same_cluster_separate_stage_scopes: namespace access cannot leak between stages.
- production_not_inferred_from_name_only: uncertain target classification needs review.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define independent logical environment, infrastructure target, connection, component binding, strategy and release records.
- [ ] **4.** Provide editable personal/team/regulated templates without quotas or compulsory permanent servers.
- [ ] **5.** Start imported infrastructure in observe mode; authorise management separately.
- [ ] **6.** Keep deployment credentials separate from development agent credentials and outside model context.
- [ ] **7.** Run `pnpm --filter @diwan/server exec vitest run src/delivery/registry.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **8.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **9.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P32: Connect Kubernetes, Linux hosts and container targets

**Task key:** DIW-732

**Depends on:** P31, P26
**Traceability:** REV-23; New delivery adapters
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/delivery/provider.ts`
- `apps/runner/src/delivery/kubernetes.ts`
- `apps/runner/src/delivery/ssh.ts`
- `apps/runner/src/delivery/containers.ts`
- `apps/runner/src/delivery/providers.test.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** EnvironmentBinding, typed deployment grant, immutable release artifact.
- **Produces:** DeploymentAdapter.plan(input: DeploymentRequest): Promise<DeploymentPlan>; apply(plan: ApprovedDeploymentPlan): Promise<DeploymentOperation>; observe(operationId: string): AsyncIterable<DeploymentEvent>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- read_only_import_cannot_deploy: observation grant cannot mutate target.
- same_component_concurrent_deploy_serialised: target reservation/fencing rejects the loser.
- unknown_apply_outcome_reconciled_before_retry: duplicated destructive steps avoided.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Implement discovery/validation/plan/apply/observe/verify/recovery capability contracts.
- [ ] **4.** Add scoped Kubernetes API, SSH/systemd and Docker/Podman slices with exact resource ownership.
- [ ] **5.** Execute through eligible private-network nodes without copying credentials to the authority.
- [ ] **6.** Capture rollout health/logs and structured partial failure; declare unsupported rollback explicitly.
- [ ] **7.** Run `pnpm --filter @diwan/runner exec vitest run src/delivery/providers.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **8.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **9.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P33: Respect GitOps authority and stage infrastructure expansion

**Task key:** DIW-733

**Depends on:** P31, P32; DIW-201/202 code-host operations
**Traceability:** REV-24; DIW-201/202; new delivery track
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/delivery/gitops.ts`
- `apps/runner/src/delivery/gitops.test.ts`
- `apps/server/src/delivery/ownership.ts`
- `docs/platform/deployment-and-releases.md`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Detected deployment ownership and desired-state repository binding.
- **Produces:** planGitOpsChange(input: GitOpsReleaseRequest): Promise<DesiredStateChange>; observeReconciliation(input: ReconciliationWatch): Promise<ReconciliationResult>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- argocd_owned_resource_not_patched_directly: API permission is not deployment ownership.
- git_merge_not_equal_healthy_rollout: await controller reconciliation and health.
- unknown_controller_requires_mapping: no guess from namespace naming.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Detect/confirm Helm/direct/Argo CD/Flux ownership for each binding.
- [ ] **4.** Prepare reviewed Git changes and optionally request supported sync/reconcile operations.
- [ ] **5.** Observe desired revision, controller status and post-deployment checks before success.
- [ ] **6.** Specify separately reviewed adapters for Windows/PowerShell, Proxmox, OpenTofu, Ansible and cloud/PaaS; each inherits plan/apply/verify and scope tests.
- [ ] **7.** Run `pnpm --filter @diwan/runner exec vitest run src/delivery/gitops.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **8.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **9.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P34: Promote immutable releases with gates and recovery

**Task key:** DIW-734

**Depends on:** P18, P26, P32; P33 when GitOps bound
**Traceability:** REV-25; DIW-406; FR-69
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/server/src/delivery/releases.ts`
- `apps/server/src/delivery/promotions.ts`
- `apps/server/src/delivery/promotions.test.ts`
- `apps/desktop/src/renderer/delivery/promotion.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Artifact digest, build provenance, environment bindings, gate results and scoped approvals.
- **Produces:** requestPromotion(input: PromotionRequest): Promise<PromotionPlan>; executePromotion(input: ApprovedPromotion): Promise<PromotionResult>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- artifact_digest_unchanged_between_stages: no silent environment rebuild.
- new_commit_or_policy_requires_reevaluation: stale approval/evidence cannot promote.
- partial_multitarget_release_not_success: component failures and recovery status remain visible.
- installer_release_needs_no_permanent_prod_server: native distribution model supported.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Bind release version to source/build/toolchain/signing and immutable artifact references.
- [ ] **4.** Evaluate stage-specific quality/approval/schema compatibility before deployment.
- [ ] **5.** Record deployed/verified/business-accepted milestones independently.
- [ ] **6.** Implement per-provider rollback/forward recovery plans and protected production policy.
- [ ] **7.** Support signed installers/APK/AAB/iOS archives through distribution-specific providers and terms.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/delivery/promotions.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

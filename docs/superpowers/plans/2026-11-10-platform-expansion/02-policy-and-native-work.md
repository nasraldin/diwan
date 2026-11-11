# Policy, native work and supervisor Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../../AGENTS.md) and the [engineering standards](../../../engineering/engineering-standards.md). One task (`P..`) is one pull request; the session that owns the task makes every change itself ([agent governance §7](../../../engineering/agent-governance.md#7-subagents-and-delegation)). No skill is required: none is adopted ([AI skills](../../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax; find each task's components and diagrams in the [traceability map](../../../architecture/traceability.md#platform-plan-tasks).

**Goal:** Make project work and supervisor actions pass deterministic authorisation before dispatch.

**Architecture:** Extend the existing modular server, runner and desktop. Keep authoritative work and policy separate from model judgement and derived knowledge. Implement vertical slices with versioned contracts; create packages only when an actual shared consumer warrants them.

**Tech Stack:** Existing contracts, policy, Fastify, PostgreSQL/Drizzle and agent adapters.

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

Make project work and supervisor actions pass deterministic authorisation before dispatch. Each task below extends the current monorepo rather than creating independent services by default. Read the master dependency gates before execution.

## P03: Add mandatory constraints and versioned action grants

**Task key:** DIW-703

**Depends on:** P02 policy specification
**Traceability:** REV-19/20; DIW-401/402/403/409
**Scope against earlier tasks:** this task owns the action request, grant, mandatory constraints, the stored approval and the checks at dispatch and before the runner acts. DIW-402 (agent hooks, sandbox, command and path guards) and DIW-403 (ApprovalWorkflow, timeouts, *Always allow here*, S05) follow it and are not rebuilt here. ([decision](../../../15-roadmap-and-tasks.md#decided-overlapping-phase-and-platform-tasks))
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/execution-grant.ts`
- `packages/contracts/src/entities/policy.ts`
- `packages/contracts/src/actions.ts`
- `packages/policy/src/enforce.ts`
- `packages/policy/src/enforce.test.ts`
- `apps/server/src/policy/authorise.ts`
- `apps/runner/src/authorise.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Existing decide(action: unknown, context: unknown, rules: unknown): Decision; strict PolicyRuleSet; authenticated principal and local resource facts.
- **Produces:** authoriseAction(request: ActionRequest, constraints: MandatoryConstraints, context: ActionContext, rules: PolicyRule[]): AuthorisationResult; validateGrant(grant: ExecutionGrant, facts: ExecutionFacts): GrantCheck.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- locked_parent_denies_auto_child: existing lock semantics remain and cannot be weakened by a preset.
- mandatory_constraint_denies_scope_override: a locally permissive rule cannot override a node/project prohibition.
- expired_or_wrong_revision_grant_denied: exact action, environment, revision and policy version must match.
- unknown_catalog_action_fails_closed: malformed or unregistered actions never execute.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define ActionRequest and grant schemas with principal/project/run/resource IDs, action, exact input digest, policy version, authority epoch, expiry and nonce; no credentials.
- [ ] **4.** Keep decide() scope override semantics; add a separate mandatory-constraint intersection and explain which restriction caused denial.
- [ ] **5.** Persist scoped approvals with authenticated approver identity and single-use/idempotent consumption where required.
- [ ] **6.** Use authenticated transport for grants, verify issuer/audience and prevent replay; offline validation requires an explicit trust/expiry rule.
- [ ] **7.** Wire server dispatch and runner pre-execution checks. Recheck destructive/privilege-changing actions at the side-effect boundary.
- [ ] **8.** Persist approval transitions with the existing `ApprovalState` values (`pending`, `approved`, `denied`, `expired`, `auto_approved`, `escalated`: [04 §5](../../../04-domain-model.md#5-code-identifiers-packagescontracts)); a new state, such as one for a withdrawn request, needs a reviewed contract change first. Re-evaluate authentic role, exact input, policy/version and expiry at consumption. Invalid/stale input produces a fresh approval request, never an implicit allow.
- [ ] **9.** Run `pnpm --filter @diwan/policy exec vitest run src/enforce.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **10.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **11.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P04: Persist native project work and readiness

**Task key:** DIW-704

**Depends on:** P02
**Traceability:** REV-37; DIW-205/209/215/405
**Scope against earlier tasks:** this task owns contracts, storage, rules, claims and readiness. The board screen is DIW-209, built on these routes afterwards. ([decision](../../../15-roadmap-and-tasks.md#decided-overlapping-phase-and-platform-tasks))
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/work-item.ts`
- `packages/contracts/src/entities/project.ts`
- `apps/server/src/projects/store.ts`
- `apps/server/src/work/store.ts`
- `apps/server/src/work/readiness.ts`
- `apps/server/src/work/readiness.test.ts`
- `apps/server/src/routes/work-items.ts`
- `apps/server/src/db/schema.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Existing WorkItem, BoardColumn and Project contracts; authenticated project scope.
- **Produces:** assessReadiness(item: WorkItem, facts: ReadinessFacts): ReadinessReport; claimWork(input: ClaimWork): Promise<ClaimResult>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- blocked_or_human_owned_work_cannot_be_claimed: unresolved dependency or excluded owner prevents agent dispatch.
- concurrent_claim_has_one_winner: compare-and-set against the same work version permits one exclusive claim.
- business_column_unchanged_by_run_exit: run succeeded does not force board done.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Retain current board columns backlog/ready/in_progress/review/qa/awaiting_you/done and current RunState values.
- [ ] **4.** Add versioned requirements, typed links, custom fields and external-value preservation as additive contracts.
- [ ] **5.** Persist project/work membership scope, expected-version transitions and an event in the same transaction.
- [ ] **6.** Implement epics/stories/tasks/bugs, dependency-cycle rejection, iterations/sprints, WIP limits, labels and backlog ordering; preserve typed external custom fields. Add tests for a dependency cycle, full WIP column, iteration reassignment and concurrent reorder.
- [ ] **7.** Build readiness reasons for missing acceptance criteria, dependencies, authorisation, repository scope and required tests.
- [ ] **8.** Add native board/task routes using existing registerRoute validation; update generated API clients and screen specifications.
- [ ] **9.** Run `pnpm --filter @diwan/server exec vitest run src/work/readiness.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **10.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **11.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P05: Expose typed supervisor tools and model selection

**Task key:** DIW-705

**Depends on:** P03, P04, P24 for evidence retrieval
**Traceability:** REV-18/36/46; DIW-217–220/405/409/509
**Scope against earlier tasks:** DIW-217 (read tools, conversation store, panel S16) is this task's first slice and does not wait for P24. DIW-218–220 stay separate; this task preserves basic mode and does not build it. ([decision](../../../15-roadmap-and-tasks.md#decided-overlapping-phase-and-platform-tasks))
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/supervisor.ts`
- `apps/server/src/supervisor/tools.ts`
- `apps/server/src/supervisor/router.ts`
- `apps/server/src/supervisor/tools.test.ts`
- `packages/adapters/src/adapter.ts`
- `apps/desktop/src/renderer/supervisor/model-choice.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** AuthorisationResult, readiness and project evidence; existing supported coding-agent capabilities.
- **Produces:** invokeSupervisorTool(call: SupervisorToolCall, principal: Principal): Promise<SupervisorToolResult>; selectSupervisor(request: ModelSelectionRequest): Promise<ModelSelectionResult>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- model_cannot_self_approve: tool request cannot supply approver provenance.
- missing_local_model_returns_unavailable: offline platform does not imply offline cloud inference.
- fallback_requires_capability_consent: incompatible model fallback is visible and policy checked.
- unknown_fact_is_not_requirement: unsupported product assumption produces a question/draft.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define strict read tools and action intents for tasks, planning, capabilities, evidence and approvals; share policy enforcement with human API actions.
- [ ] **4.** Discover supported installed agents/configurations without reading unrelated secrets; distinguish model provider from coding runtime.
- [ ] **5.** Persist conversations, source references, model identity and tool results; never persist raw credentials.
- [ ] **6.** Expose local/provider/hybrid selection and approved fallback; preserve Assistant basic mode when no model is available.
- [ ] **7.** Implement controlled MCP exposure using the same tool handlers and caller scopes, rather than a second privileged API.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/supervisor/tools.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P06: Complete session interaction, checkpoints and Git review

**Task key:** DIW-706

**Depends on:** P03; P08 before default isolated execution
**Traceability:** REV-06; DIW-113/201–203/214–216
**Scope against earlier tasks:** DIW-216 (answer route, composer, Waiting for an answer) is this task's first slice and does not wait for P03. DIW-214 owns code-host webhooks and CI status; this task uses them. ([decision](../../../15-roadmap-and-tasks.md#decided-overlapping-phase-and-platform-tasks))
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/desktop/src/renderer/run-view.tsx`
- `apps/desktop/src/renderer/start-run.tsx`
- `apps/desktop/src/renderer/route.ts`
- `apps/desktop/src/main/api-shapes.ts`
- `apps/desktop/src/main/ipc.ts`
- `apps/server/src/routes/runs.ts`
- `apps/runner/src/runs.ts`
- `apps/runner/src/git.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Current Run/RunEvent, adapter capabilities, controlled workspace identity and policy action grants.
- **Produces:** answerRunQuestion(input: RunAnswer): Promise<RunCommandResult>; reviewChange(input: ChangeReviewRequest): Promise<ChangeReview>; restoreCheckpoint(input: RestoreCheckpoint): Promise<RestoreResult>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- answer_resumes_exact_waiting_attempt: stale answer cannot resume a replacement attempt.
- checkpoint_tracks_actual_checkout: provider-created worktree transition cannot redirect diff/restore to another repository.
- restore_refuses_dirty_unrelated_work: restoring a checkpoint cannot discard unrelated edits.
- simple_run_needs_no_qa_wizard: direct agent session remains a useful entry path.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Add conversation/question controls and a capability-aware start surface without representing a read-only terminal as takeover support.
- [ ] **4.** Bind all diffs/checkpoints to repository, workspace, attempt and exact revision.
- [ ] **5.** Add review/commit/push/change-request actions through existing code-host/local boundaries and policy checks.
- [ ] **6.** Preserve existing pause/resume/stop/outbox semantics and disclose unsupported session resume.
- [ ] **7.** Add EN/AR and light/dark states through existing IPC/preload boundaries; do not give the renderer arbitrary filesystem/network access.
- [ ] **8.** For documentation, validate local Markdown paths/headings and run `git diff --check`. For a commercial task, use the commercial repository’s agreed test command after its own implementation plan is accepted. Do not invent a passing result.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

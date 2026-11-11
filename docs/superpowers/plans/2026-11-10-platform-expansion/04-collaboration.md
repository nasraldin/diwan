# Node collaboration and project authority Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../../AGENTS.md) and the [engineering standards](../../../engineering/engineering-standards.md). One task (`P..`) is one pull request; the session that owns the task makes every change itself ([agent governance §7](../../../engineering/agent-governance.md#7-subagents-and-delegation)). No skill is required: none is adopted ([AI skills](../../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax; find each task's components and diagrams in the [traceability map](../../../architecture/traceability.md#platform-plan-tasks).

**Goal:** Coordinate independent nodes under one project authority with durable assignments and local permission checks.

**Architecture:** Extend the existing modular server, runner and desktop. Keep authoritative work and policy separate from model judgement and derived knowledge. Implement vertical slices with versioned contracts; create packages only when an actual shared consumer warrants them.

**Tech Stack:** Existing authenticated runner transport and durable event infrastructure, extended with node contracts.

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

Coordinate independent nodes under one project authority with durable assignments and local permission checks. Each task below extends the current monorepo rather than creating independent services by default. Read the master dependency gates before execution.

## P14: Model node identity, membership and enrollment

**Task key:** DIW-714

**Depends on:** P03, P04
**Traceability:** REV-02/03; FR-64; ADR-0014/0015
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/node.ts`
- `packages/contracts/src/entities/membership.ts`
- `apps/server/src/collaboration/enrollment.ts`
- `apps/server/src/collaboration/enrollment.test.ts`
- `apps/server/src/auth/hook.ts`
- `apps/server/src/runners/hub.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Existing owner/device sessions and runner Ed25519 trust; project scoped roles.
- **Produces:** inviteNode(input: NodeInvitationRequest): Promise<NodeInvitation>; acceptNode(input: EnrollmentRequest): Promise<NodeEnrollment>; revokeMembership(input: RevokeMembership): Promise<void>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- runner_identity_is_not_admin: enrolled execution service cannot create memberships.
- invitation_is_project_scoped_and_expires: reuse/cross-project enrollment fails.
- node_hosts_one_project_and_joins_another: authority roles do not leak across projects.
- revocation_closes_live_access: cached grants remain bounded by accepted expiry policy.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Separate human identity, device session, node identity, runner identity and project authority.
- [ ] **4.** Define invitation proof, trust fingerprint and capability consent; do not transfer provider tokens.
- [ ] **5.** Extend owner-only auth additively; require project membership at project routes and file/query retrieval.
- [ ] **6.** Persist membership versions and revocation events; specify offline limitations honestly.
- [ ] **7.** Add UI for invitation fingerprint, permission scope, accepted capabilities and revocation.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/collaboration/enrollment.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P15: Implement exclusive assignments and partition recovery

**Task key:** DIW-715

**Depends on:** P14, P08
**Traceability:** REV-04; DIW-404; runner recovery foundation
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/assignment.ts`
- `apps/server/src/collaboration/assignments.ts`
- `apps/server/src/collaboration/assignments.test.ts`
- `apps/runner/src/connection.ts`
- `apps/runner/src/outbox.ts`
- `apps/server/src/runners/hub.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Project membership, authority identity, expected work version and durable event/outbox.
- **Produces:** assignWork(input: AssignmentRequest): Promise<AssignmentResult>; acceptAttemptEvent(event: AttemptEvent): Promise<EventAcceptance>; reconcileNode(input: NodeReconciliation): Promise<ReconciliationResult>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- late_fenced_result_not_accepted: previous authority epoch/attempt cannot mutate current work.
- authority_loss_pauses_new_claims: no participant elects itself implicitly.
- duplicate_event_applied_once: replay preserves event order and accepted sequence.
- lease_expiry_quarantines_output: local unmerged result is preserved for review.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Persist atomic claim/version check, attempt identity, monotonic fencing token, authority epoch and lease expiry.
- [ ] **4.** Require authority and local-node authorisation before dispatch/side effects; define renewal and cancellation semantics.
- [ ] **5.** Buffer permitted in-flight events/evidence locally with bounded backpressure; stop/pause before authorised limits expire.
- [ ] **6.** Reconcile attempts and immutable artifacts before advancing business state; expose conflicts instead of auto-merging.
- [ ] **7.** Design explicit quiesced authority transfer as a separate operation; HA/consensus remains deferred.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/collaboration/assignments.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

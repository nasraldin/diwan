# Decisions and documentation Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../../AGENTS.md) and the [engineering standards](../../../engineering/engineering-standards.md). One task (`P..`) is one pull request; the session that owns the task makes every change itself ([agent governance §7](../../../engineering/agent-governance.md#7-subagents-and-delegation)). No skill is required: none is adopted ([AI skills](../../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax; find each task's components and diagrams in the [traceability map](../../../architecture/traceability.md#platform-plan-tasks).

**Goal:** Resolve the architectural departures and publish a traceable specification without changing runtime behaviour.

**Architecture:** Extend the existing modular server, runner and desktop. Keep authoritative work and policy separate from model judgement and derived knowledge. Implement vertical slices with versioned contracts; create packages only when an actual shared consumer warrants them.

**Tech Stack:** Existing documentation and source; no new runtime dependency.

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

Resolve the architectural departures and publish a traceable specification without changing runtime behaviour. Each task below extends the current monorepo rather than creating independent services by default. Read the master dependency gates before execution.

## P01: Record the selected PostgreSQL, Temporal and Neo4j architecture

**Task key:** DIW-701

**Depends on:** none
**Traceability:** REV-01; DIW-105/107/107b/210/510
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `docs/adr/README.md`
- `docs/adr/<next>-local-node-persistence.md`
- `docs/adr/<next>-durable-node-execution.md`
- `docs/03-architecture.md`
- `docs/13-tech-stack.md`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Review §§3, 6 and 10; ADR-0002; current embedded control plane and PostgreSQL stores.
- **Produces:** Decision records for the owner-selected PostgreSQL/Temporal core and Neo4j knowledge store, including data ownership, local/hosted deployment, recovery and production support matrix.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- PostgreSQL owns operational records, transactional concurrency, task claims, permissions, approvals and durable events in both local and hosted modes.
- Temporal remains the orchestration engine. Keep the existing embedded development-server foundation and separately validate restart recovery, backup/restore and production deployment requirements.
- Neo4j owns derived architecture/project relationships and evidence-backed graph queries; graph unavailability must not bypass or replace PostgreSQL ownership and policy controls.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Write a source-backed inventory of current stores, event ordering and workflows that are still scaffolds.
- [ ] **4.** Document embedded and hosted service lifecycle, readiness, resource budgets, credentials, data directories and backup/recovery boundaries; do not run the services during this documentation stage.
- [ ] **5.** Record the owner’s accepted choice: PostgreSQL and embedded Temporal development server remain core, and Neo4j is selected. Mark earlier SQLite/local-executor suggestions as superseded proposals.
- [ ] **6.** Specify PostgreSQL-to-Neo4j durable projection through an outbox, idempotent updates and replay/rebuild. Do not use best-effort synchronous dual writes or Neo4j as task-lock authority.
- [ ] **7.** Record active-run quiescence, PostgreSQL and Temporal backup/integrity/restore, Neo4j snapshot/rebuild and hosted migration checks. Select a supported Temporal production deployment configuration before making production/HA claims.
- [ ] **8.** For documentation, validate local Markdown paths/headings and run `git diff --check`. For a commercial task, use the commercial repository’s agreed test command after its own implementation plan is accepted. Do not invent a passing result.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P02: Publish domain specifications and reconcile the roadmap

**Task key:** DIW-702

**Depends on:** P01 for the recorded stack boundary; independent requirements may proceed
**Traceability:** REV-46; All existing roadmap tasks; no renumbering
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `README.md`
- `docs/01-vision-and-principles.md`
- `docs/02-product-requirements.md`
- `docs/04-domain-model.md`
- `docs/07-settings-and-policies.md`
- `docs/15-roadmap-and-tasks.md`
- `docs/17-first-run-and-project-lifecycle.md`
- `docs/18-diwan-assistant.md`
- `docs/platform/*.md`
- `docs/glossary.md`
- `docs/adr/README.md`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Full review, current FR-64–75, existing DIW tasks and accepted ADRs.
- **Produces:** Requirement-to-task ledger; separate domain specifications; proposed numbered ADRs; canonical links from README.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- All 26 conversation exchanges map to a requirement, an explicit decision or a deferred item.
- Existing DIW tasks retain IDs and source-backed completion status; new task IDs are allocated only after scope approval.
- Accepted ADRs remain unchanged; superseding decisions link to history.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define glossary concepts before API field names; write English and Modern Standard Arabic terms together.
- [ ] **4.** Split QA/execution, intelligence/Studio and integrations into domain pages described in review §7; retain index links.
- [ ] **5.** Resolve mode naming: existing AutonomyMode remains off/ask/notify/auto; use a separate AutomationPreset for assisted/supervised/autonomous.
- [ ] **6.** Record the exact release support matrix and the distinction between target Android testing and the deferred Android client.
- [ ] **7.** Update area docs, screen specifications and README links together; validate paths/headings and prepare an evidence checklist.
- [ ] **8.** For documentation, validate local Markdown paths/headings and run `git diff --check`. For a commercial task, use the commercial repository’s agreed test command after its own implementation plan is accepted. Do not invent a passing result.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

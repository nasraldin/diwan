# Quality Engine and mobile devices Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../../AGENTS.md) and the [engineering standards](../../../engineering/engineering-standards.md). One task (`P..`) is one pull request; the session that owns the task makes every change itself ([agent governance §7](../../../engineering/agent-governance.md#7-subagents-and-delegation)). No skill is required: none is adopted ([AI skills](../../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax; find each task's components and diagrams in the [traceability map](../../../architecture/traceability.md#platform-plan-tasks).

**Goal:** Turn requirements into manual/automated test work with supported device execution and trustworthy evidence.

**Architecture:** Extend the existing modular server, runner and desktop. Keep authoritative work and policy separate from model judgement and derived knowledge. Implement vertical slices with versioned contracts; create packages only when an actual shared consumer warrants them.

**Tech Stack:** TypeScript QA modules; project-native tests and verified external device/framework tools.

**Spec:** [FR-64–89](../../../02-product-requirements.md#218-approved-detailed-platform-requirements), [ADR-0016–0019](../../../adr/README.md) and the [platform specifications](../../../platform/), and the [master plan](README.md).

**Plan status:** approved for documentation and staged delivery on 10 November 2026. Runtime support and remaining task-level design choices are not implied. Permanent task keys: DIW-701–744, mapped in docs/15.

## Global constraints

Apply [ADR-0051](../../../adr/0051-quality.md) and [quality evidence](../../../diwan/delivery.md#quality-evidence-across-gates) across P16–P20. Preserve independent verification, actual device requirements and exact candidate identity.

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

Turn requirements into manual/automated test work with supported device execution and trustworthy evidence. Each task below extends the current monorepo rather than creating independent services by default. Read the master dependency gates before execution.

## P16: Persist QA plans, cases, runs and manual results

**Task key:** DIW-716

**Depends on:** P04, P26 artifact references
**Traceability:** REV-16; DIW-209/406; FR-68
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/quality.ts`
- `apps/server/src/quality/store.ts`
- `apps/server/src/quality/store.test.ts`
- `apps/server/src/routes/quality.ts`
- `apps/desktop/src/renderer/quality/workspace.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Requirements/work items, immutable source revision and authorised ArtifactRef.
- **Produces:** createTestPlan(input: TestPlanDraft): Promise<TestPlan>; recordTestResult(input: TestResultInput): Promise<TestResult>; linkDefect(input: DefectLink): Promise<void>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- manual_result_records_actor_and_revision: human evidence is traceable.
- retry_preserves_original_failure: new attempt does not overwrite a prior result.
- not_run_and_unsupported_never_pass: result aggregation preserves required-test uncertainty.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define plans/suites/cases/executions/attempts/evidence/defects and links without overloading RunState.
- [ ] **4.** Persist immutable execution facts with runner, framework version, source, environment, start/end and outcome.
- [ ] **5.** Implement manual case editing and result entry with expected-version concurrency.
- [ ] **6.** Build QA backlog/history/evidence navigation and independent verifier identity fields.
- [ ] **7.** Run `pnpm --filter @diwan/server exec vitest run src/quality/store.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **8.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **9.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P17: Discover and execute existing test frameworks

**Task key:** DIW-717

**Depends on:** P16, P08
**Traceability:** REV-17; DIW-406
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/quality/adapter.ts`
- `apps/runner/src/quality/discover.ts`
- `apps/runner/src/quality/playwright.ts`
- `apps/runner/src/quality/junit.ts`
- `apps/runner/src/quality/adapters.test.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** ExecutionWorkspace, grant, case/test selection and framework capabilities.
- **Produces:** TestFrameworkAdapter.detect(context: TestContext): Promise<TestDetection>; execute(request: TestExecutionRequest): AsyncIterable<TestExecutionEvent>; collectEvidence(executionId: string): Promise<ArtifactRef[]>; cancel(executionId: string): Promise<void>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- existing_framework_is_reused: Jest/Cypress/pytest project is not rewritten to a default.
- zero_discovered_tests_is_not_green: missing required suite blocks the gate.
- exit_zero_with_failed_report_is_failed: report/process disagreement is exposed.
- cancellation_preserves_partial_evidence: timeout terminates owned process groups.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Read project manifests/configuration without executing discovery scripts automatically.
- [ ] **4.** Implement first Playwright and JUnit-style report ingestion plus project command execution; add Vitest/pytest through their actual report adapters.
- [ ] **5.** Normalise outcomes and retain raw report checksum; distinguish test failure from infrastructure failure.
- [ ] **6.** Collect screenshots/traces/logs under bounded artifact limits; redact sensitive output.
- [ ] **7.** Add advanced framework adapters through the same capability fixtures, not a mandatory all-tools installer.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/quality/adapters.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

### Optional browser-tool integration: ego-lite

**Decision:** Add [ego-lite](https://github.com/citrolabs/ego-lite) as an optional browser tool available to Diwan agents, alongside Playwright. This is an integration target, not an implemented or installed dependency. Playwright remains the planned default for repeatable web regression tests; ego-lite adds agent-driven browsing, exploration and authenticated workflows.

**Proposed files:** `apps/runner/src/browser-tools/provider.ts`, `registry.ts`, `ego-lite.ts`, `ego-lite.test.ts` and `packages/contracts/src/entities/browser-session.ts`. These belong to the browser-tool layer; do not force interactive browser operations into a test-framework result without actual assertions.

**Produces:** `BrowserToolProvider.capabilities(): BrowserToolCapabilities`, `openSession(request: BrowserSessionRequest): Promise<BrowserSessionHandle>`, `execute(request: BrowserActionRequest): AsyncIterable<BrowserToolEvent>`, `cancel(operationId: string): Promise<void>` and `closeSession(sessionId: string): Promise<void>`. Each request binds project, runner/environment, account/profile reference, grant, deadline and operation identity. Capabilities declare supported snapshot/navigation/interaction/upload/download/evidence/resume/handoff operations explicitly.

- [ ] Verify the exact browser and automation-runtime versions, separate browser distribution terms, supported platforms and offline provisioning before managed setup. Use the installed guide rather than assuming Playwright API compatibility.
- [ ] Implement tool selection by capabilities and runner availability. Create/resume a dedicated project session and persist provider/session identity for recovery; do not create a new session blindly after an uncertain action.
- [ ] Apply the same authorisation and scoped execution rules as other agent tools. Default to dedicated project/test profiles; importing personal login state needs an explicit grant. Do not infer credential or OS isolation from browser Spaces.
- [ ] Normalise page snapshots, action outcomes, screenshots/download evidence and errors into Diwan records. Verify resulting application state before recording success; QA gates still need assertions tied to requirements.
- [ ] Integrate observation/handoff with exclusive input ownership. Cancellation and cleanup affect only Diwan-owned sessions and preserve evidence and user-owned tabs.
- [ ] Add `capability_unavailable_routes_or_refuses`, `personal_profile_requires_grant`, `click_receipt_is_not_test_pass`, `resume_reuses_recorded_session`, `cancel_preserves_user_tabs` and `takeover_excludes_agent_input` cases in `ego-lite.test.ts`. Mock protocol tests do not certify actual browser/platform support.
- [ ] During later implementation, run `pnpm --filter @diwan/runner exec vitest run src/browser-tools/ego-lite.test.ts`, then verify a real supported browser session through setup, interaction, evidence, handoff and cancellation. Record missing Linux/headless/offline capabilities explicitly rather than claiming parity.

## P18: Build grounded QA planning, autonomy presets and gates

**Task key:** DIW-718

**Depends on:** P05, P16, P17
**Traceability:** REV-18/19/21; DIW-403/405/406/408/409
**Scope against earlier tasks:** this task supersedes DIW-406's QA stage and Definition of Done gate. DIW-406 keeps the reviewer stage. ([decision](../../../15-roadmap-and-tasks.md#decided-overlapping-phase-and-platform-tasks))
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/server/src/quality/planning.ts`
- `packages/policy/src/presets.ts`
- `packages/policy/src/presets.test.ts`
- `apps/server/src/quality/gates.ts`
- `apps/server/src/quality/gates.test.ts`
- `apps/server/src/quality/remediation.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Evidence-backed requirements, AutomationPreset, P03 authorisation, test outcomes.
- **Produces:** compilePreset(input: PresetInput): PolicyRuleDraft[]; evaluateQualityGate(input: QualityGateInput): QualityGateResult; planQuality(request: QualityPlanningRequest): Promise<QualityPlanProposal>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- assisted_plan_stays_draft_until_approval: generation does not automatically dispatch.
- stale_commit_evidence_blocks_gate: prior passing test is insufficient after incompatible changes.
- fix_loop_stops_at_configured_budget: original failure remains and user receives an escalation.
- different_attempt_verifier_required: implementer alone cannot approve its material fix.
- awaiting_you_requires_ci_review_and_evidence: a work item reaches Awaiting You only with green CI, a recorded review and evidence for every acceptance criterion (moved from DIW-406).

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Map Supervised, Balanced and Autopilot to reviewed per-action rules. Exercise locked gates under all three.
- [ ] **4.** Keep current low/medium/high risk schema unless an explicit ADR approves R0–R4 mapping; numeric retry defaults require recorded selection.
- [ ] **5.** Plan from code/contracts/requirements; mark missing expectations as questions and keep external ticket changes as proposals.
- [ ] **6.** Add bounded remediation and independent verification; do not mandate another paid provider.
- [ ] **7.** Implement version-bound waivers, protected-release approval and readiness reports naming unavailable/untested areas.
- [ ] **8.** Run `pnpm --filter @diwan/policy exec vitest run src/presets.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P19: Manage official Android toolchains and device leases

**Task key:** DIW-719

**Depends on:** P09, P13, P17
**Traceability:** REV-13; New; distinct from DIW-601–605
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/devices/android/provider.ts`
- `apps/runner/src/devices/android/readiness.ts`
- `apps/runner/src/devices/android/provider.test.ts`
- `apps/runner/src/devices/android/real.test.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** ToolchainPlan, device ResourceReservation, automation grant and QA adapter contract.
- **Produces:** AndroidProvider.prepare(spec: AndroidDeviceSpec): Promise<DeviceHandle>; installApp(device: DeviceHandle, artifact: ArtifactRef): Promise<InstallResult>; resetDevice(device: DeviceHandle): Promise<void>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- boot_complete_required_before_install: process start is insufficient.
- second_agent_cannot_share_device_input: exclusive reservation enforced.
- personal_device_not_wiped: reset requires managed disposable ownership or specific approval.
- nested_acceleration_failure_routes_or_refuses: host exception is visible.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Discover SDK/JDK/Gradle/ADB and official emulator, licence and image requirements; reuse valid existing tools.
- [ ] **4.** Create representative API/device/image profiles from minSdk/targetSdk rather than an arbitrary universal matrix.
- [ ] **5.** Manage AVD lifecycle, readiness, app installation, native instrumentation and Maestro/Appium where verified.
- [ ] **6.** Collect logcat/screenshots/reports, restore clean state and release the device lease.
- [ ] **7.** Reuse Gradle Managed Devices when configured; label managed host emulator isolation separately from a full VM.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/devices/android/provider.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P20: Route iOS builds, devices and supported UI tests

**Task key:** DIW-720

**Depends on:** P09, P13, P17
**Traceability:** REV-14; New iOS build/device provider
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/devices/ios/router.ts`
- `apps/runner/src/devices/ios/xtool.ts`
- `apps/runner/src/devices/ios/xcode.ts`
- `apps/runner/src/devices/ios/router.test.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Project build type, SDK/signing capability, supported DeviceHandle and QA requirements.
- **Produces:** routeIos(request: IosExecutionRequest, capabilities: DeviceCapabilities[]): IosExecutionPlan.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- xtool_build_does_not_claim_simulator_qa: build/install success cannot satisfy XCTest gate.
- windows_no_mac_reports_ui_test_unavailable: experimental emulation never becomes supported release evidence.
- signing_secret_not_in_logs_or_model: only scoped signing operation receives credential references.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Evaluate exact xtool release on compatible SwiftPM projects and Windows supported environment; record project/device limitations.
- [ ] **4.** Separate SDK acquisition/terms, signing, physical deployment and actual test automation.
- [ ] **5.** Implement Xcode/simctl/XCTest path on eligible Mac nodes and typed result/evidence return.
- [ ] **6.** Expose experimental runtimes as research-only providers; no unofficial image redistribution.
- [ ] **7.** Verify device forwarding/nested simulator support before advertising those combinations.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/devices/ios/router.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

# Isolated execution and guest control Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../../AGENTS.md) and the [engineering standards](../../../engineering/engineering-standards.md). One task (`P..`) is one pull request; the session that owns the task makes every change itself ([agent governance §7](../../../engineering/agent-governance.md#7-subagents-and-delegation)). No skill is required: none is adopted ([AI skills](../../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax; find each task's components and diagrams in the [traceability map](../../../architecture/traceability.md#platform-plan-tasks).

**Goal:** Execute agents in managed environments and preserve their work through recovery and cleanup.

**Architecture:** Extend the existing modular server, runner and desktop. Keep authoritative work and policy separate from model judgement and derived knowledge. Implement vertical slices with versioned contracts; create packages only when an actual shared consumer warrants them.

**Tech Stack:** [ADR-0050](../../../adr/0050-environments.md) targets modular Rust and capability-based providers. The TypeScript runner supplies beta fixtures. Apply [environment gates](../../../diwan/delivery.md#environment-evidence-across-gates) across P07–P13 and DIW-1029.

**Spec:** [FR-64–89](../../../02-product-requirements.md#218-approved-detailed-platform-requirements), [ADR-0016–0019](../../../adr/README.md) and the [platform specifications](../../../platform/), and the [master plan](README.md).

**Plan status:** approved for documentation and staged delivery on 10 November 2026. Runtime support and remaining task-level design choices are not implied. Permanent task keys: DIW-701–744, mapped in docs/15.

## Global constraints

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

Execute agents in managed environments and preserve their work through recovery and cleanup. Each task below extends the current monorepo rather than creating independent services by default. Read the master dependency gates before execution.

## P07: Define environment, guest and automation contracts

**Task key:** DIW-707

**Depends on:** P02
**Traceability:** REV-07/12; FR-65; DIW-402
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/execution-environment.ts`
- `packages/contracts/src/protocol/guest.ts`
- `apps/runner/src/environments/provider.ts`
- `apps/runner/src/environments/registry.ts`
- `apps/runner/src/environments/registry.test.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Existing Run/Runner identity and strict input-validation conventions.
- **Produces:** EnvironmentProvider.detect(): Promise<EnvironmentCapabilities>; provision(spec: EnvironmentSpec): Promise<EnvironmentHandle>; GuestController.execute(request: GuestCommand): AsyncIterable<GuestEvent>; AppAutomationDriver.perform(action: UiAction): Promise<UiActionResult>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- unsupported_guest_is_rejected_before_provision: host/guest/architecture and automation capabilities must all match.
- process_exists_is_not_ready: readiness requires guest command and evidence probes.
- provider_error_is_structured: unavailable acceleration is not reported as test failure/pass.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define lifecycle states planned/provisioning/validating/ready/busy/stopping/stopped/failed/deleting/deleted with explicit recoverable transitions.
- [ ] **4.** Separate VM lifecycle, guest communication, build tooling and app interaction; use IDs, not arbitrary host paths, in public APIs.
- [ ] **5.** Define deadlines, cancellation, idempotency keys, capability versions and supported isolation classes.
- [ ] **6.** Keep modules inside apps/runner until reuse justifies a package; do not create empty future packages.
- [ ] **7.** Run `pnpm --filter @diwan/runner exec vitest run src/environments/registry.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **8.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **9.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P08: Persist isolated workspaces and recover before cleanup

**Task key:** DIW-708

**Depends on:** P03, P07
**Traceability:** REV-05; DIW-208/211/212/402
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/environments/workspaces.ts`
- `apps/runner/src/environments/journal.ts`
- `apps/runner/src/environments/lifecycle.ts`
- `apps/runner/src/environments/lifecycle.test.ts`
- `apps/runner/src/runs.ts`
- `apps/runner/src/git.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** EnvironmentHandle, ExecutionGrant, existing worktree/checkpoint and outbox primitives.
- **Produces:** prepareWorkspace(input: WorkspacePreparation): Promise<ExecutionWorkspace>; preserveResult(input: PreserveResult): Promise<PreservedResult>; recoverEnvironments(): Promise<RecoveryReport>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- crash_after_result_export_before_destroy_is_recoverable: retry recognises the preserved artifact/commit.
- unpreserved_changes_block_destroy: guest cannot be its only copy of important work.
- guest_cannot_write_shared_git_config: DIW-402 protection includes shared gitdir hooks/info/config.
- cleanup_never_deletes_user_owned_vm: ownership manifest is mandatory.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Create per-attempt checkout and explicit source/mount/secret/network manifest; no broad home mount.
- [ ] **4.** Journal provision, execution, evidence export and cleanup transitions durably with resource ownership.
- [ ] **5.** Export commit/patch plus metadata and verify checksums before declaring disposable resources safe to remove.
- [ ] **6.** On restart reconcile journal with provider inventory; quarantine uncertain resources and expose recovery actions.
- [ ] **7.** Default new approved flows to isolated execution; mark existing trusted-host compatibility explicitly until migrated.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/environments/lifecycle.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P09: Manage provider installation and offline toolpacks

**Task key:** DIW-709

**Depends on:** P07
**Traceability:** REV-08; New toolchain work
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/toolchains/manifest.ts`
- `apps/runner/src/toolchains/install.ts`
- `apps/runner/src/toolchains/install.test.ts`
- `apps/runner/src/environments/ownership.ts`
- `apps/desktop/src/renderer/environments/setup.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Provider capabilities; approved release/checksum/terms metadata; user consent record.
- **Produces:** planToolchain(input: ToolchainRequest): Promise<ToolchainPlan>; applyToolchain(planId: string): Promise<ToolchainInstallation>; importToolpack(input: ToolpackImport): Promise<ImportReport>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- checksum_failure_prevents_execution: downloaded/imported binary is never invoked.
- offline_missing_pack_explains_requirement: no hidden network download.
- existing_install_not_silently_upgraded: version incompatibility returns an explicit plan.
- terms_and_privilege_steps_are_visible: installation does not infer agreement.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Define OS/architecture/version/checksum/licence/provenance and external SDK requirements in a versioned manifest.
- [ ] **4.** Distinguish discover-only user installs from Diwan-owned managed files/images/caches.
- [ ] **5.** Stage to a temporary directory, verify content, atomically register and run provider-specific validation.
- [ ] **6.** Expose download/disk/privilege plans and recovery/uninstall limited to owned resources.
- [ ] **7.** Review exact upstream terms/redistribution for each selected release before populating the managed catalog.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/toolchains/install.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P10: Deliver the supported Tart execution slice

**Task key:** DIW-710

**Depends on:** P08, P09
**Traceability:** REV-09; Mac isolation extension
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/environments/tart/provider.ts`
- `apps/runner/src/environments/tart/provider.test.ts`
- `apps/runner/src/environments/tart/guest.ts`
- `apps/runner/src/environments/tart/real.test.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** EnvironmentProvider, GuestController, managed/user-owned installation metadata.
- **Produces:** TartProvider implements EnvironmentProvider for the tested host/guest matrix.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- windows_guest_not_claimed_by_tart: routing rejects unsupported guest requests.
- headless_run_produces_verified_result: real guest builds a fixture, tests it and exports evidence.
- provider_restart_reconciles_owned_vm: orphan detection does not spawn duplicate work.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Pin and document the evaluated official CLI/API surface and applicable distribution terms.
- [ ] **4.** Implement create/clone/start/stop/reset/dispose using argument arrays, bounded output and timeouts.
- [ ] **5.** Establish authenticated guest control without exposing long-lived host credentials.
- [ ] **6.** Run native macOS and Linux guest fixture probes only where supported; record separate nested-simulator results.
- [ ] **7.** Retain a stopped failed guest for diagnosis within retention limits; persist the result before automatic cleanup.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/environments/tart/provider.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P11: Deliver Windows QEMU/WHPX execution

**Task key:** DIW-711

**Depends on:** P08, P09
**Traceability:** REV-10; Windows platform extension
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/environments/qemu/provider.ts`
- `apps/runner/src/environments/qemu/qmp.ts`
- `apps/runner/src/environments/qemu/provider.test.ts`
- `apps/runner/src/environments/qemu/windows.real.test.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** EnvironmentProvider and guest protocol; verified Windows host capability.
- **Produces:** QemuProvider implements EnvironmentProvider; QmpClient.call(method: string, args: JsonObject): Promise<JsonValue> is internal, not a model tool.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- missing_whpx_reports_unavailable: no silent software-emulation performance claim.
- read_only_base_image_is_unchanged: each attempt writes its own overlay.
- qmp_disconnect_reconciles_process: guest identity survives control-channel reconnect.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Discover host acceleration, architecture, executable and prepared image compatibility.
- [ ] **4.** Implement QMP request correlation/events and disposable overlay lifecycle.
- [ ] **5.** Connect guest command/file service and a separate Windows UI driver; QMP alone does not satisfy app interaction.
- [ ] **6.** Validate Windows and Linux guest fixtures and bounded teardown.
- [ ] **7.** Keep Hyper-V a separately declared alternative; WSL2 is not the default nested VM host.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/environments/qemu/provider.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P12: Deliver Linux KVM/libvirt and provider alternatives

**Task key:** DIW-712

**Depends on:** P08, P09
**Traceability:** REV-11; Linux platform extension
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/environments/libvirt/provider.ts`
- `apps/runner/src/environments/libvirt/provider.test.ts`
- `apps/runner/src/environments/libvirt/linux.real.test.ts`
- `apps/runner/src/environments/select.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** EnvironmentProvider and policy isolation requirements.
- **Produces:** selectEnvironment(request: EnvironmentSpec, candidates: EnvironmentCapabilities[]): EnvironmentSelection; LibvirtProvider implements EnvironmentProvider.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- missing_kvm_permission_is_actionable: installation success cannot mask unusable acceleration.
- policy_rejects_lower_isolation_fallback: container/WSL cannot silently replace a required VM.
- preferred_provider_does_not_override_required_capability: unavailable guest/driver routes elsewhere or refuses.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Implement libvirt lifecycle and authenticated guest communication, with per-attempt resource names and ownership.
- [ ] **4.** Validate supported Fedora/Ubuntu hosts and actual GUI/headless guest needs.
- [ ] **5.** Add rootless container path only with an explicit shared-kernel isolation label.
- [ ] **6.** Define adapter admission fixtures for Lima/Hyper-V/Incus/UTM alternatives; implement each on demand after passing the same contract.
- [ ] **7.** Keep x64/ARM and Intel Mac support claims conditional on recorded probes.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/environments/libvirt/provider.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P13: Schedule background resources and safe live viewing

**Task key:** DIW-713

**Depends on:** P08; provider-specific console support from P10–P12
**Traceability:** REV-15; DIW-404/502
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/environments/resources.ts`
- `apps/runner/src/environments/input-lease.ts`
- `apps/runner/src/environments/input-lease.test.ts`
- `apps/server/src/routes/environment-view.ts`
- `apps/desktop/src/renderer/environments/live-view.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** EnvironmentHandle/capabilities; host pressure metrics; scoped viewer identity.
- **Produces:** reserveResources(request: ResourceRequest): Promise<ResourceReservation>; acquireInputLease(request: InputLeaseRequest): Promise<InputLeaseResult>; openEnvironmentView(input: ViewRequest): Promise<ViewSession>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- observer_cannot_send_input: read-only token cannot reach input endpoint.
- takeover_pauses_or_coordinates_driver: automation and human never own input simultaneously.
- closing_view_keeps_job_running: display lifetime is separate from execution.
- pressure_blocks_new_vm_without_killing_unpreserved_work: resource response is bounded and recoverable.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Allocate CPU/memory/disk/device budgets with measured host headroom and configurable profiles.
- [ ] **4.** Expose pressure/battery/thermal behaviour supported by each OS; do not invent unavailable telemetry.
- [ ] **5.** Create short-lived authorised view sessions to the existing guest; keep display ports private.
- [ ] **6.** Implement exclusive input lease with timeout, disconnect recovery and state revalidation before resuming automation.
- [ ] **7.** Apply artifact/cache retention only after confirming preservation and legal/project retention requirements.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/environments/input-lease.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

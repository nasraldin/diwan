# Workspace files, editors and documents Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../../AGENTS.md) and the [engineering standards](../../../engineering/engineering-standards.md). One task (`P..`) is one pull request; the session that owns the task makes every change itself ([agent governance §7](../../../engineering/agent-governance.md#7-subagents-and-delegation)). No skill is required: none is adopted ([AI skills](../../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax; find each task's components and diagrams in the [traceability map](../../../architecture/traceability.md#platform-plan-tasks).

**Goal:** Review authorised source and artifacts across local, guest and remote storage without executing active content.

**Architecture:** Extend the existing modular server, runner and desktop. Keep authoritative work and policy separate from model judgement and derived knowledge. Implement vertical slices with versioned contracts; create packages only when an actual shared consumer warrants them.

**Tech Stack:** Electron IPC, React, existing tokens/i18n; proposed Monaco, PDF and isolated Office adapters.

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

Review authorised source and artifacts across local, guest and remote storage without executing active content. Each task below extends the current monorepo rather than creating independent services by default. Read the master dependency gates before execution.

## P21: Authorise revision-bound workspace file access

**Task key:** DIW-721

**Depends on:** P03, P08, P14 for remote nodes
**Traceability:** REV-26; FR-71; existing file references
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `packages/contracts/src/entities/workspace-file.ts`
- `apps/server/src/files/service.ts`
- `apps/server/src/files/service.test.ts`
- `apps/runner/src/files/service.ts`
- `apps/desktop/src/main/api-shapes.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Membership, workspace/attempt identity, revision and storage ownership.
- **Produces:** readFileRange(ref: WorkspaceFileRef, range: ByteRange, principal: Principal): Promise<FileChunk>; writeFile(input: VersionedFileWrite, principal: Principal): Promise<FileWriteResult>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- symlink_escape_refused: resolved path cannot leave allowed root.
- stale_write_returns_conflict: expected revision/hash must match.
- revoked_user_cannot_read_cached_preview: cache hits recheck access.
- large_video_uses_ranges: bounded transfer does not load the entire file.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Create canonical references for workspace/repository/artifact source, project, owner node, path and immutable revision.
- [ ] **4.** Resolve each reference on the owning node; validate ranges, size and path traversal across platforms.
- [ ] **5.** Add version-checked write grants; preserve original content on conflict.
- [ ] **6.** Expose typed IPC to renderer; no privileged file origin or raw network URL bypass.
- [ ] **7.** Audit downloads/edits according to scope and avoid copying whole remote workspaces.
- [ ] **8.** Run `pnpm --filter @diwan/server exec vitest run src/files/service.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P22: Add code, PDF/media viewers and artifact review

**Task key:** DIW-722

**Depends on:** P21, P26
**Traceability:** REV-27; DIW-215; FR-71
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/desktop/src/renderer/viewers/registry.ts`
- `apps/desktop/src/renderer/viewers/code.tsx`
- `apps/desktop/src/renderer/viewers/media.tsx`
- `apps/desktop/src/renderer/viewers/pdf.tsx`
- `apps/desktop/src/renderer/viewers/registry.test.ts`
- `apps/server/src/files/review.ts`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Authorised file ranges and ArtifactRef; renderer-safe format metadata.
- **Produces:** selectViewer(file: FileDescriptor): ViewerSelection; createArtifactComment(input: ArtifactCommentDraft): Promise<ArtifactComment>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- executable_preview_never_launches_file: metadata only.
- svg_html_external_fetch_blocked: untrusted content has no privileged origin/network inheritance.
- comment_targets_exact_revision: later file changes do not move annotations silently.
- unsupported_codec_is_explicit: conversion failure preserves original.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Adopt reviewed Monaco/PDF/media renderer dependencies only after dependency approval and compatible licence check.
- [ ] **4.** Build viewer tabs, split/diff and source links; language servers execute with project tooling, not in a privileged renderer.
- [ ] **5.** Add sanitised Markdown/diagrams and safe metadata fallbacks for archives/builds; bound extraction.
- [ ] **6.** Implement image comparisons, trace/report access and task/defect links; add richer video/3D editing only as separate scoped features.
- [ ] **7.** Verify keyboard/accessibility and EN/AR layouts with code/data direction preserved.
- [ ] **8.** Run `pnpm --filter @diwan/desktop exec vitest run src/renderer/viewers/registry.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

## P23: Run LibreOffice processing in an isolated worker

**Task key:** DIW-723

**Depends on:** P09, P21, P22
**Traceability:** REV-28; FR-71
**Review unit:** one independently reviewable delivery slice; split provider/engine expansion into child tasks before execution if it exceeds a focused PR.

### Files and ownership

- `apps/runner/src/documents/libreoffice.ts`
- `apps/runner/src/documents/office-job.ts`
- `apps/runner/src/documents/office-job.test.ts`
- `apps/desktop/src/renderer/viewers/workbook.tsx`

Existing paths above are modification targets; missing paths are proposed additions. `docs/adr/<next>` means allocate the next unused ADR number at execution time. `commercial-repository:` is a scope boundary, not a path in this monorepo. A wildcard documentation entry must be expanded to exact edited files in the task PR.

### Interfaces

- **Consumes:** Immutable Office file reference, sandbox and declared preview/structured data request.
- **Produces:** renderOffice(request: OfficePreviewRequest): Promise<OfficePreviewResult>; inspectWorkbook(request: WorkbookInspectionRequest): Promise<WorkbookSnapshot>.
- Proposed schemas/types in these signatures are defined by this task in `packages/contracts` before consumers use them. Derive required input fields from the listed source identities and acceptance assertions; validate all external inputs with Zod. Public signatures remain proposed until contract review.

### Acceptance cases

- macro_and_external_link_not_executed: conversion has restricted profile/network.
- timeout_kills_only_owned_converter: malformed file cannot stall the runner.
- preview_never_overwrites_original: output is a separate artifact.
- pdf_preview_not_reported_as_interactive_grid: capability accurately reflects output.

### Implementation steps

- [ ] **1.** Read the current files and matching canonical domain specification; reconcile any source drift and confirm dependencies are completed. Record unresolved ADRs as blocked work, not guessed implementation.
- [ ] **2.** Encode the named acceptance cases as focused tests/fixtures before runtime code. Each assertion uses the exact scenario stated above; first run must fail for missing behaviour rather than unrelated setup. Documentation tasks use a requirement/link checklist instead of artificial tests.
- [ ] **3.** Manage a separate temporary LibreOffice profile per isolated conversion job with input/output size limits.
- [ ] **4.** Produce formatted PDF/page previews and structured cell/formula data through evaluated UNO integration.
- [ ] **5.** Build paged/virtual workbook inspection; distinguish read-only viewing from lossless editing.
- [ ] **6.** Retain originals and conversion diagnostics; do not make SheetJS or collaborative Office servers mandatory.
- [ ] **7.** Add compare/export capabilities only for formats whose fidelity has been verified.
- [ ] **8.** Run `pnpm --filter @diwan/runner exec vitest run src/documents/office-job.test.ts` after building required workspace dependencies through the existing build graph. Expected: all named cases pass with no skipped required assertions. Then run affected package type-check/lint and the scoped integration evidence below.
- [ ] **9.** Attach concrete test output, source references and any required platform screenshot/log to the task evidence. A fake provider test proves protocol handling only; it does not establish real platform support.
- [ ] **10.** Update matching domain/screen/glossary docs and HANDOFF; review the diff for scope and secrets. Commit with sign-off and this task's key (the **Task key** line above).

### Failure and recovery boundary

Return a structured unavailable/denied/conflict/retryable/unknown-outcome result as appropriate. Do not map missing evidence to success, retry ambiguous external side effects blindly or discard recoverable work. Persist the authoritative state change and durable outgoing event atomically wherever both are produced.

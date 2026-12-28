# Diwan platform expansion Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../../AGENTS.md) and the [engineering standards](../../../engineering/engineering-standards.md). One task (`P..`) is one pull request; the session that owns the task makes every change itself ([agent governance §7](../../../engineering/agent-governance.md#7-subagents-and-delegation)). No skill is required: none is adopted ([AI skills](../../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax; find each task's components and diagrams in the [traceability map](../../../architecture/traceability.md#platform-plan-tasks).

**Goal:** Deliver the full reviewed Community platform and optional Enterprise extension boundary through staged, testable changes.

**Architecture:** Extend the existing modular server, runner and desktop. Keep authoritative work and policy separate from model judgement and derived knowledge. Implement vertical slices with versioned contracts; create packages only when an actual shared consumer warrants them.

**Tech Stack:** Existing TypeScript/pnpm/Turborepo, Fastify, PostgreSQL/Drizzle, Electron/React, policy and runner foundations. PostgreSQL and Temporal remain the core; Neo4j is selected for architecture/project knowledge.

**Spec:** [FR-64–89](../../../02-product-requirements.md#218-approved-detailed-platform-requirements), [ADR-0016–0019](../../../adr/README.md) and the [platform specifications](../../../platform/); reviewed repository docs; detailed links below. The private conversation review that led to this plan is not a source of truth: where it and the repository differ, the repository wins.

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

## Status and scope

Prepared on 10 November 2026 in response to Nasr’s request for a full implementation plan. This is planning work only: no application code, dependency, runtime schema or deployment configuration is modified by this plan. It was published in PR #49, which also delivers P01 and P02 in substance (see the status column in [docs/15](../../../15-roadmap-and-tasks.md#approved-platform-implementation-backlog)).

This plan contains 44 delivery tasks across 10 subsystem plans. They refine the review’s 46 draft groups; they are not 44 new GitHub issues. Several groups combine naturally into a contract/vertical slice, while broad provider/commercial catalogs are expressly expansion work. No team size, price, timeline or support guarantee is invented.

## Owner-selected architecture update — 10 November 2026

| Component | Decision and responsibility |
|---|---|
| PostgreSQL | Keep as the operational database locally and on hosted servers; transactional work, permissions, approvals, assignments and events. |
| Temporal | Keep the open-source workflow engine for local and production deployments. No paid licence is required for self-hosted production. Current desktop uses start-dev; production configuration, packaging and recovery need their own evidence. Temporal Cloud is optional. |
| Neo4j | Selected graph backend for code/service/API/database/test/decision relationships, impact analysis and verified project memory. Not yet implemented. |
| Semantic retrieval | pgvector remains proposed; the Neo4j selection does not implicitly approve a vector dependency or hosted service. |

Neo4j records source evidence and verified outcomes; it does not train the supervisor model automatically. Retain provenance, revision/freshness, permissions and inferred-versus-verified labels. PostgreSQL remains authoritative for execution; Neo4j is a rebuildable knowledge projection. Local operation includes a managed local Neo4j service with its own resource, lifecycle and offline packaging design. No mandatory cloud service is introduced.

The owner’s preference for a strong shared local/server foundation is recorded. This is a design direction, not evidence that concurrency capacity, production Temporal operation or Neo4j HA has already been verified. Exact Neo4j release/edition, redistribution and deployment features must be documented before those support claims are made.

## Source-backed starting point

| Foundation | Extend it; do not rebuild it blindly |
|---|---|
| `packages/contracts/src/entities/work-item.ts` | Existing work types and seven board columns; add versioned work/mappings without replacing status names casually. |
| `packages/contracts/src/entities/run.ts` | Current attempt/run lifecycle, pause reasons and revision/checkpoint references. |
| `packages/policy/src/decide.ts` | Pure `decide(action, context, rules): Decision`, strict validation and scope locks; apps still need end-to-end integration. |
| `apps/server/src/routes/runs.ts` | `registerRunRoutes`, existing run store/hub; authorise before dispatch and expose typed client operations. |
| `apps/runner/src/runs.ts` | `RunManager`, bounded logs, fsynced outbox, cancellation/process cleanup; environment work must preserve these guarantees. |
| `apps/runner/src/git.ts` | Hardened worktrees/checkpoints; keep shared Git metadata and main clone protected. |
| `apps/server/src/auth/` and `runners/` | Owner/device sessions and authenticated runner channel; extend to people/nodes/projects without equating their roles. |
| `apps/desktop/src/main/api-shapes.ts`, `ipc.ts` and renderer | Existing typed IPC/security boundary; add capabilities without arbitrary renderer network/filesystem access. |
| `apps/server/src/db/schema.ts`, `db/migrate.ts`, `drizzle/` | Existing PostgreSQL state/migrations; reserve additive migration numbers only when task execution is approved. |
| `apps/desktop/src/control-plane/` | Embedded PostgreSQL/Temporal dev server supervision; new production durability claims need evidence. |

## Plan navigation

- [Decisions and documentation](01-decisions-and-documentation.md): Resolve the architectural departures and publish a traceable specification without changing runtime behaviour.
- [Policy, native work and supervisor](02-policy-and-native-work.md): Make project work and supervisor actions pass deterministic authorisation before dispatch.
- [Isolated execution and guest control](03-isolated-execution.md): Execute agents in managed environments and preserve their work through recovery and cleanup.
- [Node collaboration and project authority](04-collaboration.md): Coordinate independent nodes under one project authority with durable assignments and local permission checks.
- [Quality Engine and mobile devices](05-quality-and-devices.md): Turn requirements into manual/automated test work with supported device execution and trustworthy evidence.
- [Workspace files, editors and documents](06-workspace-and-documents.md): Review authorised source and artifacts across local, guest and remote storage without executing active content.
- [Project discovery, Database Studio and architecture intelligence](07-project-intelligence.md): Build revision-aware project knowledge, safe database inspection and evidence-backed impact reports.
- [Infrastructure, environments and releases](08-delivery.md): Connect real infrastructure and promote verified immutable artifacts through configurable stages.
- [Work-system connectors, sync and migration](09-integrations.md): Import and execute eligible work, synchronise field-owned changes and reconcile an explicit migration cutover.
- [Distributions, platform coverage and release](10-distributions-and-release.md): Keep Community independent, define optional commercial extension behaviour and verify the supported platform matrix.

## Dependency and delivery gates

| Gate | Deliverable | Required proof before advancing |
|---|---|---|
| G0 — reviewed specification | P01–P02 | Product requirements and open decisions recorded; no pending choice presented as accepted. |
| G1 — controlled local execution | P03, P06–P10, P26 | One authorised isolated run; checkpoint/evidence survive restart; deny at runner boundary; no host pollution. |
| G2 — useful native factory | P04–P05, P16–P18, P21–P25, P27–P29 | Import a real project, ask for bounded work, plan/execute/verify, inspect files/database/impact with source evidence. |
| G3 — distributed correctness | P14–P15 plus eligible provider/device work | Two independent nodes share a project, lose connectivity and reconcile without duplicate accepted work or credential transfer. |
| G4 — integration and delivery | P31–P39 | Native tasks precede sync; read/write ownership, conflicts, migration reconciliation and immutable promotion demonstrated. |
| G5 — supported Community release | P11–P13/P19–P20/P30/P43–P44 as selected in release matrix | Real supported OS/device combinations pass, absent capability is honest, backups/upgrades and EN/AR documented. |
| G6 — Enterprise | P40–P42 | Community independent build; public API compatibility; commercial modules reviewed separately; safe offline licensing/expiry. |

The numbered plans group ownership, not a strict waterfall. P26 artifacts is an early shared dependency despite living with inspection/intelligence. P03 depends on P02's policy specification, so it and P07 can start as soon as P01–P02 are Done (PR #49 merged). P24 and P28 begin before advanced QA/connector automation so the supervisor has grounded context. No task may skip an explicit dependency just because its file appears earlier in this document. P27 belongs to G2 because P29 depends on it; the first version of this table left it out of every gate. P21 needs P14 only for remote nodes, so a local G2 slice does not wait for G3. The [dependency graph](../../../15-roadmap-and-tasks.md#plan-dependency-graph) shows every edge.

### First implementation batch after plan review

1. P01–P02: record PostgreSQL, Temporal and Neo4j responsibilities, then settle the remaining specification and deployment details.
2. P03 and P07: authorisation/grant and environment contracts using current source conventions.
3. P08, then P26 (P26 depends on P08): workspace preservation/recovery, then durable artifacts.
4. P09–P10: one supported macOS provider end to end.
5. P06: everyday run/question/Git controls integrated with the isolation path.

Do not open 44 implementation branches at once. Finish and use each slice before expanding provider breadth.

## Proposed ownership and package direction

Contracts stay in `packages/contracts`; pure policy stays in `packages/policy`; process/provider code belongs to the runner; authority/state/routes belong to the server; views live in the desktop renderer and shared UI/tokens/i18n. New domains initially use focused internal modules. Extract `environment`, `quality`, `intelligence`, `integrations` or extension SDK packages only when independent consumers and stable exports justify them. Preserve existing code-host and agent-adapter boundaries.

API additions follow existing Zod registry/OpenAPI conventions. Regenerate OpenAPI and Swift clients when contracts change; do not hand-edit generated output. New routes must be wired through existing server registration and desktop IPC allowlists. Web/mobile receive the same authorised data model.

## State and protocol invariants

- Every command carries project/resource identity and an idempotency key; execution commands also bind attempt, source revision, grant and authority epoch where relevant.
- Client expected-version writes use compare-and-set; authoritative state and corresponding event/outbox insertion share a transaction.
- Event ordering is per documented stream/scope, not an invented global ordering across disconnected nodes. Keep dedup cursors and known accepted sequence.
- Protocol negotiation distinguishes required fields/capabilities from optional additions. Unsupported major versions fail with a clear reason; old clients must not silently reinterpret enum values.
- A grant is evaluated at dispatch and immediately before a sensitive side effect. Revocation/lease expiry stops future authorised work; physical containment still requires isolated processes/filesystems.
- Backpressure is bounded. Full outbox/artifact quota pauses work safely rather than dropping authoritative events or deleting unexported changes.

## Shared contract and persistence design

These are approved contract boundaries for implementation, not schemas already present; exact schemas remain task deliverables. A producer task owns each schema and its Zod validation before a consumer task imports it. Use existing `Id`, `GitSha`, `Timestamp` and public-view conventions. Persist secrets only as references. Authoritative foreign keys and compare-and-set transitions belong in transactional storage; knowledge indexes are rebuildable derived state.

| Contract | Required identity and fields | Owner |
|---|---|---|
| ActionRequest / ExecutionGrant | principal, project, action, resource, exact input digest, source revision, policy version, issuer/audience, authority epoch, expiry, nonce, approval reference | P03 |
| AuthorisationResult | discriminated allow-with-grant / deny-with-reason / approval-required-with-request; existing Decision explanation retained | P03 |
| ReadinessReport | work item/version, eligible boolean, blocking reasons, unresolved dependencies/requirements, authorised capabilities | P04 |
| Node / Membership | stable identity/key reference, participating project, role, permissions, membership version, revocation state; no agent-provider secret | P14 |
| Assignment | project/work/expected version, attempt/run, node/runner, authority epoch, fencing token, lease expiry and grant | P15 |
| EnvironmentSpec / Handle | requested host/guest/architecture, isolation class, tool/image version, required capabilities, resource/network/mount policy, ownership and lifecycle | P07 |
| GuestCommand / Event | protocol version, authenticated environment/attempt, command id, idempotency key, allowed executable/arguments, deadline, bounded stream sequence, cancellation and terminal result | P07 |
| DeviceHandle | device/provider/node, OS/API/architecture, managed versus personal ownership, reservation/input lease, readiness and capabilities | P19/P20 |
| ArtifactRef / EvidenceRef | immutable id/digest/size/media type/project; evidence binds source/run/attempt/environment/tool configuration/producer and result | P26 |
| WorkspaceFileRef | project, owning node, workspace/repository/artifact source, path, immutable revision or expected content hash, authorisation scope | P21 |
| TestResult | case/execution/attempt, source, environment/device, framework/version, status, duration, error classification, evidence, retries and verifier | P16 |
| ConnectionCandidate / SchemaSnapshot | environment-unconfirmed or approved scope, secretRef, owning network node, engine, declared/observed/historical class, schema digest and source/version | P24/P25 |
| GraphSnapshot / Edge | project/repository/revision/extractor configuration, nodes/typed edges, exact source evidence, verification class, coverage, unresolved/stale state | P28 |
| ImpactReport / KnowledgeResult | confirmed/potential/unknown findings, dependency paths, source refs, tested coverage, query budget/truncation and freshness | P29/P30 |
| EnvironmentBinding / Release | logical stage, component, infrastructure target, connection, strategy, scope; release source/artifact digest, configuration and signing provenance | P31/P34 |
| ConnectorCursor / ExternalLink | connection/project/provider, external id/revision/url, local id, mode, field authority, last common fields, mapping version and durable cursor | P35/P37 |
| MigrationReport | source scope, expected/imported/blocked/unsupported counts, identity mappings, hierarchy/attachment checks, delta cursor, cutover approval and recovery manifest | P38 |
| ExtensionManifest | identity/version, compatible public API version, declared capabilities/permissions, trusted-code classification, lifecycle and module-owned schema/export metadata | P40 |

All async operations accept cancellation/deadline through their execution context. Transport errors distinguish definite refusal from uncertain side-effect outcome. List/query APIs return bounded pages and explicit next cursors. No new public API exposes raw secret records or accepts model-supplied actor/approval provenance.

### Proposed API families

P02 records exact schemas and operation names before implementation. Use the existing versioned `/v1` API, Zod registry, OpenAPI emission and generated clients. Proposed REST resources are `/v1/projects/:projectId/work-items`, `/quality/plans`, `/quality/executions`, `/environments`, `/database-connections`, `/architecture/snapshots`, `/integrations` and `/releases` under the same project prefix. Instance/node enrollment stays separately scoped. Existing `/v1` run routes retain compatibility. Remote file/media sessions use authorised opaque references, not arbitrary URLs or host paths.

For each family implement read/list with scope checking, expected-version mutation where applicable, cursor-paginated history and a durable event. Register operations through existing HTTP route helpers, app registration and desktop IPC allowlists in the same task; these are wiring edits even when the task's primary file list names only the new domain module. Add corresponding contract registry/index exports and OpenAPI/client generation. Model/MCP tools call the same service handlers as authenticated human actions.

## Persistence and migration rules

The owner selected PostgreSQL for local and hosted operational state, Temporal for durable orchestration and Neo4j for architecture/project knowledge. Keep the embedded PostgreSQL and Temporal development-server foundation; no SQLite migration, dual operational-store abstraction or replacement workflow executor is planned. SQLite remains an optional external database inspected by Database Studio, not Diwan’s operational database.

Every new stateful slice owns additive schema changes and data backfills. At execution, inspect current `drizzle/meta/_journal.json`, generate the next migration with the existing package command and review SQL; never reuse an old migration number or edit applied migrations. Deployment/CI edits require separately explicit scope. Backup, dry-run data counts and restore proof accompany migrations that affect existing users.

For a move from embedded development services to a hosted deployment, define Temporal and PostgreSQL backup/restore, namespace/configuration compatibility, dispatch quiescence and worker/runner reconnection explicitly. Preserve checkpoints and reconcile uncertain remote side effects. The current Temporal development-server configuration is not an unvalidated production/HA deployment promise. P44 owns the recovery acceptance matrix.

## Verification strategy for the later implementation stage

No execution commands in this plan were run during writing. For a code task: write the named failing tests, implement minimal behaviour, run the focused Vitest file, then affected type-check/lint/build and required integration/real-platform evidence. Use the repository’s build graph to prepare imported workspace dependencies. A newly created test file path is a proposed path and becomes runnable after the task adds it.

Use fake transcripts/providers for deterministic protocol cases, real PostgreSQL for transactional races, filesystem/process tests for ownership/recovery, and real supported guests/devices for platform claims. UI assertions include EN/AR, RTL/LTR, light/dark, keyboard and accessible states. Security-sensitive cases require negative assertions; a screenshot alone does not prove backend enforcement.

| Evidence class | Required examples |
|---|---|
| Crash/replay | After dispatch before acknowledgement; after remote side effect before confirmation; after artifact export before cleanup. |
| Concurrency | Duplicate claim, stale work version, device input contention, conflicting deployments and sync writers. |
| Access | Revoked member, expired grant, wrong authority epoch, preview cache, restricted imported document and masked database result. |
| Compatibility | CLI version negotiation, unsupported guest/architecture, absent acceleration, SDK/signing limits and old client decoding. |
| Recovery | Preserved workspace, bounded outbox, cursor reset/full reconciliation, backup/restore and partial promotion. |

## Documentation and task workflow

P02 maps these temporary P IDs to real DIW tasks and splits multi-provider/commercial expansion before execution. Existing completed work is not marked incomplete merely because the vision grew; add dependent acceptance tasks. Each PR records actual test output and scope, uses signed-off Conventional Commits, updates canonical docs and HANDOFF, and links its requirement and accepted ADR. Do not push the plan or implementation to main.

The owner approved publishing this documentation and plan to PR #49, which also carries the repository foundation audit (agent governance, engineering standards, architecture diagrams and the pull request template). Creating implementation issues or starting runtime work is separate scope.

## Decisions that remain gated

P01 records the earlier stack. [ADR-0033](../../../adr/0033-diwan.md) governs storage and workflow evaluation. [ADR-0034](../../../adr/0034-knowledge-graph.md) selects primary Neo4j and lightweight Relational Graph. P02 owns policy hierarchy/defaults, risk-schema mapping, exact supported first-release providers and isolation exceptions. P07/P10 own guest runtime language and tested protocol implementation. P14–P15 own human/node trust, offline revocation and explicit authority transfer. P25 owns external database-driver support; P28/P30 own Neo4j schema/projection, indexers, retrieval and measured resource limits. Neo4j version, distribution terms, security and production topology still need an explicit deployment design; selecting Neo4j does not claim paid-only features are Community capabilities. P40–P42 own extension trust/loading, enterprise identity boundary, offline licence mechanics and commercial recovery. Pricing and contracts are business decisions and are not derived from source code.

## Coverage ledger

| Review group | Implementation tasks |
|---|---|
| REV-01 | P01, P44 |
| REV-02 | P14 |
| REV-03 | P14 |
| REV-04 | P15 |
| REV-05 | P08 |
| REV-06 | P06 |
| REV-07 | P07 |
| REV-08 | P09 |
| REV-09 | P10 |
| REV-10 | P11 |
| REV-11 | P12 |
| REV-12 | P07 |
| REV-13 | P19 |
| REV-14 | P20 |
| REV-15 | P13 |
| REV-16 | P16 |
| REV-17 | P17 |
| REV-18 | P05, P18 |
| REV-19 | P03, P18 |
| REV-20 | P03 |
| REV-21 | P18, P26 |
| REV-22 | P31 |
| REV-23 | P32 |
| REV-24 | P33 |
| REV-25 | P34 |
| REV-26 | P21, P26 |
| REV-27 | P22 |
| REV-28 | P23 |
| REV-29 | P24 |
| REV-30 | P25 |
| REV-31 | P25 |
| REV-32 | P27 |
| REV-33 | P28 |
| REV-34 | P29 |
| REV-35 | P28 |
| REV-36 | P05, P30 |
| REV-37 | P04 |
| REV-38 | P35 |
| REV-39 | P36 |
| REV-40 | P37 |
| REV-41 | P38 |
| REV-42 | P39 |
| REV-43 | P40, P44 |
| REV-44 | P41 |
| REV-45 | P42 |
| REV-46 | P02, P05, P43, P44 |

## Completion review

- [ ] P01 records the owner-selected stack; remaining deployment/edition questions are explicitly bounded.
- [ ] All 46 review groups mapped; all 26 exchanges remain covered by the source review.
- [ ] Current implementation distinguished from new proposals and acceptance evidence.
- [ ] Exact first-release provider/client matrix approved before support claims.
- [ ] Task APIs/types reviewed together before parallel implementation.
- [ ] Canonical docs and roadmap updated only in their approved documentation task.
- [ ] No runtime work started merely because this plan was written.

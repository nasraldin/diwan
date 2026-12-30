# 15 · Roadmap & tasks

## Active direction

Use the [architecture review tracker](../ARCHITECTURE_REVIEW_TRACKER.md) to find decisions and review gaps. Task status lives here.

| Task | Outcome and acceptance | Size | Status |
|---|---|---|---|
| DIW-1016 | Record the owner’s architecture review. Align requirements, decisions, agent rules, migration, knowledge, execution, customizable layouts, installation presets, autonomous supervision, security boundaries, resource governance, storage, AI routing, extensions, communication, reliability, distribution, disaster recovery, multi-organization identity, workspace, interactive sessions, project management, Git integration, execution environments, quality verification, project delivery, infrastructure operations, interaction and workflow automation architecture. Verify links, diagrams and registry coverage. No implementation dependency. | M | Documentation in review · [traceability](architecture/traceability.md) |
| DIW-1017 | Capture the [run history baseline](diwan/performance.md#run-history-evidence) at G0. At G2 replace full-history merges with ordered deltas and a bounded visible window. Verify duplicates, gaps, reconnect, scroll position and ordering. Report merge and input-to-paint p95 separately at all three sizes. | M | Proposed · FR-175 |
| DIW-1018 | Deliver [storage gates](diwan/delivery.md#storage-evidence-across-gates) in independently reviewed slices. Capture baseline and compare global and scoped ordering before retiring the old path. Require recovery, sync and scale evidence. | XL | Proposed · FR-184–203 |
| DIW-1019 | Deliver [provider and routing gates](diwan/delivery.md#ai-evidence-across-gates). Start with versioned limit detection and separate cache counters. Verify authorization, continuity, accepted cost, quality and recovery before rollout. | XL | Proposed · FR-204–223 |
| DIW-1020 | Deliver [extension evidence](diwan/delivery.md#extension-evidence-across-gates) with DIW-501 and DIW-806–813/815. Qualify both MCP roles, scoped activation, rollback and performance. | XL | Proposed · FR-224–243 |
| DIW-1021 | Deliver [communication evidence](diwan/delivery.md#communication-evidence-across-gates). Start with malformed event recovery and independent session checks. Qualify transports, transfers and failover in separate slices. | XL | Proposed · FR-244–263 |
| DIW-1022 | Deliver [reliability evidence](diwan/delivery.md#reliability-evidence-across-gates). Start with matched beta controls, independent service checks, privacy fixtures and bounded diagnostic overhead. | XL | Proposed · FR-264–283 |
| DIW-1023 | Deliver [distribution evidence](diwan/delivery.md#distribution-evidence-across-gates). Qualify signed installs, updates, migration, fleet recovery and safe removal per target. | XL | Proposed · FR-284–303 |
| DIW-1024 | Deliver [recovery evidence](diwan/delivery.md#recovery-evidence-across-gates). Start with coordinated capture and independent recovery, then qualify profiles, continuity and drills. | XL | Proposed · FR-304–323 |
| DIW-1025 | Deliver [identity evidence](diwan/delivery.md#identity-evidence-across-gates). Qualify isolated memberships, sharing, ownership, revocation and tenant-aware administration. | XL | Proposed · FR-324–343 |
| DIW-1026 | Deliver [workspace evidence](diwan/delivery.md#workspace-evidence-across-gates). Qualify declarative installation, live switching, accessible parity and resource disposal. | XL | Proposed · FR-344–363 |
| DIW-1027 | Deliver [session evidence](diwan/delivery.md#session-evidence-across-gates). Qualify chat, bounded streams, isolated terminals, writer handoff and cross-device recovery. | XL | Proposed · FR-364–383 |
| DIW-1028 | Deliver [project evidence](diwan/delivery.md#project-evidence-across-gates). Qualify workflow, isolated Git operations, cross-repository receipts, recovery and verified integration. | XL | Proposed · FR-384–403 |
| DIW-1029 | Qualify [execution environments](diwan/delivery.md#environment-evidence-across-gates) across providers including optional Marsa. Reuse DIW-707–713 and test recovery, limits, isolation and cleanup. | XL | Proposed · FR-404–423 |
| DIW-1030 | Qualify [independent verification](diwan/delivery.md#quality-evidence-across-gates) across DIW-406 and DIW-716–718. Add and test required merge_group checks before queue enablement. Prove integrity, regression detection and benchmark outcomes. | XL | Proposed · FR-424–443 |
| DIW-1031 | Qualify [project delivery](diwan/delivery.md#delivery-engine-evidence-across-gates) across DIW-731–734. Exercise GitOps, scoped recovery, release continuity and provider faults before production use. | XL | Proposed · FR-444–463 |
| DIW-1032 | Qualify [infrastructure operations](diwan/delivery.md#infrastructure-evidence-across-gates) with DIW-731–734 and DIW-1031. Exercise authorized inventory, field ownership, bounded recovery, billing, privacy and endurance. | XL | Proposed · FR-464–483 |
| DIW-1033 | Implement and qualify [browser, desktop and visual interactions](diwan/delivery.md#interaction-evidence-across-gates). Prove isolated control, protected evidence, human takeover, visual QA and safe recovery before enabling a surface. | XL | Proposed · FR-484–503 |
| DIW-1034 | Implement and qualify [workflow automation](diwan/delivery.md#workflow-evidence-across-gates). Compare Rust/PostgreSQL with Temporal before central selection. Verify durable waits, scheduling, migration, authoring, recovery and effect safety. | XL | Proposed · FR-504–523 |
| DIW-1035 | Qualify [Intelligence, economics and agents](diwan/review-intelligence.md) in ten slices after the corresponding [gate prerequisites](diwan/delivery.md#incremental-rollout). Reserve once per effect, retain uncertain exposure and never turn feedback into permissions. Publish per-slice evidence and rollback. | XL | Proposed · FR-524–533 |
| DIW-1036 | Qualify [Workspace tools and authoring](diwan/review-tools.md) in ten slices after the corresponding [gate prerequisites](diwan/delivery.md#incremental-rollout). Resolve files at origin, sandbox previews and require expected revisions on writes. Publish per-slice evidence and rollback. | XL | Proposed · FR-534–543 |
| DIW-1037 | Qualify [Communication and integrations](diwan/review-connections.md) in ten slices after the corresponding [gate prerequisites](diwan/delivery.md#incremental-rollout). Separate notification delivery from decisions, map external authority per field and reconcile duplicate callbacks. Publish per-slice evidence and rollback. | XL | Proposed · FR-544–553 |
| DIW-1038 | Qualify [Clients and experience](diwan/review-clients.md) in ten slices after the corresponding [gate prerequisites](diwan/delivery.md#incremental-rollout). Keep Majlis as default and approval, stop, identity and recovery accessible across renderers, locales and custom layouts. Publish per-slice evidence and rollback. | XL | Proposed · FR-554–563 |
| DIW-1039 | Qualify [Administration and ecosystem](diwan/review-governance.md) in ten slices after the corresponding [gate prerequisites](diwan/delivery.md#incremental-rollout). Keep Community independent of activation, preserve auth protections and fence stale writers even during downgrade. Publish per-slice evidence and rollback. | XL | Proposed · FR-564–573 |
| DIW-1040 | Qualify [Final cross-domain audits](diwan/review-integration.md) in ten slices after the corresponding [gate prerequisites](diwan/delivery.md#incremental-rollout). Require single-writer evidence, platform budgets, independent recovery and explicit release exclusions before promotion. Publish per-slice evidence and rollback. | XL | Proposed · FR-574–583 |

[ADR-0033](adr/0033-diwan.md), [ADR-0034](adr/0034-knowledge-graph.md), [ADR-0035](adr/0035-installation-presets.md), [ADR-0036](adr/0036-supervision.md), [ADR-0037](adr/0037-security.md), [ADR-0038](adr/0038-resources.md), [ADR-0039](adr/0039-storage.md), [ADR-0040](adr/0040-ai-routing.md), [ADR-0041](adr/0041-extensions.md), [ADR-0042](adr/0042-communication.md), [ADR-0043](adr/0043-observability.md), [ADR-0044](adr/0044-distribution.md), [ADR-0045](adr/0045-recovery.md), [ADR-0046](adr/0046-identity.md), [ADR-0047](adr/0047-workspace.md), [ADR-0048](adr/0048-sessions.md), [ADR-0049](adr/0049-projects.md), [ADR-0050](adr/0050-environments.md), [ADR-0051](adr/0051-quality.md), [ADR-0052](adr/0052-delivery.md), [ADR-0053](adr/0053-infrastructure.md), [ADR-0054](adr/0054-interaction.md), [ADR-0055](adr/0055-workflows.md) and [G0–G6](diwan/delivery.md) supersede old sequencing. Re-scope unbuilt Go-only, Electron-only and fixed-frame tasks. DIW-992 and P28 start with Neo4j. Personal Balanced is the new personal default. Lite stays independent of external services by default and supports explicit Neo4j selection. No graph comparison is pending. No implementation task is closed by this record.

Each phase ends with something usable daily. Task IDs (`DIW-###`) become the first items on Diwan's own board once Phase 2 ships (P10 — build it with itself).

Legend: **S** ≤ ½ day · **M** ≤ 2 days · **L** must be split before work starts. FR/US references point to [02](02-product-requirements.md).

## Public product site

| Task | Outcome and acceptance | Size | Status |
|---|---|---|---|
| DIW-1015 | [GitHub Pages site](../website/README.md) with bilingual responsive pages, both themes, interactive Meet Diwan tabs and localized Desktop screenshots, feature concepts, sync illustration, shared button states, platform downloads, mobile availability, CLI guide, prototype benchmarks, Coding and Security use cases, reporting guidance, searchable terms of use, an Enterprise contact page, an About page, release notes and distinct beta and planned features. Test the site on PRs and publish it on pushes to `main`. No pending dependencies. | M | In progress. [Local acceptance evidence](../website/README.md#checks) |

## Current implementation snapshot

Reviewed on 14 December 2026 against `main` at `19b2937`. Phase 1 remains open. The [desktop beta](https://github.com/nasraldin/diwan/releases/tag/v0.1.0-beta.82) ships installers and packages for macOS, Windows and Linux. The [release run 49145625074](https://github.com/nasraldin/diwan/actions/runs/49145625074) passed all six desktop E2E jobs. Stable promotion remains pending.

The Go node serves both the desktop and Compose. DIW-977 removed the empty CLI and workflow packages. The TypeScript server, runner, contracts, policy and adapters remain for parity work. Earlier test results below apply to the implementation they name. A merged port still needs its own acceptance evidence.

| Area / task | Source state | Evidence and limits |
|---|---|---|
| Foundation, contracts, tokens and i18n (DIW-101–104) | Implemented | Workspace manifests; `packages/contracts/src/api`, generated OpenAPI/Swift client; `packages/tokens`; `packages/i18n`. Schemas for future entities do not imply their features exist. |
| API and owner auth (DIW-105–106, DIW-956–958, DIW-975) | Implemented | `node/internal/api` serves the desktop HTTP routes alongside the schema API. The desktop uses the generated Connect client for discovery, sessions, page operations and event recovery (DIW-976). Projects, board, Assistant and approvals remain pending. |
| Desktop and the node on this Mac (DIW-975; packaging DIW-107b) | Implemented | `apps/desktop/src/node`, `src/main` and `electron-builder.config.mjs`. The app installs or finds `diwan` and talks to it over the local socket. Quitting leaves the node running. The package does not contain PostgreSQL, Temporal or Node.js. Signing/passkey limits: [14 §5](14-security-and-privacy.md#5-desktop-app-signing). |
| Runner and adapters (DIW-108–110, DIW-961–965) | Implemented | `node/internal/runner`, `node/internal/adapters` and `node/internal/runs` cover Claude Code, Codex, worktrees, checkpoints and run controls. See the [migration evidence](superpowers/plans/2026-11-21-go-node-migration.md#diw-965-runs). |
| First run (DIW-111) | Implemented with documented gaps | `apps/desktop/src/renderer/first-run`, `sign-in.tsx`; [S12 implementation](screens/S12-onboarding.md#implementation-diw-111). Creates the first workspace, then opens Home. |
| Workspace overview (DIW-112) | In progress | `apps/desktop/src/renderer/screens/{overview,overview-setup,setup-checklist,add-machine-dialog}.ts(x)`: the S14 checklist C1–C3 from live node data, C4–C6 locked, and the dashboard after setup ([S14 implementation](screens/S14-workspace-overview.md#implementation-diw-112)). |
| Desktop shell and local-folder runs (DIW-113) | Implemented | `apps/desktop/src/renderer/{app,home,run-view,start-run}.tsx`; [S01](screens/S01-home.md#implementation-diw-113) and [S04](screens/S04-run.md#implementation-diw-113) list the sections and actions that later tasks deliver ([mapping](#home-and-run-view-sections-still-to-build)). Routes also include Overview, Board, Agents, Library and the new-project wizard (`apps/desktop/src/renderer/route.ts`). |
| Usage (DIW-114) | Implemented | `node/internal/usage`, `GET /v1/usage`; `apps/desktop/src/renderer/{usage-view,usage-present,home}.tsx`; [S08 implementation](screens/S08-usage.md#implementation-diw-114--today-by-account) and Home's *Usage today* ([S01](screens/S01-home.md#implementation-diw-114)). The rest of S08 is DIW-507. |
| Server deployment (DIW-115, DIW-974) | Implemented | [Compose and backup/restore guide](../deploy/README.md). The API image is the Go node. The stack was started, backed up, restored and reached by the desktop's A2 check on 23 November 2026 with the opt-in suite (`DIWAN_COMPOSE_TEST=1`, 12 tests); The hosted Compose job enables integration tests with `APP_COMPOSE_TEST=1`. |
| Policy engine (DIW-401, DIW-967) | Go node + TypeScript package | `node/internal/policy` ports `decide()`, P03 `Authorise`/`ValidateGrant`, and the API gate for procedures registered with `SetGatedProcedure` (DIW-967). `packages/policy` remains until DIW-977. Run routes still need policy enforcement (DIW-703, DIW-402 and DIW-403). |
| Catalog validation (DIW-512) | Implemented | `packages/i18n/src/{validate,icu,context,skeleton}.ts` and shared format fixtures. Runtime text editing/publishing and language packs (DIW-513–516) remain planned. |
| Workflows, code hosts and main CLI | Go engine and CLI built | `node/internal/flows` provides the Temporal implementation (DIW-968). Product workflows remain planned. The `diwan` CLI covers every schema method and offline commands (DIW-971). The legacy `diwan-runner` CLI remains. Only `packages/codehosts` is a scaffold in this group. |
| Board and projects | Partial interface | `screens/board.tsx` presents live runs as cards. In `screens/new-project.tsx`, creation is available only in preview. Work items, project provisioning and their APIs remain pending. |
| Assistant, mobile/web clients, notification service and Notch | Planned | Contracts/designs exist for portions of these features. `apps/ios`, `apps/web`, `apps/android`, `packages/assistant`, `packages/notch-geometry` and `packages/notch-native` do not exist yet. Auth notifications are recorded by `apps/server/src/auth/notify.ts`; general routing/delivery is pending. |

Historical design evidence and implementation plans describe their own starting points. Use this snapshot and the linked source/spec implementation sections for current status; do not infer completion from a Figma frame, task number or unchecked historical plan.

## How to read the roadmap

Four plans describe delivery. Each owns one question; none overrides another.

| Plan | Owns | Use it for |
|---|---|---|
| [Current implementation snapshot](#current-implementation-snapshot) | What the source contains today | Whether something exists |
| Phases 0–6 (DIW-001–605) | The original personal control-room tasks and their acceptance criteria | Foundation and control-room work |
| [Approved platform backlog](#approved-platform-implementation-backlog) (DIW-701–744, plans P01–P44) | The expanded platform slices, their dependencies and gates | Platform work; the [dependency graph](#plan-dependency-graph) gives the order |
| [Community and Enterprise stages](#community-and-enterprise-delivery-track) 1–6 | Product outcomes and the gate before each stage | Release scope, not task order |

[What to build next](#what-to-build-next) gives the order across the plans, and the [traceability map](architecture/traceability.md) places each task in the architecture. The [Notch track](#diwan-notch-delivery-track) has its own plan. Where a backlog row extends an earlier task (its last column), finish or reconcile the earlier task first. If two plans disagree, stop and raise it; do not pick one.

## Task status

Every task row carries one status. It changes only with the evidence shown, in the pull request that earns it ([engineering standards §9](engineering/engineering-standards.md#9-task-lifecycle)).

| Status | Meaning | Evidence to move here |
|---|---|---|
| Proposed | Suggested; not yet accepted | A row with the reason |
| Approved | Accepted by the owner; not started | Owner approval recorded |
| Ready | Definition of Ready met: every dependency Done, acceptance criteria and open decisions settled | Dependencies Done |
| In progress | A branch or pull request is open | The pull request |
| Implemented | Code merged | The merge commit |
| Verified | Every acceptance criterion has evidence | Test names, CI run, screenshots |
| Done | Implemented, verified and documented | All of the above |
| Blocked | Cannot continue | What blocks it, and who can unblock it |
| Deferred | Postponed by the owner | The decision |
| Cancelled | Will not be done | The decision |
| Superseded | Replaced by another task | Link to the replacement |
| Needs rework | Done or implemented, but found wrong | What is wrong, and the task that fixes it |

The phase tables (DIW-001–605) predate this column and their rows are not completion checkboxes. Their status is recorded here, from the [snapshot](#current-implementation-snapshot):

| Tasks | Status | Evidence and what is still owed |
|---|---|---|
| DIW-101, 106, 108–110 | Implemented | Code merged (snapshot). Not **Verified**: no pass recorded each acceptance criterion against evidence |
| DIW-103 | Implemented | All 249 token tests passed against the committed Figma export on 26 November 2026. Of its 214 variables, 42 names were absent from their live collection and 172 had different WEB code syntax. DIW-919 owns the coordinated token and caller rename. Current Figma parity remains open. |
| DIW-102 | Verified | Each acceptance criterion has a named test in `packages/contracts` (checked against the current docs on 12 November 2026). Entities and nested shapes: `entities.test.ts` "docs/04 entities", "canonical field names (docs/04 §2)". Events: `events.test.ts` "has exactly the 12 normalised types", "lists the 19 v1 event ids", "wraps %s with its entity" (all 10 `DomainEvent` variants). Settings and actions: `catalogs.test.ts`. OpenAPI: `openapi.test.ts` "matches the committed openapi/openapi.json". Swift client: `packages/contracts/scripts/generate-swift-client.sh` and the CI job `swift client` (`DecodingTests`). CI `verify` and `swift client` passed on the pull request (#60) |
| DIW-104 | Verified | Every acceptance criterion has a test in `packages/i18n/src`, run by the `verify` job. All glossary terms: `glossary.test.ts` (every term has a key with exactly its English and Arabic; no `glossary.*` key without a term). ICU plurals for Arabic: `catalogs.test.ts` (six forms in Arabic per plural key) and `create.test.ts` (the form chosen for 0, 1, 2, 3, 10, 11, 99, 100, 103 and 111). Text for every `ValidationMessage` key and every setting label and description: `contracts.test.ts`, which also ties `mode.*`, `preset.*`, `risk.*`, `scope.*`, `status.*` and `error.*` to their contract lists. Not checked by a machine: how each string reads ([19 §6](19-voice-and-copy.md)); the tasks that own the feature namespaces answer for their strings. CI `verify` passed on the pull request (#59) |
| DIW-105 | Verified | Each acceptance clause has a named test in `apps/server` (checked against the current docs on 12 November 2026). Events over WS: `src/routes/events.test.ts` › "replays the log, says caught_up, then streams new events live" and "resumes after a disconnect from the last seq received, without repeats or gaps". Migrations: `src/db/migrate.test.ts` › "run when the server is a process configured by the environment (Compose)" and "run when the control plane is embedded (the child entry, runEmbedded)". Requests validated: query in `src/http/contract.test.ts` › "refuses %s with a 400 ApiError carrying i18n keys", body in `src/routes/runs.test.ts` › "needs a signed-in owner and an agent account on that machine" and `src/routes/totp.test.ts` › "disable needs a valid code". Public views only: `src/http/contract.test.ts` › "serialise through the public schema, so record-only fields never leave the server" and "registers every route in @diwan/contracts". CI `verify` passed on the pull request (#58) |
| DIW-115 | Verified | Each criterion has a named test in `apps/desktop/src/server-connection`. One command up: `compose.integration.test.ts` › "comes up with one command…" and "refuses to publish the API beyond loopback and the tailnet unless asked for", and `compose.static.test.ts` (in CI; it also fails on any Compose form it cannot read). Nightly `pg_dump`: the five backup tests (the nightly set holds its three dumps and matches its `SHA256SUMS`) and four restore tests of `compose.integration.test.ts`. Desktop can connect (A2 "On my server"): `server-connection.test.ts` (in CI), `src/main/session.test.ts` › "sends no password or setup code when the transport rule refuses the server now" (in CI), and › "lets the desktop's A2 check connect and create the owner with the setup code" (B1 through the app's own owner session). `compose.integration.test.ts` needs Docker. All 12 passed locally on 13 November 2026 after the deep review. The hosted Compose quality job now enables the suite with `APP_COMPOSE_TEST=1`. Still owed for Done: the two Tailscale routes in [`deploy/README.md`](../deploy/README.md) were not exercised, and the A2 screen is DIW-111's |
| DIW-107, 107b | Implemented | On 26 November 2026 a Developer ID-signed Foundation app bundle passed deep strict signature verification in a fresh macOS runner VM. With system directories on PATH and the local connection selected, two launches reached API health and both normal quits stopped the app and API. DIW-107b still needs the stock-Mac criterion with no development tools installed. Notarised signing stays with the owner ([14 §5](14-security-and-privacy.md#5-desktop-app-signing)) |
| DIW-111 | Implemented | On 26 November 2026 the maintainer confirmed that both “Set up Touch ID” and “Sign in with Touch ID” succeeded on the Developer ID-signed Foundation build on a physical Mac. The fresh macOS source VM completed US-14 in 12.1 seconds with a virtual authenticator. Additional gaps: [S12 implementation](screens/S12-onboarding.md#implementation-diw-111) lists what is not built |
| DIW-113 | Implemented | The task's own scope is built: the shell, Home's Running now, the Run view and starting a run on a local folder. The sections of [S01](screens/S01-home.md#implementation-diw-113) and [S04](screens/S04-run.md#implementation-diw-113) that are not built were never part of this task: each waits for the task that produces its data ([below](#home-and-run-view-sections-still-to-build)) |
| DIW-114 | Implemented | Usage captured per run and account, `GET /v1/usage`, the Usage view for today by account and Home's *Usage today* ([S08](screens/S08-usage.md#implementation-diw-114--today-by-account), [S01](screens/S01-home.md#implementation-diw-114)). Period filter, charts, budgets and the other KPIs are DIW-507 |
| DIW-112 | In progress | C1–C3 are built in the desktop and worked out from what the node reports, so progress survives a restart; C4–C6 are locked until their tasks land ([S14 implementation](screens/S14-workspace-overview.md#implementation-diw-112)). Unit tests: `apps/desktop/src/renderer/screens/overview-setup.test.ts` (order, done, locked, time left) and `packages/ui/src/setup-checklist.test.tsx`. Checked by hand in the running app in English and Arabic, light and dark. The Linux VM shell E2E compared the checklist before and after restarting Electron ([PR #149](https://github.com/nasraldin/diwan/pull/149)) |
| DIW-211, 212 | Approved | Not started as tasks. Part of their behaviour exists ahead of their phase: the runner already makes per-run worktrees and checkpoints and checks `HANDOFF.md`; per-task behaviour needs work items (DIW-209) |
| DIW-401 | Implemented | `decide()` and its tests exist. No app calls it: wiring is DIW-402, DIW-403 and P03 |
| DIW-512 | Implemented | The catalog validator and its tests |
| Phase 0 design tasks (DIW-001–018) | See [`docs/design/HANDOFF.md`](design/HANDOFF.md) | Design status is kept there, not here |
| Every other DIW-2xx–6xx task | Approved | Not started. A task sized **L → split** is not Ready until it is split into tasks of one pull request each |

None of the phase tasks listed above is **Done**. DIW-102, DIW-104, DIW-105 and DIW-115 are **Verified**; the remaining phase tasks still need acceptance review. The first task to touch each area records that evidence or opens the rework.

## What to build next

Start with [G0 baseline fixtures](diwan/delivery.md). Branch into the headless Rust contract and GPUI slice after capturing beta behavior. Follow the authority, transfer, memory and integrated release gates. Split each into independently reviewed tasks with evidence.

Track FR-129–135 through the [installation acceptance matrix](diwan/lifecycle.md#delivery-checks). Reuse DIW-985 for managed services and DIW-988–989 for resource controls. Validate [all six configuration features](diwan/setup.md#six-configuration-features) before broad rollout.

Track FR-136–151 through [supervisor delivery](diwan/delivery.md#supervision-evidence-across-gates). Require the 21-day scenario, S01–48 ownership checks, X1–X8 fixtures and separate [fleet and endurance reports](diwan/supervisor-benchmarks.md).

Track FR-152–167 through [security delivery](diwan/delivery.md#security-evidence-across-gates). Record actual provider support, policy compatibility and recovery evidence before rollout.

Track FR-168–183 through [resource delivery](diwan/delivery.md#resource-evidence-across-gates). DIW-988–989 cover settings and enforcement. Keep endurance results separate from the architectural decision.

### Historical sequencing before ADR-0033

**Prior order as of 17 December 2026.** [ADR-0023](adr/0023-headless-node.md) through [ADR-0032](adr/0032-member-roles.md) put new backend work in Go. DIW-701–702 and DIW-948–960 are Done. The desktop cutover merged in [PR #131](https://github.com/nasraldin/diwan/pull/131). [DIW-965](superpowers/plans/2026-11-21-go-node-migration.md#diw-965-runs) and [DIW-975](superpowers/plans/2026-11-21-go-node-migration.md#diw-975-the-desktop-app-uses-the-node-on-its-own-machine) have acceptance evidence. The steps below describe dependencies. Approval and completion are recorded in the task rows.

1. **DIW-977 prerequisites are complete.** The [desktop client migration](superpowers/plans/2026-11-21-go-node-migration.md#diw-976-the-desktop-main-process-uses-the-generated-client) now covers run controls, runner management, token isolation and event recovery after sleep.
2. **Retire the TypeScript backend incrementally (DIW-977).** DIW-964, 966, 967, 974 and 976 are Done. Keep each reference implementation until its cases have parity evidence or a documented disposition. Kubernetes installation (DIW-978) is a separate proposal.
3. **Close Foundation.** The [milestone checks](#open-milestone-items-after-the-foundation-audit) and seven-day trial can proceed alongside migration. Interface work can continue on [run details](#run-details-and-context-usage), [sharing](#sharing-a-run) and the [composer](#composer). DIW-774 waits for DIW-217.
4. **Finish agent questions and policy enforcement.** DIW-216 needs the answer route and UI. The runner supports `run.send`. Apply P03 (DIW-703), then DIW-402 and DIW-403 to run operations including answers. DIW-967 provides the policy engine and API gate.
5. **Continue the [first platform batch](superpowers/plans/2026-11-10-platform-expansion/README.md#first-implementation-batch-after-plan-review).** P07, P08, P26, P09–P10 and P06. P26 follows P08. P06 review waits for DIW-214, which depends on DIW-201 and DIW-202.

Tasks in one step that own different files may run in parallel ([documentation standards §3](engineering/documentation-standards.md#3-tasks)); steps run in order.

### Home and Run view sections still to build

DIW-113 built the parts of S01 and S04 that have data today. Each remaining section is delivered by the task that produces what it shows, so no extra task is needed (this closes DIW-753).

| Screen section | Delivered with |
|---|---|
| S01 Needs you: questions | DIW-216 |
| S01 Needs you: approvals | DIW-403 |
| S01 Since you last looked | DIW-505 |
| S01 rail: Usage today | DIW-114 |
| S01 rail: Ready queue; S04 acceptance criteria | DIW-209 |
| S01 workspace switcher and projects | DIW-112, DIW-205 |
| S01 toolbar Search | DIW-508 |
| S01 Ask Diwan | DIW-217 |
| S01 Pause all, its confirmation and the Paused banner | DIW-408 |
| S04 composer and Waiting for an answer | DIW-216 |
| S04 handoff alert with *Open new run* | DIW-213 |
| S04 file diff | P06 (DIW-706) |
| S04 Take over | P13 (DIW-713); P06 must not present the read-only terminal as takeover |

### Decided: overlapping phase and platform tasks

**Owner decision, 11 November 2026 (DIW-752):** each piece of work is delivered once. Where a platform task covers an earlier task's acceptance criteria, the earlier task is Superseded and any criterion the platform task lacked moves into it. Where it does not, the two tasks keep separate scopes, stated below, and the one that defines the shared contract goes first.

Comparing the acceptance criteria showed that no earlier task is covered in full, so none is Superseded outright. The scopes are divided instead:

| Earlier task | Platform task | Who delivers what | Order |
|---|---|---|---|
| DIW-216 agent questions | P06 (DIW-706) session interaction and Git review | DIW-216 is the **first slice of P06**: the answer route, the composer and Waiting for an answer, built to P06's case `answer_resumes_exact_waiting_attempt`. P06 then adds checkpoints, restore, diff and review | DIW-216, then the rest of P06 |
| DIW-214 change requests and CI status | P06 (DIW-706) | DIW-214 owns code-host webhooks and CI status on the card. P06 uses them for review actions and does not rebuild them | DIW-201/202, DIW-214, then P06's review step |
| DIW-402 runner-side enforcement | P03 (DIW-703) constraints and grants | P03 owns the action request, the grant, mandatory constraints and the checks at server dispatch and before the runner acts. DIW-402 owns compiling policy into each agent's own controls (hooks, sandbox, command and path guards) and denying writes to the shared gitdir | P03, then DIW-402 |
| DIW-403 ApprovalWorkflow and S05 | P03 (DIW-703) | P03 owns the stored approval, its binding to the exact input, revision and policy version, and its single use. DIW-403 owns waiting, timeout behaviour, *Always allow here* and the S05 screen | P03, then DIW-403 |
| DIW-209 board and work items | P04 (DIW-704) native project work | P04 owns the contracts, storage, dependency and WIP rules, claims and readiness. DIW-209 is **narrowed to the board screen** (S02) on top of P04's routes | P04, then DIW-209 |
| DIW-405 planner and S11 | P04, P05 | Unchanged. The planner proposes through P05's tools into P04's work items | P04, P05, then DIW-405 |
| DIW-217 Assistant v1 | P05 (DIW-705) typed supervisor tools | DIW-217 is the **first slice of P05**: the read tools, the conversation store and the panel (S16), built to P05's tool contracts. It does not wait for P24. The rest of P05 adds action tools, model selection and evidence retrieval | DIW-217, then the rest of P05 |
| DIW-218–220 Assistant routing, basic mode, setup mode | P05 (DIW-705) | Unchanged. P05 preserves basic mode and does not build it | DIW-217, then each |
| DIW-404 dispatcher | P13 (DIW-713), P15 (DIW-715) | DIW-404 owns single-node dispatch, using P04's exclusive claim. P13 adds resource budgets, P15 adds assignments across nodes | P04, DIW-404, then P13 and P15 |
| DIW-406 reviewer, QA stage and Definition of Done gate | P16–P18 (DIW-716–718) quality engine | DIW-406 is **narrowed to the reviewer stage**. Its QA stage and gate are **Superseded by P18**, which now carries the criterion "Awaiting You only with CI, review and evidence" | DIW-406 (reviewer), P16, P17, then P18 |

The plan sections for P03–P06 and P18 state the same split. The rule in [How to read the roadmap](#how-to-read-the-roadmap) still applies to any pair not listed: stop and ask.

## Community and Enterprise delivery track

The personal control-room plan below is the starting point for the broader product adopted in [ADR-0016](adr/0016-community-and-enterprise.md). Existing DIW task IDs remain stable. They do not cover the whole new vision, and none of the expanded capabilities become implemented by appearing in this track.

| Stage | Delivery outcome | Gate before moving on |
|---|---|---|
| 1 · Community MVP | Reliable agents, isolated execution, a native board and project import | A real project completes the supported workflow with checkpoints and verifiable results; stronger isolation work extends the current worktree baseline |
| 2 · Engineering tools | Code intelligence, QA, Database Studio and document/file tools | Source-linked intelligence, revision-bound test evidence, safe database access and usable viewers/editors on the supported platform matrix |
| 3 · Connected teams | Project membership/RBAC, shared authority, ordinary connectors, two-way sync and full migration | Two-user/node collaboration, access isolation, conflict recovery and migration reconciliation work without Enterprise |
| 4 · Extension readiness | Public, versioned extension APIs and Enterprise licensing infrastructure | Community builds independently; module authorisation, offline licensing, safe expiry and export/downgrade have evidence |
| 5 · Enterprise administration | Corporate identity, fleet management and central governance | Organisation policies do not weaken Community project permissions; disconnected customer operation is verified |
| 6 · Enterprise programmes | Compliance, portfolio analytics and supported operations | Retention, attestations and reporting have their own acceptance plans; support offers state their actual commitments |

Local/on-premises operation, offline installation, security, observability, data portability and EN/AR quality apply throughout. Local-model support belongs in Community; a user may still choose cloud providers. DEV/QA/PP/PROD delivery and gates stay Community and build on project, QA and policy foundations. Stage order does not make ordinary environment or integration capability a paid dependency.

Prepare extension and data boundaries from the start, but do not build commercial modules ahead of the Community product. Split each new capability into scoped tasks with its domain/auth decisions and acceptance evidence before implementation. The capability requirements are [FR-64–75](02-product-requirements.md#217-community-platform-expansion); approved task keys are now mapped in the backlog below; estimates remain a scheduling decision.

### Reconciliation with the existing phase plan

- DIW-111/113 already provide first-run and desktop run-view foundations; DIW-114 is implemented for today by account (the rest of S08 is DIW-507); DIW-112 is in progress (C1–C3 built).
- DIW-201–221 cover the initial host/board/Assistant scope. External work-system sync, full migration and team authority need additional work; the existing tasks do not imply those features.
- DIW-401 implements a standalone policy engine. Team roles, organisational policy distribution and backend module entitlements are separate integration/design work.
- DIW-509 is the local-model integration task. Its old “optional” wording means installation is the user's choice, not that offline AI support is excluded from Community.
- DIW-211/212 have partial foundations in the current runner. Additional containers/VMs, QA and deployment environments require their own tasks and evidence.
- Mobile, web and Notch work retain their existing dependencies. No current screen or package is renamed to match an illustrative future package tree.

## Phase overview

| Phase | Goal | You can… | Exit criteria |
|---|---|---|---|
| **0 · Design** | Screens and prototypes for first run and the core flows | Walk through the whole product in Figma, EN and AR | S12, S14, S15, S16, S01–S06 approved on desktop; iOS core approved; F0–F3, F7 prototyped |
| **1 · Foundation** | Secure install, first run, replace terminal windows | Install Diwan, create your owner account and workspace, scan your Mac, start Claude Code / Codex runs and watch them live with usage | 1 week of daily use without opening a terminal to check an agent |
| **2 · Projects, board & Assistant** | Diwan owns projects; work flows through a board; you can ask Diwan anything | Create/import projects on GitHub/GitLab/local, plan tasks, run them in sandboxes, automatic handoff on limits, change requests, chat with the Assistant (with fallback and basic mode) | A project created by Diwan end-to-end; a limit handled automatically; Assistant answers with all providers cooling (basic mode) |
| **3 · Mobile & notifications** | Follow up away from the desk | Answer questions, approve and ask Diwan from iPhone and Telegram | F2, F3 and F7 done for real from the phone |
| **4 · Supervisor & quality gates** | Diwan assigns and verifies work under your policies | Dispatcher, Planner, Reviewer/QA, policies Off/Ask/Notify/Auto, approvals with evidence, Assistant actions under policy | A full week where every merge passed an Approval with evidence |
| **5 · Polish & breadth** | Comfort and coverage | Skills registry, budgets, web client, WhatsApp/email, retro, more adapters, local model, move-to-server | v1 success criteria in [02 §5](02-product-requirements.md) |
| **6 · Android** *(on hold)* | Native Android phone & tablet | Everything the iOS & iPadOS app does, on Android | Starts only after Phases 0–5 are complete |

Arabic/English and RTL are **not** a phase: every UI task includes both languages from day one.

### Open milestone items after the foundation audit

Phase 0 and Phase 1 sign-off remain open. On 5 December 2026 the maintainer approved delivering the engineering fixes in [PR #134](https://github.com/nasraldin/diwan/pull/134) while tracking these items here.

| Milestone item | Evidence still needed |
|---|---|
| Phase 1 daily-use trial | No completed trial is recorded. Record seven days of actual use without opening a terminal to check an agent. The synthetic seven-day fixture covers Usage queries. |
| DIW-115 · Tailscale access | From a second device on the tailnet, verify desktop access through both documented routes: HTTPS with Tailscale Serve and a direct connection to the tailnet IP. See the [deployment guide](../deploy/README.md#2-reach-it-over-tailscale). |
| DIW-008 · Large text | Review the iPhone core flows at enlarged Dynamic Type sizes in English and Arabic. The existing iPhone SE check covers screen width. See the [design evidence](design-evidence/DIW-008/README.md#checks). |
| DIW-919 · Token drift | Reconcile the committed tokens and their callers with the published library. Of 214 audited variables, 42 names were absent and 172 had different WEB code references. |
| DIW-112 · Workspace overview | Review the C1–C3 ordering tests and Linux restart evidence from [PR #149](https://github.com/nasraldin/diwan/pull/149) for sign-off. C4–C5 remain placeholders until code hosts and projects land. C6 is optional. First-run workspace creation and run-view controls have separate test coverage. |

---

## Phase 0 · Design

Design order: S12 → S14 → S15 → S16 → S01 → S02/S03 → S05 → S04 → S06 → iOS → rest.

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-001 | S12 First run A1–B3 + sign-in (desktop, EN/AR, light/dark) | M | All steps and error states from the spec; passkey + recovery-code sheets; mirrored AR |
| DIW-002 | S14 Workspace overview: checklist C1–C6 (all item states) + dashboard state | M | Locked/active/done/skipped states; folder-layout preview; Assistant wake-up moment |
| DIW-003 | S15 New project wizard D1–D8 + provisioning progress (incl. failure + retry) | M | Three start modes; GitHub/GitLab/local variants; review list; live steps |
| DIW-004 | S16 Assistant panel: answers with source chips, confirmation card, provider-switched note, basic mode, setup "Fill for me" | M | All banners and cards; ⌘K entry; AR mixed-direction message |
| DIW-005 | S01 Home (EN/AR, light/dark) | M | Matches spec; states from [10 §5](10-ux-and-information-architecture.md) |
| DIW-006 | S02 Board + S03 Task detail | M | 7 columns, WIP, DoR indicator, side sheet tabs; AR right-to-left board |
| DIW-007 | S05 Approval + S04 Run + S06 Notifications panel | M | Approval modal + always-allow confirmation; run states (live, waiting, limited, failed) |
| DIW-008 | iOS core: pairing/sign-in, Home, Inbox, Approval sheet (Face ID), Run, Ask | L → split | 402×874; Dynamic Type; AR mirrored |
| DIW-009 | iOS system surfaces S13 (push categories, Live Activity, widgets) | S | Compact/expanded/minimal presentations |
| DIW-013 | iPad layouts for S12, S14, S01, S02, S03, S05, S06, S16 (portrait + landscape, Split View check) | L → split | iPad rules in [screens/README](screens/README.md); EN/AR |
| DIW-010 | Desktop S07 Agents, S08 Usage, S09 Settings, S10 ⌘K, S11 Plan | L → split | Each per spec |
| DIW-011 | Web: sign-in/pairing + responsive Home/Board/Approvals/Assistant | M | 1440/1024/768/390. All drawn in *Diwan — Web* (39 rows × 4 widths × EN/AR × Light/Dark, 624 frames); frame map and responsive rules in the [DIW-011 evidence](design-evidence/DIW-011/README.md) |
| DIW-012 | Prototypes F0 (first run), F1–F3, F7 | S | Clickable on desktop and iOS frames. All five flows run end to end in EN/AR × Light/Dark (desktop F0, F1, F7; iPhone F2, F3, F7; iPad F7), with the missing states drawn; play-tested by the owner 13 Nov; [evidence](design-evidence/DIW-012/README.md), status in [HANDOFF](design/HANDOFF.md) |
| DIW-018 | S17 Languages & text: A–I and all states (desktop EN/AR, light/dark) + iOS subset | M | Every section and state in [S17](screens/S17-languages.md); editor with plural fields and preview; mirrored AR. All drawn on desktop (20 rows) and on iOS & iPadOS; frame maps in S17 › Design, design status in [HANDOFF](design/HANDOFF.md) |

## Phase 1 · Foundation

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-101 | Monorepo scaffold (pnpm, Turborepo, TS config, lint, Vitest, CI) | S | `pnpm build test lint` green in CI; layout per [13 §2](13-tech-stack.md) |
| DIW-102 | `packages/contracts`: entities, events, settings schema, OpenAPI generation | M | Zod schemas for all [04](04-domain-model.md) entities incl. Owner, Device, CodeHostConnection, ProjectClone, ProvisioningRun; OpenAPI emitted; Swift client script |
| DIW-103 | `packages/tokens` from Figma variables (CSS + Swift) | S | Light/dark/RTL CSS variables; names = Figma code syntax |
| DIW-104 | `packages/i18n` en/ar catalogs + glossary keys | S | All glossary terms; ICU plurals for Arabic; text for every `ValidationMessage` key and `settings.<key>.label/description` from `@diwan/contracts` (test) |
| DIW-105 | Server: Fastify, Postgres (Drizzle), events table, WebSocket | M | Events streamed over WS; migrations run in Compose and embedded mode; request/response bodies validated with `@diwan/contracts`, responses use the public views (no `*Record`) |
| DIW-106 | **Owner auth**: create-owner endpoint (first run only), argon2id, passkeys (SimpleWebAuthn), TOTP, recovery codes, device sessions, revoke, idle lock, failed-attempt lock | M | US-13; no sign-up after owner exists (test); new-device Critical event emitted; TOTP secret encrypted at rest, only `secretRef` stored (test); lift the loopback-only restriction: the server listens on any host, and every route except the public ones needs a session ([03 §2.1](03-architecture.md)) (test); every route is protected, including `/v1/events/stream` (only the routes marked public, such as health and first-run owner creation, are open) (test); revoking a device closes its open event stream (test) |
| DIW-107 | **Embedded control plane** in Electron (server + embedded Postgres + Temporal dev server, health supervision) | M | Fresh Mac: app starts everything with no Docker; restart-safe. From source here; the fresh-Mac evidence moves to DIW-107b |
| DIW-107b | **Package the desktop app** with the embedded control plane (electron-builder, vendored Temporal/Node/Postgres outside asar, ad-hoc signing) + fresh-Mac VM evidence; notarised signing stays with the owner | S | Packaged app on a fresh macOS VM with no Homebrew/Node/Docker starts everything; restart-safe |
| DIW-108 | Runner daemon: register, heartbeat, **tool scan**, **home folder** creation, implicit `localCli` accounts, run lifecycle, log streaming | M | FR-53/54; scan table matches installed tools; reconnect without losing events |
| DIW-109 | Adapter: claude-code (headless, events, usage, rate-limit detection) | M | Contract tests: start, activity, question, usage, rate_limited, finish |
| DIW-110 | Adapter: codex (exec/SDK, events, usage, rate-limit detection) | M | Same contract tests pass |
| DIW-111 | Desktop **first run** S12 (A1–B3, sign-in) | M | US-14 timings; EN/AR; passkey works with Touch ID |
| DIW-112 | Desktop **workspace overview** S14 with checklist C1–C3 (C4–C5 placeholders) | M | Items unlock in order; resumable after app restart |
| DIW-113 | Desktop shell: sidebar, Home (Running now), Run view with xterm + timeline; start a run on a local folder | M | Pause/stop; EN/AR switch; DOM types added in `apps/desktop` and `packages/ui` tsconfigs only (not `tsconfig.base.json`); the page is served from a custom protocol and the `grantFileProtocolExtraPrivileges` fuse is turned off ([03 §2.7b](03-architecture.md)) |
| DIW-114 | Usage capture + Usage view (today, by account) | S | Every run shows tokens/cost; subscription remaining marked ≈ |
| DIW-115 | Server deploy: docker-compose (postgres, temporal, server), Tailscale notes, backups | S | One command up; nightly pg_dump; desktop can connect to it (A2 "On my server") |

## Phase 2 · Projects, board & Assistant

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-201 | `packages/codehosts`: CodeHost interface + **GitHub** (App manifest flow, create repo, protect, labels, webhooks, PR, checks, merge, drift, short-lived push tokens) | L → split | Contract tests against a sandbox org |
| DIW-202 | **GitLab** CodeHost (cloud + self-hosted URL, token, MR, pipelines, protected branches, webhooks) | M | Contract tests against a test group on self-hosted GitLab |
| DIW-203 | **Local** CodeHost (local branches, Diwan review, squash/ff merge) | S | Local-only project completes a task end-to-end |
| DIW-204 | Checklist C4 Code hosts + workspace defaults | S | FR-56; connections testable; defaults applied in wizard |
| DIW-205 | **New project wizard** S15 (D1–D8) incl. stack/command detection | M | Three modes; draft autosave; review list generated from plan |
| DIW-206 | **ProjectProvisionWorkflow** P1–P11, retry from failed step, no auto-delete | M | US-15/US-16; each step idempotent (re-run test) |
| DIW-207 | Project templates (Node TS, Next.js, .NET API, Python FastAPI, SwiftUI, Terraform, Helm, docs) + generated AGENTS.md/CLAUDE.md + CI files per host | M | Template builds and tests pass in CI on creation |
| DIW-208 | CloneWorkflow (on-demand clones on other machines), main-clone fast-forward, dirty detection | S | Never modifies a dirty main clone (test) |
| DIW-209 | Board screen S02 on P04's work items: columns, DnD rules, WIP, DoR indicator, dependencies. Storage and rules are P04 ([decision](#decided-overlapping-phase-and-platform-tasks)) | M | S02 behaviours |
| DIW-210 | Temporal TaskWorkflow (implement → change request) | M | Survives server restart mid-run |
| DIW-211 | Beta baseline, superseded for new execution by DIW-1028. Per-task worktrees in `.diwan/worktrees`, branch naming, checkpoint commits | S | Two tasks never share a worktree; main clone untouched |
| DIW-212 | `HANDOFF.md` contract enforced by runner | S | Run cannot finish without updated handoff + checkpoint |
| DIW-213 | [Rate-limit recovery](diwan/ai-economics.md) and bounded cooldown | M | With a confirmed checkpoint and eligible alternative target resume under two minutes. Verify Fixed waits. |
| DIW-214 | Change requests & CI status ingestion (GitHub + GitLab webhooks) | M | PR/MR linked on card; CI status visible |
| DIW-215 | Task detail S03 (overview, runs, activity, diff) | M | Per spec |
| DIW-216 | Agent questions: `question` → Needs you → answer → resume. First slice of P06 ([decision](#decided-overlapping-phase-and-platform-tasks)) | S | Answer from desktop resumes the run |
| DIW-217 | **Assistant v1**: panel S16, conversation store, read tools (`diwan.query`, repo read), source chips. First slice of P05 ([decision](#decided-overlapping-phase-and-platform-tasks)) | M | Answers cite live data; EN/AR replies |
| DIW-218 | Assistant routing: quick/deep tiers, account selection, mid-turn fallback, "answered by" | M | Provider switch mid-conversation keeps context (test) |
| DIW-219 | Assistant **basic mode** grammar (EN/AR) for core intents | S | US-18; works with all accounts cooling |
| DIW-220 | Assistant setup mode: `diwan.form.fill` for checklist + wizard; actions as confirmation cards (always confirm until Phase 4 policies) | M | US-17; never submits; never touches auth fields |
| DIW-221 | DriftCheckWorkflow + `repo.drift_detected` with Fix | S | Removing a webhook on host is detected within 24 h and fixed in one click |

## Phase 3 · Mobile & notifications

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-301 | Notification service: events → rules → threads → deliveries + log | M | Routing per [08](08-notifications.md); read state synced |
| DIW-302 | Desktop notifications panel S06 (tabs shared with Assistant) | S | Tabs, threads, keyboard actions |
| DIW-303 | iOS app: sign-in/pairing, Home, Inbox, Board (read), Run timeline | L → split | Generated Swift client; EN/AR; dark mode |
| DIW-304 | APNs push with actionable categories | S | Approve/Deny/Reply from lock screen (low/medium risk) |
| DIW-305 | Approval sheet with Face ID for high risk | S | High risk cannot be approved without biometrics |
| DIW-306 | Live Activities + widgets | M | Run progress live; Pause from widget |
| DIW-307 | iOS **Ask** (text + push-to-talk) using the Assistant API | S | Same cards as desktop; Face ID on high-risk confirmations |
| DIW-308 | Telegram bot (owner chat only): notifications, approve/deny, reply, quick capture, free text → Assistant | M | Unknown chat ids ignored and audited |
| DIW-309 | iPadOS adaptive layouts: split view navigation, multi-column Board with drag and drop, keyboard shortcuts, Stage Manager | M | FR-44a; works in Split View ⅓ and ½ |

## Phase 4 · Supervisor & quality gates

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-401 | Policy engine (`decide`) + action catalog (incl. `repo.*`, `project.create`, `assistant.*`) + scopes/locks + explain | M | Unit tests for every catalog action; explain output as in [07](07-settings-and-policies.md) |
| DIW-402 | Runner-side enforcement (Claude hooks, Codex sandbox, command/path guards), after P03's grants ([decision](#decided-overlapping-phase-and-platform-tasks)) | M | Blocked actions return reason to agent; audit entry; the agent sandbox denies writes to the shared gitdir's `config`, `config.worktree`, `info/` and `hooks/` (the main clone's `.git` and its `worktrees/<name>/` folders), so no agent can change the Git settings, attributes or hooks the runner and other runs read (docs/14 §2) |
| DIW-403 | ApprovalWorkflow + S05 on all clients, on P03's stored approvals ([decision](#decided-overlapping-phase-and-platform-tasks)) | M | Timeout behaviours; always-allow creates scoped rule |
| DIW-404 | DispatcherWorkflow (ready-queue, capacity, WIP, path overlap, machine assignment) | M | Assignment reasons recorded; no double assignment |
| DIW-405 | Planner + S11 proposal review (`plan.apply`) | M | Invalid planner JSON rejected; accepted items DoR-checked |
| DIW-406 | Reviewer stage (different provider). The QA stage and DoD gate are Superseded by P18 ([decision](#decided-overlapping-phase-and-platform-tasks)) | M | A review by another provider's profile is recorded before QA; the gate criterion moved to P18 |
| DIW-407 | Settings UI S09 generated from schemas + CLI `diwan config`, inside the modal shell of DIW-780 ([settings](platform/settings.md)) | M | Same keys in UI and CLI; audit + revert; i18n keys (EN/AR) for the scope levels (Global / «عام», Workspace, Project, Agent, [S09](screens/S09-settings.md)) and for the “Local only” code host ([S14](screens/S14-workspace-overview.md), [S15](screens/S15-new-project.md)) |
| DIW-408 | Presets, Away mode, quiet hours, kill switches | S | Pause all stops runs < 10 s on every client |
| DIW-409 | Assistant actions under policy (`assistant.act`, `assistant.run_command`), policy proposals | S | Auto actions skip confirmation; Ask shows card; policy changes always Ask 🔒 |

## Phase 5 · Polish & breadth

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-501 | Skills registry + per-adapter compilation | M | One skill reaches Claude, Codex and opencode runs |
| DIW-502 | Budgets + `budget.exceed` | S | Run pauses at budget per policy |
| DIW-503 | Web client build + responsive layouts | M | Approvals and Assistant usable at 390 px |
| DIW-504 | Email (digest, critical, signed links) + WhatsApp escalation | M | Links single-use, 15-min expiry |
| DIW-505 | Manager: daily catch-up, weekly retro | S | "Since you last looked" on Home |
| DIW-506 | Adapters: opencode, gemini-cli | M | Contract tests pass |
| DIW-507 | Usage view complete (charts, budgets, per task) | S | Per S08 |
| DIW-508 | ⌘K command palette full (actions + Ask Diwan) | S | Per S10 |
| DIW-509 | Community local-model support (Ollama candidate), installed at the user’s choice | S | Full answers with a compatible local model and no cloud provider; absent model reported clearly |
| DIW-510 | **Move to server** migration (embedded → self-hosted) | M | Data counts verified; runners re-pointed; devices re-sign-in |
| DIW-511 | Architect "study this codebase" for imported projects | S | Produces AGENTS.md + overview as a change request |
| DIW-512 | *(planned, [21](21-languages-and-text.md))* `validateCatalog` + `context.json` (with protected groups) + ICU-subset rule (incl. `=N` selectors) in `packages/i18n`; package tests use it (can start any time) | S | Every §5 error and warning has a test; built-ins pass with none; shared plural/format fixture file |
| DIW-513 | *(planned)* **Custom text**: TextOverride/Draft/Publish, bundles + live update, editor (S17 C–G), preview in app, protected keys, CLI `diwan i18n`, glossary terms of 21 §12 | L → split | Edit → preview → publish → revert round trip (test); protected key edits warn and refuse duplicates; agent proposal needs `language.change` approval |
| DIW-514 | *(planned)* **Language packs**: add/import/export (translator kit), import report, fallback to base, direction/metrics/digits (`data-metrics` token selector), system fonts, open `Locale`, channel `language`, notifications rendered at delivery | M | Import a French file → active on desktop, web and Telegram; missing keys fall back to base; upgrade marks new and changed keys |
| DIW-515 | *(planned)* **Diwan translates**: TranslateLanguageWorkflow (estimate, terms first, batches, validator loop), new-strings delta, *Suggest with Diwan* | M | Survives restart; result is a draft only; flagged strings first; cost shown in Usage |
| DIW-516 | *(planned)* iOS: `DiwanI18n` Swift ICU-subset formatter with CLDR plural data, bundle cache (app group), S17 iOS subset via `POST /text/validate` | M | Same output as TypeScript for the shared fixture file |

## Phase 6 · Android *(on hold — starts after Phases 0–5)*

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-601 | Android design: phone + tablet for the core screens (Material 3 patterns, Diwan brand, EN/AR) | L → split | Same specs as iOS & iPadOS; navigation bar (phone) / rail + list-detail (tablet) |
| DIW-602 | Tokens pipeline → Compose theme (colors light/dark, typography incl. Readex Pro, dimensions) | S | Generated from Figma variables |
| DIW-603 | Android app shell: sign-in/pairing, Home, Inbox, Board, Run, Ask (Kotlin + Compose, generated API client) | L → split | FR-44b; RTL; dark theme |
| DIW-604 | FCM push with actions, BiometricPrompt approvals, ongoing run notifications | M | High risk requires biometrics |
| DIW-605 | Home-screen widgets (Glance) + quick settings tile (Pause all) | S | Needs-you count; pause from tile |

## Risks & open questions

| Risk | Mitigation |
|---|---|
| Agent CLIs change output formats | Adapter contract tests; pinned versions |
| Subscription limits are opaque | Learned estimates labelled "≈"; detection from limit messages |
| GitHub App permissions feel broad | Manifest-created private app owned by you; permissions listed in C4 before install |
| Self-hosted GitLab versions differ | Feature detection on connect; minimum supported version documented |
| Embedded Temporal/Postgres on a laptop | Health supervision; one-click Move to server |
| Antigravity has no headless mode | Treat as second-class (pty-generic) until it does |
| Scope creep | Each phase must be used daily before the next starts |

### Open decisions

Found by the follow-up audit of 12 November 2026. Resolved choices are recorded inline. Only unresolved choices block their named tasks until the owner decides; an agent that reaches one stops and asks ([AGENTS.md §3](../AGENTS.md#3-how-to-work)).

| Decision | The two readings | Blocks | Task |
|---|---|---|---|
| Preset migration checks (names settled) | [ADR-0036](adr/0036-supervision.md) settles Supervised, Balanced (default) and Autopilot | Verify migration, stored semantics and composer labels before rollout | DIW-873 |
| Isolation boundary (settled) | [ADR-0037](adr/0037-security.md) requires verified OS isolation for execution. Worktrees separate files only | Verify each provider and risk class before enabling it | DIW-874 |
| Authentication scope (settled) | [ADR-0060](adr/0060-review-governance.md) retains authentication protections. Memberships and optional VPN apply to the target. | Verify device revocation and multi-tenant isolation before rollout | DIW-875 |
| Artifact distribution | [ADR-0061](adr/0061-review-integration.md) separates data from packages. [ADR-0034](adr/0034-knowledge-graph.md) settles the graph. | Verify specific payloads before bundling | DIW-876 |

## Diwan Notch delivery track

[Feature requirements](22-diwan-notch.md) define the optional Mac activity surface. The track depends on Phase 1 desktop/server foundations, Phase 2 Assistant/events and Phase 4 enforcement for mutations. Read-only activity, clocks/progress and startup can precede policy-gated actions. Attachments and settings follow their explicit contracts; future widgets remain deferred. Allocate board task IDs when implementation is scheduled; existing phase numbers do not change. Implementation tasks (N0.1–N6.4), platform matrix and dependencies: [notch native implementation plan](superpowers/plans/2026-11-08-notch-native-implementation.md) and [ADR-0013](adr/0013-notch-host.md).

## Approved platform implementation backlog

Owner approved the plan on 10 November 2026. These are documentation task keys, not newly created GitHub issues. Existing DIW-001–605 remain stable. The status column uses the [task statuses](#task-status) and is not runtime completion evidence: DIW-701/702 are documentation tasks that PR #49 delivered (ADR-0017–0019, [platform specifications](platform/) and this backlog). It merged on 11 November 2026 (`9349fef`), so both are Done; every other row is Approved, not started. Size/release dates are assigned when each slice is scheduled; broad provider/commercial expansions must be split before code.

| Key | Status | Approved delivery slice | Plan | Existing work to extend |
|---|---|---|---|---|
| DIW-701 | Done (PR #49, `9349fef`) | Record PostgreSQL/Temporal core and Neo4j knowledge architecture | [P01](superpowers/plans/2026-11-10-platform-expansion/01-decisions-and-documentation.md) | DIW-105/107/107b/210/510 |
| DIW-702 | Done (PR #49, `9349fef`) | Publish domain specifications and reconcile the roadmap | [P02](superpowers/plans/2026-11-10-platform-expansion/01-decisions-and-documentation.md) | All existing roadmap tasks; no renumbering |
| DIW-703 | Approved | Add mandatory constraints and versioned action grants | [P03](superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | DIW-401/402/403/409 |
| DIW-704 | Approved | Persist native project work and readiness | [P04](superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | DIW-205/209/215/405 |
| DIW-705 | Approved | Expose typed supervisor tools and model selection | [P05](superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | DIW-217–220/405/409/509 |
| DIW-706 | Approved | Complete session interaction, checkpoints and Git review | [P06](superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | DIW-113/201–203/214–216 |
| DIW-707 | Approved | Define environment, guest and automation contracts | [P07](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | FR-65; DIW-402 |
| DIW-708 | Approved | Persist isolated workspaces and recover before cleanup | [P08](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | DIW-208/211/212/402 |
| DIW-709 | Approved | Manage provider installation and offline toolpacks | [P09](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | New toolchain work |
| DIW-710 | Approved | Deliver the supported Tart execution slice | [P10](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Mac isolation extension |
| DIW-711 | Approved | Deliver Windows QEMU/WHPX execution | [P11](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Windows platform extension |
| DIW-712 | Approved | Deliver Linux KVM/libvirt and provider alternatives | [P12](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Linux platform extension |
| DIW-713 | Approved | Schedule background resources and safe live viewing | [P13](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | DIW-404/502 |
| DIW-714 | Approved | Model node identity, membership and enrollment | [P14](superpowers/plans/2026-11-10-platform-expansion/04-collaboration.md) | FR-64; ADR-0014/0015 |
| DIW-715 | Approved | Implement exclusive assignments and partition recovery | [P15](superpowers/plans/2026-11-10-platform-expansion/04-collaboration.md) | DIW-404; runner recovery foundation |
| DIW-716 | Approved | Persist QA plans, cases, runs and manual results | [P16](superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | DIW-209/406; FR-68 |
| DIW-717 | Approved | Discover and execute existing test frameworks | [P17](superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | DIW-406 |
| DIW-718 | Approved | Build grounded QA planning, autonomy presets and gates | [P18](superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | DIW-403/405/406/408/409 |
| DIW-719 | Approved | Manage official Android toolchains and device leases | [P19](superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | New; distinct from DIW-601–605 |
| DIW-720 | Approved | Route iOS builds, devices and supported UI tests | [P20](superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | New iOS build/device provider |
| DIW-721 | Approved | Authorise revision-bound workspace file access | [P21](superpowers/plans/2026-11-10-platform-expansion/06-workspace-and-documents.md) | FR-71; existing file references |
| DIW-722 | Approved | Add code, PDF/media viewers and artifact review | [P22](superpowers/plans/2026-11-10-platform-expansion/06-workspace-and-documents.md) | DIW-215; FR-71 |
| DIW-723 | Approved | Run LibreOffice processing in an isolated worker | [P23](superpowers/plans/2026-11-10-platform-expansion/06-workspace-and-documents.md) | FR-71 |
| DIW-724 | Approved | Import projects with secret-safe staged discovery | [P24](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | DIW-205/511; FR-66/67 |
| DIW-725 | Approved | Provide Database Studio connections, browsing and query control | [P25](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | FR-67 |
| DIW-726 | Approved | Store immutable artifacts and reproducible evidence | [P26](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | FR-68/71; DIW-406 |
| DIW-727 | Approved | Compare declared and live database schemas | [P27](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | FR-67/69 |
| DIW-728 | Approved | Build a revision-aware source evidence graph with Neo4j as primary and Relational Graph as the lightweight option | [P28](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | DIW-511; FR-66 |
| DIW-729 | Approved | Analyse changes and display architecture evidence | [P29](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | FR-66 |
| DIW-730 | Approved | Add permission-aware hybrid retrieval and local embeddings | [P30](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | DIW-509/511; FR-66 |
| DIW-731 | Approved | Model environments, targets, connections and bindings | [P31](superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | FR-69 |
| DIW-732 | Approved | Connect Kubernetes, Linux hosts and container targets | [P32](superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | New delivery adapters |
| DIW-733 | Approved | Respect GitOps authority and stage infrastructure expansion | [P33](superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | DIW-201/202; new delivery track |
| DIW-734 | Approved | Promote immutable releases with gates and recovery | [P34](superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | DIW-406; FR-69 |
| DIW-735 | Approved | Define work/document connector SDK and integration modes | [P35](superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | DIW-201/202 partial overlap; FR-70 |
| DIW-736 | Approved | Implement Jira progress and permission-aware Confluence ingestion | [P36](superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | FR-70 |
| DIW-737 | Approved | Build durable sync and three-way conflicts | [P37](superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | FR-70 |
| DIW-738 | Approved | Migrate with reconciliation and explicit authority cutover | [P38](superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | FR-70 |
| DIW-739 | Approved | Add remaining work systems and offline import/export | [P39](superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | DIW-201/202; FR-70 |
| DIW-740 | Approved | Define public extension loading and Community independence | [P40](superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | FR-72–75; docs 23/24 |
| DIW-741 | Approved | Specify and implement safe offline Enterprise licensing | [P41](superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | Commercial scope; no CE runtime implementation now |
| DIW-742 | Approved | Stage Enterprise governance modules without closing Community | [P42](superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | Commercial scope |
| DIW-743 | Approved | Verify cross-platform clients and bilingual product flows | [P43](superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | DIW-301–309/503/512–516/601–605; Notch track |
| DIW-744 | Approved | Close observability, backup and upgrade recovery | [P44](superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | DIW-115/502/510; FR-73 |

The [master plan](superpowers/plans/2026-11-10-platform-expansion/README.md) owns dependency gates and recovery sequencing. P01–P44 are stable plan references mapped above. Acceptance cases live beside each detailed task; no app/test evidence was generated by approving this documentation. Stage Community execution and evidence before broad connectors/commercial modules.

### Plan dependency graph

Generated from the **Depends on** line of each plan task and grouped by the master plan's [delivery gates](superpowers/plans/2026-11-10-platform-expansion/README.md#dependency-and-delivery-gates). An arrow points from a task to one that needs it. The dashed arrow is conditional: P21 needs P14 only for remote nodes. `pnpm check:governance` fails if the plans gain a cycle, an unknown dependency or a task missing from the table above; regenerate this graph when a **Depends on** line changes.

```mermaid
flowchart LR
  subgraph G0["G0 reviewed specification"]
    P01["P01 · DIW-701"]
    P02["P02 · DIW-702"]
  end
  subgraph G1["G1 controlled local execution"]
    P03["P03 · DIW-703"]
    P06["P06 · DIW-706"]
    P07["P07 · DIW-707"]
    P08["P08 · DIW-708"]
    P09["P09 · DIW-709"]
    P10["P10 · DIW-710"]
    P26["P26 · DIW-726"]
  end
  subgraph G2["G2 useful native factory"]
    P04["P04 · DIW-704"]
    P05["P05 · DIW-705"]
    P16["P16 · DIW-716"]
    P17["P17 · DIW-717"]
    P18["P18 · DIW-718"]
    P21["P21 · DIW-721"]
    P22["P22 · DIW-722"]
    P23["P23 · DIW-723"]
    P24["P24 · DIW-724"]
    P25["P25 · DIW-725"]
    P27["P27 · DIW-727"]
    P28["P28 · DIW-728"]
    P29["P29 · DIW-729"]
  end
  subgraph G3["G3 distributed correctness"]
    P14["P14 · DIW-714"]
    P15["P15 · DIW-715"]
  end
  subgraph G4["G4 integration and delivery"]
    P31["P31 · DIW-731"]
    P32["P32 · DIW-732"]
    P33["P33 · DIW-733"]
    P34["P34 · DIW-734"]
    P35["P35 · DIW-735"]
    P36["P36 · DIW-736"]
    P37["P37 · DIW-737"]
    P38["P38 · DIW-738"]
    P39["P39 · DIW-739"]
  end
  subgraph G5["G5 supported Community release"]
    P11["P11 · DIW-711"]
    P12["P12 · DIW-712"]
    P13["P13 · DIW-713"]
    P19["P19 · DIW-719"]
    P20["P20 · DIW-720"]
    P30["P30 · DIW-730"]
    P43["P43 · DIW-743"]
    P44["P44 · DIW-744"]
  end
  subgraph G6["G6 Enterprise"]
    P40["P40 · DIW-740"]
    P41["P41 · DIW-741"]
    P42["P42 · DIW-742"]
  end
  P01 --> P02
  P02 --> P03
  P02 --> P04
  P03 --> P05
  P04 --> P05
  P24 --> P05
  P03 --> P06
  P08 --> P06
  P02 --> P07
  P03 --> P08
  P07 --> P08
  P07 --> P09
  P08 --> P10
  P09 --> P10
  P08 --> P11
  P09 --> P11
  P08 --> P12
  P09 --> P12
  P08 --> P13
  P10 --> P13
  P12 --> P13
  P03 --> P14
  P04 --> P14
  P08 --> P15
  P14 --> P15
  P04 --> P16
  P26 --> P16
  P08 --> P17
  P16 --> P17
  P05 --> P18
  P16 --> P18
  P17 --> P18
  P09 --> P19
  P13 --> P19
  P17 --> P19
  P09 --> P20
  P13 --> P20
  P17 --> P20
  P03 --> P21
  P08 --> P21
  P14 -.-> P21
  P21 --> P22
  P26 --> P22
  P09 --> P23
  P21 --> P23
  P22 --> P23
  P04 --> P24
  P08 --> P24
  P21 --> P24
  P03 --> P25
  P24 --> P25
  P03 --> P26
  P08 --> P26
  P25 --> P27
  P26 --> P27
  P01 --> P28
  P24 --> P28
  P26 --> P28
  P16 --> P29
  P27 --> P29
  P28 --> P29
  P01 --> P30
  P05 --> P30
  P28 --> P30
  P03 --> P31
  P04 --> P31
  P26 --> P32
  P31 --> P32
  P31 --> P33
  P32 --> P33
  P18 --> P34
  P26 --> P34
  P32 --> P34
  P33 --> P34
  P03 --> P35
  P04 --> P35
  P24 --> P36
  P26 --> P36
  P35 --> P36
  P15 --> P37
  P35 --> P37
  P36 --> P37
  P37 --> P38
  P35 --> P39
  P37 --> P39
  P02 --> P40
  P40 --> P41
  P40 --> P42
  P06 --> P43
  P13 --> P43
  P18 --> P43
  P22 --> P43
  P25 --> P43
  P29 --> P43
  P34 --> P43
  P38 --> P43
  classDef progress stroke-width:3px
  class P01,P02 progress
```

A task is **Ready** only when every task it depends on is **Done**. P01–P02 (thick border) are Done since PR #49 merged. P03, P04 and P07 depend on nothing else in this graph, so they are the first that can become Ready; the order to take them in is [What to build next](#what-to-build-next).

## Run details and context usage

Approved by the owner on 11 November 2026, from the request to show for each run what coding tools show for their own sessions: the environment, context usage, loaded tools, instruction files, changes and the list of steps with their durations. Not built. The [specification](platform/run-details-and-context.md) (FR-90) records the owner's four decisions. The [plan](superpowers/plans/2026-11-11-run-details-and-context.md) holds each task's files, interfaces, acceptance cases and order.

It builds only on what exists (the runner, the adapters, run events and the Run view), so nothing in the platform plan blocks it. It is scheduled beside the Phase 1 work on the Run view ([What to build next](#what-to-build-next), step 2).

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-758 | In progress: three states of the rail are drawn ([evidence](design-evidence/DIW-758/README.md)); the Timeline steps and other states are owed | Design the Run details sections on S04: Environment, Context, Loaded, Instruction files, Changes, every state, EN/AR, light/dark | — | S |
| DIW-759 | Approved | Contracts and projection: `RunSession`, `RunContextUsage`, `RunChanges`, run events `session`, `context`, `changes`, three nullable columns on `runs` | — | M |
| DIW-760 | Approved | Claude Code adapter reports the model, tools, tool servers and context usage, from recorded transcripts | DIW-759 | S |
| DIW-761 | Approved | Codex adapter reports what its stream states and declares the rest unsupported | DIW-759 | S |
| DIW-762 | Approved | Runner lists instruction files, throttles context events and reports diff statistics after each checkpoint | DIW-759 | M |
| DIW-763 | Approved | Desktop Run details rail renders every section and state | DIW-758, 759, 760, 762 | M |
| DIW-764 | Approved | Timeline steps show running or finished and their duration: paired `command` and `tool_call` events from both adapters | DIW-758 | M |

DIW-758 and DIW-759 can start together; DIW-760, 761 and 762 can then run in parallel, since each owns a different folder. The change request and its checks arrive in this panel with DIW-214, and artifacts with P26; neither is a task here.

## Sharing a run

Approved by the owner on 11 November 2026 for the export file, from the request for the private or public session link that coding tools offer; share links are deferred. Nothing exists today: no export, no link, no public route for run data. The [specification](platform/run-sharing.md) (FR-91) delivers a self-contained export file, and defers a link on the owner's own server, because a link is the first route that would serve owner data to an anonymous caller. The [plan](superpowers/plans/2026-11-11-run-sharing.md) holds each task's detail.

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-765 | In progress: the export dialog is drawn in two states ([evidence](design-evidence/DIW-765/README.md)); progress, the exported file and the export list are owed | Design the share dialog and the shared page, every state, EN/AR, light/dark | — | S |
| DIW-766 | Approved | Run snapshot builder (redacted, bounded, pure), the `run.share` action, the `run.shared` event, the snapshot route with step-up | — | M |
| DIW-767 | Approved | Export a run to one self-contained HTML file from the desktop app | DIW-765, DIW-766 | M |
| DIW-768 | Deferred by the owner, 11 November 2026; if reopened it needs an accepted ADR first | Share links: expiring, revocable, served by a public read-only route | DIW-767 | M |

## Composer

Approved by the owner on 11 November 2026, from the request to check Diwan's message box against the one coding tools have. Not built. The [specification](platform/composer.md) (FR-92) records the owner's six decisions. Today a basic `Composer` exists in `packages/ui` and the Assistant's composer is designed ([S16](screens/S16-assistant.md)); the model picker, effort, limits, commands, connections and the autonomy indicator were neither specified nor built. Because Diwan supervises agents from several providers, every model, effort level and limit shown comes from the owner's own accounts. The [plan](superpowers/plans/2026-11-11-composer.md) holds each task's detail and order.

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-769 | In progress: three states are drawn ([evidence](design-evidence/DIW-769/README.md)); the other controls and states are owed | Design the composer controls: model, effort, limits, where, scope, attachments, commands, connections, autonomy; every state, EN/AR | — | M |
| DIW-770 | Approved | Contracts: `ProviderModel`, `AccountLimitWindow`, `ModelChoice`; a model on `StartRunRequest` and `RunSpec` | — | S |
| DIW-771 | Approved | Adapters and the runner scan report each account's models, options and limit readings, and start a run with a chosen model and effort | DIW-770 | M |
| DIW-772 | Approved | Server stores what accounts offer, validates every choice and records it on the run | DIW-770, DIW-771 | M |
| DIW-773 | Approved | The composer component (multiline, drafts, Stop, control row) and starting a run with it: model, effort, limits, where | DIW-769, DIW-772 | M |
| DIW-774 | Approved | The Assistant's composer: scope, attachments, `/` commands, connection switches, the autonomy chip | DIW-773, DIW-217; DIW-501 for commands and connections | M |
| DIW-775 | Approved | Dictation on macOS, on-device only | DIW-773 | S |

DIW-769 and DIW-770 can start together. DIW-773 is useful before the Assistant exists: it lets the owner start a run with a chosen model and see the account's limits. DIW-774 waits for the Assistant.

## Settings, activity, Library and extensions

Approved by the owner on 11 November 2026, after reviewing the settings, profile and account screens of several coding and chat products and asking for the same reach, organised for Diwan. Not built. Three specifications: [settings](platform/settings.md) (FR-93), which makes Settings a modal with search and adds the sections it lacked, and [activity, insights and the Library](platform/activity-and-library.md) (FR-94, FR-95), for what turned out not to be settings; and [extensions](platform/extensions.md) (FR-96), the skills, connectors, plugins and marketplaces system the owner asked for, built on the formats and marketplaces the market already has. Plans: [settings](superpowers/plans/2026-11-11-settings.md), [activity and Library](superpowers/plans/2026-11-11-activity-and-library.md), [extensions](superpowers/plans/2026-11-11-extensions.md).

About a third of what was reviewed already exists in Diwan's code or documents and only needed a place; a third is new; a third belongs to a hosted, paid product and has a self-hosted counterpart or none ([what is left out, and why](platform/settings.md#left-out-and-why)).

**DIW-780 is the first slice of DIW-407** (the Phase 4 settings task): the modal shell and per-device preferences. DIW-407 keeps scoped settings from schemas, the policy sections and the CLI.

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-776 | In progress: the modal, five of its states and the account menu are drawn, and the account row is on every sidebar ([evidence](design-evidence/DIW-776/README.md)); the narrow width, a real backdrop and marking the old frames are owed | Design the Settings modal, its navigation and the account menu | — | S |
| DIW-777 | In progress: the default state of all nine sections is drawn ([evidence](design-evidence/DIW-777/README.md)); other states and sub-screens are owed | Design the sections under You | 776 | M |
| DIW-778 | In progress: the default state of all eight sections is drawn ([evidence](design-evidence/DIW-778/README.md)); other states and sub-screens are owed | Design the sections under Workspace | 776 | M |
| DIW-779 | In progress: the themes and accents exist as Figma variables with their checks ([evidence](design-evidence/DIW-779/README.md)); the code tokens and the pickers are owed | Built-in themes and accents as design tokens, with contrast and status-colour checks | 777 | M |
| DIW-780 | Approved | The Settings modal shell: search, deep links, per-device preferences, account menu. First slice of DIW-407 | 776 | M |
| DIW-781 | Approved | Appearance settings | 779, 780 | M |
| DIW-782 | Approved | Keyboard shortcuts: one command registry, rebinding, the shortcuts sheet | 780 | M |
| DIW-783 | Approved | Account: photo, preferred name, change email, About | 777, 780 | M |
| DIW-784 | Approved | Sign-in management on the server: change password, manage passkeys, passkey-only sign-in, sign out elsewhere | — | M |
| DIW-785 | Approved | Sign-in and security screens, with recommendations | 777, 780, 784 | M |
| DIW-786 | Approved | Security history: filters, search, export | 780 | S |
| DIW-787 | Approved | Machines and keys | 778, 780 | S |
| DIW-788 | Approved | Storage and retention | 778, 780 | M |
| DIW-789 | Approved | Export everything and erase this installation | 778, 780 | M |
| DIW-790 | Approved | What leaves this server, and shared runs | 780; DIW-766 | S |
| DIW-791 | Approved | Archive and delete conversations and runs | 780; DIW-217 | S |
| DIW-792 | Approved | Lockdown | 778; P03, DIW-402 | S |
| DIW-793 | Approved | Assistant settings: instructions, memory, reasoning levels | 777, 780; DIW-217 | M |
| DIW-794 | Approved | Private conversations, unlocked by passkey | 793 | S |
| DIW-795 | Approved | Agents and runs settings: branch prefix, Timeline detail, change requests, review | 778, 780; DIW-407 | M |
| DIW-796 | Approved | Skills and connections screens, with modes by risk | 778, 780; DIW-501, P03 | M |
| DIW-797 | Superseded by DIW-809 | Add a skill or connection with review and pinning | — | — |
| DIW-798 | Approved | Custom work item types | 778, 780; P04, DIW-209 | S |
| DIW-799 | Approved | Environment secrets and setup files | 778, 780; P07, P08 | M |
| DIW-800 | Approved | Sign the commits agents make | 787 | S |
| DIW-801 | Approved | Preview features | 780 | S |
| DIW-802 | In progress: Activity and the Library grid are drawn ([evidence](design-evidence/DIW-802/README.md)); [S18](screens/S18-library.md) is written and the Library's tabs, list, search, viewer, item menu and refused delete are drawn; Activity (all views and states) and the Library (tabs, list, search, viewers, menu, refused delete) are drawn; the Library's loading and could-not-load states and the collapsed sidebar are owed | Design the activity views and the Library | — | M |
| DIW-803 | Approved | Daily usage roll-up, the activity calendar and totals | 802; DIW-114 | M |
| DIW-804 | Approved | How you work: counted insights | 803; DIW-760, DIW-501 | S |
| DIW-805 | Approved | The Library screen | 802; DIW-217, DIW-767, P26 as each exists | M |
| DIW-806 | Approved | Confirm the extension formats against their published specifications and record the decision | — | S |
| DIW-807 | Approved | The extension model: bundles, sources, the digest pin, `extension.install` | 806; DIW-501 | M |
| DIW-808 | Approved | Sources and Discover: folder, Git, existing marketplaces | 807 | M |
| DIW-809 | Approved | Staged install with review and pin | 808; 796 | M |
| DIW-810 | Approved | Connector tools as policy actions, enforced at the runner | 807; P03, DIW-402 | M |
| DIW-811 | Approved | Updates, withdrawals and removal | 809 | S |
| DIW-812 | Approved | Author, validate, package and publish an extension | 807 | M |
| DIW-813 | Deferred | Diwan's own store: needs its own decision on hosting and moderation | 812 | — |
| DIW-814 | In progress: the editor, its dark side, colour picker, a refused import, a saved theme with its menu and delete confirmation, and a custom accent are drawn ([evidence](design-evidence/DIW-814/README.md)); the rename field, a successful import and a card with a theme's own colours are owed | Custom themes: an editor with a live preview, import and export | 779, 781 | M |
| DIW-815 | In progress: five screens are drawn ([evidence](design-evidence/DIW-815/README.md)); navigation between them, refusals and the editor are owed | Design the extension screens: Yours, Discover, sources, review before install, updates, authoring | 776; 806 | M |

DIW-776–789, DIW-801 and DIW-806 need only what is built today. The rest wait for the work named in their row.

## Lifecycle coverage: ten gaps, specified

The owner asked for nothing to be missed from idea to running product. [Coverage of the software lifecycle](platform/lifecycle-coverage.md) walks every stage and found ten gaps (G1–G10). On 11 November 2026 the owner approved specifying all of them. Each now has a specification (FR-97–FR-106) and tasks in one [implementation plan](superpowers/plans/2026-11-11-lifecycle-gaps.md). Not built. Each specification ends with open decisions that its first task settles before code.

**None of this moves ahead of [What to build next](#what-to-build-next).** Most tasks wait for platform work named in their row. The two decision records (DIW-817, DIW-854) and the design tasks (DIW-816, 821, 826, 831, 840, 843) need nothing that is not built.

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| | | **Security of the projects Diwan builds** (FR-97) | | |
| DIW-816 | In progress: the first screen is drawn ([evidence](design-evidence/DIW-816/README.md)); its other states and its place in the app are owed | Design the security views | — | M |
| DIW-817 | Approved | Choose the scanners and define findings and scans | — | M |
| DIW-818 | Approved | Scan for secrets before every push | DIW-817; DIW-402 | M |
| DIW-819 | Approved | Dependency, code and licence scans, findings and their work items | DIW-817; P16, P26, DIW-214, P04 | M |
| DIW-820 | Approved | Gates on findings, waivers and the bill of materials | DIW-819; P18, P34, P03 | M |
| | | **Automations** (FR-98) | | |
| DIW-821 | In progress: the first screen is drawn ([evidence](design-evidence/DIW-821/README.md)); its other states and its place in the app are owed | Design automations | — | M |
| DIW-822 | Approved | The automation model and its policy actions | P03 | S |
| DIW-823 | Approved | Schedules on the workflow engine | DIW-822; the first running workflow (DIW-206) | S |
| DIW-824 | Approved | Event triggers, with loop and duplicate protection | DIW-822; DIW-214 for code host events | M |
| DIW-825 | Approved | Actions, limits, budgets and templates | DIW-823, DIW-824; P04, DIW-507 | M |
| | | **Specifications** (FR-99) | | |
| DIW-826 | In progress: the first screen is drawn ([evidence](design-evidence/DIW-826/README.md)); its other states and its place in the app are owed | Design specifications | — | M |
| DIW-827 | Approved | The convention and the index | DIW-205 | M |
| DIW-828 | Approved | Draft with the Assistant, review and approve | DIW-827; DIW-217, DIW-214 | S |
| DIW-829 | Approved | From an approved specification to linked work | DIW-828; DIW-405, P04 | S |
| DIW-830 | Approved | Change flags and coverage | DIW-829 | M |
| | | **Operating the delivered product** (FR-100) | | |
| DIW-831 | In progress: the first screen is drawn ([evidence](design-evidence/DIW-831/README.md)); its other states and its place in the app are owed | Design health, incidents and runbooks | — | M |
| DIW-832 | Approved | Signals: health checks and alert webhooks | P33 | S |
| DIW-833 | Approved | Incidents and their lifecycle | DIW-832; P03 | S |
| DIW-834 | Approved | Timeline and the linked work item | DIW-833; P04, P34 | S |
| DIW-835 | Approved | Runbooks, starting with rollback | DIW-833; P34, P03 | S |
| DIW-836 | Approved | The incident review draft | DIW-834; DIW-217 | S |
| | | **Documentation, change logs and release notes** (FR-101) | | |
| DIW-837 | Approved | The documentation map and the Definition of Done criterion | DIW-406, P04 | S |
| DIW-838 | Approved | The change log | P34, P04 | S |
| DIW-839 | Approved | Release notes: draft, edit, approve | DIW-838; DIW-217 | S |
| | | **How well agents do** (FR-102) | | |
| DIW-840 | In progress: the first screen is drawn ([evidence](design-evidence/DIW-840/README.md)); its other states and its place in the app are owed | Design the agent figures and suggestions | — | M |
| DIW-841 | Approved | The performance roll-up and figures | DIW-840; DIW-760, DIW-406 | M |
| DIW-842 | Approved | Suggestions for a profile's chain | DIW-841 | S |
| | | **Discussion** (FR-103) | | |
| DIW-843 | In progress: the first screen is drawn ([evidence](design-evidence/DIW-843/README.md)); its other states and its place in the app are owed | Design threads, comments and mentions | — | M |
| DIW-844 | Approved | Threads and comments | DIW-843; P04 | M |
| DIW-845 | Approved | Mentions of people | DIW-844; DIW-301, P14 | S |
| DIW-846 | Approved | Mentions of an agent | DIW-844; P03, DIW-773 | S |
| DIW-847 | Approved | Code host comments, both ways | DIW-844; DIW-214 | S |
| | | **Design handoff** (FR-104) | | |
| DIW-848 | Approved | Design references on work items | DIW-807, P04, P26 | S |
| DIW-849 | Approved | The visual check | DIW-848; P16, P17 | M |
| DIW-850 | Approved | Accepted differences and changed designs | DIW-849 | S |
| | | **Estimating and forecasting** (FR-105) | | |
| DIW-851 | Approved | Cycle-time history | P04, DIW-209 | S |
| DIW-852 | Approved | Forecasts as ranges, with capacity | DIW-851; DIW-772 | M |
| DIW-853 | Approved | Size suggestions | DIW-851 | S |
| | | **An automation interface** (FR-106) | | |
| DIW-854 | Approved | Decide token authentication and the compatibility rule | — | S |
| DIW-855 | Approved | Access tokens | DIW-854; P03 | M |
| DIW-856 | Approved | The command line | DIW-855; DIW-407 | S |
| DIW-857 | Approved | Outgoing webhooks | DIW-854; DIW-301 | M |

## Terminal and companion tools

On 11 November 2026 the owner reported that the terminal's header ignores the dark theme, and stated three things: the terminal must be a real terminal usable anywhere, with the owner's shell and plugins; its frame stays left to right in Arabic while Arabic text inside it is fully supported; and it, like the Notch, must also work by itself. Specified in [terminal](platform/terminal.md) (FR-107) and [companion tools](platform/companion-tools.md) (FR-108), with the [implementation plan](superpowers/plans/2026-11-11-terminal.md).

DIW-860–863 need only what is built today. **None of this moves ahead of [What to build next](#what-to-build-next).**

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-860 | Implemented: built and tested in [pull request 52](https://github.com/nasraldin/diwan/pull/52), which reached `main` inside PR #49. Not Verified; light_theme, dark_theme, theme_switch and contrast have tests, every_theme covers Light and Dark, the only themes in the tokens ([evidence](design-evidence/DIW-860/README.md)); the S04 snapshots and the first run of the desktop end-to-end check are owed from a Mac | The terminal follows the theme: tokens instead of fixed dark values in the built component | — | S |
| DIW-861 | Approved | Decision record for companion tools: packaging, how a standalone tool reaches Diwan, the package boundary | — | S |
| DIW-862 | Approved | Measure Arabic joining and ordering in terminal engines against a fixture set; choose the approach | — | M |
| DIW-863 | In progress: the library part follows the theme, the files were audited, an Arabic example, the Terminal section of Settings and the panel with tabs and twelve of its states, and the Settings section with its menus, font refusal and reset confirmation, are drawn ([evidence](design-evidence/DIW-863/README.md)); a look at every variant is owed | Design the terminal | — | M |
| DIW-864 | Approved | Contracts for terminal sessions and the `terminal.open` policy action | — | S |
| DIW-865 | Approved | Runner pseudo-terminal and the owner's login shell | DIW-864 | M |
| DIW-866 | Approved | `packages/terminal`: the terminal component, with no dependency on the control plane | DIW-860 | M |
| DIW-867 | Approved | Arabic display: joined letters and ordered lines over an unchanged buffer | DIW-862, DIW-866 | L |
| DIW-868 | Approved | Arabic input, cursor, selection, copy and search | DIW-867 | M |
| DIW-869 | Approved | Open a terminal anywhere: project, run workspace, machine, folder; tabs; policy and activity log | DIW-863–866 | M |
| DIW-870 | Approved | Shell integration without editing the owner's files | DIW-869 | S |
| DIW-871 | Approved | The standalone terminal | DIW-861, DIW-869 | M |
| DIW-872 | Approved | Terminal settings: theme, font (CaskaydiaCove Nerd Font by default), cursor, shell, Arabic text, copy and paste rules | DIW-863, DIW-866 | M |

## Audit follow-up tasks

Found by the repository foundation audit (PR #49). The owner approved them on 11 November 2026. Each is its own pull request unless its row says it was delivered here; none is scheduled ahead of [What to build next](#what-to-build-next) except where a row says so.

| Key | Status | Task | Why | Size |
|---|---|---|---|---|
| DIW-745 | In progress. Working-tree scan in PR #49; pinned `gitleaks` history scan in the `security` CI job with `.gitleaks.toml`. GitHub push protection is ready to enable with the [branch protection checklist](engineering/branch-protection.md) once the repository is public (DIW-748) | Secret scanning of Git history and at push: GitHub push protection where the plan allows, otherwise a pinned `gitleaks` step in CI | `pnpm check:governance` scans tracked files for well-known key formats; `gitleaks` covers Git history in CI ([secure development §4](engineering/secure-development.md#4-controls-in-the-order-they-become-necessary)) | S |
| DIW-746 | Implemented in PR #49 (CI change approved by the owner) | Dependency vulnerability audit in CI (`pnpm audit --prod`) | Renovate raises fixes but no check failed on a known vulnerability. The audit was clean when added; how an accepted advisory is ignored, and by whom, still needs a rule | S |
| DIW-747 | Implemented, gated on public: [`.github/workflows/security.yml`](../.github/workflows/security.yml) (`codeql` job) analyses TypeScript with `security-extended` queries. The job is skipped while the repository is private (CodeQL free tier / licence); it starts when the repository is made public | Static analysis with CodeQL for TypeScript, before the first public release | No static analysis ran before this workflow | S |
| DIW-748 | Blocked: protection waits for the repository to be made public, which only the owner can do (owner decision, 11 November 2026). `CODEOWNERS` is delivered; the owner checklist is in [branch protection](engineering/branch-protection.md) | Protect `main`: require a pull request, the `verify`, `security` and `swift client` checks and code-owner review; block force-pushes; give agents their own GitHub identity ([agent governance §5.1](engineering/agent-governance.md#51-nothing-reaches-main-without-the-maintainer-diw-748)). [`CODEOWNERS`](../.github/CODEOWNERS) is in place and has no effect until then | `main` is unprotected; CI and review are not enforced. Until the repository is public the owner works alone and accepts this | S |
| DIW-749 | Approved | Attested agent identity: a launcher (a CI workflow with a pinned model, or the runner recording the adapter and model it started in a run event the agent cannot write) becomes a trusted identity source, and CI checks it against `config/agent-policy.json` ([agent governance §5.2](engineering/agent-governance.md#52-knowing-which-model-did-the-work-diw-749-diw-757)) | Only a launcher can prove which model ran. Needs DIW-748 and exact model ids pinned by the owner | M |
| DIW-750 | Approved | Adopt the `owasp-security` skill after the full review, in its own pull request | Strongest candidate in the [skills evaluation](engineering/ai-skills.md#3-evaluation-11-november-2026) | S |
| DIW-751 | Implemented (with DIW-887): `pnpm e2e` writes every screen state to the ignored `.e2e-results/`, never to `apps/desktop/e2e/screenshots`; `pnpm verify` no longer runs the e2e | Stop the desktop end-to-end tests rewriting committed snapshots on every local run (write to an ignored folder; update only on request) | `pnpm verify` on macOS leaves about 200 changed images in the working tree ([16 §8](16-conventions.md#8-ci)) | S |
| DIW-752 | Done in PR #49 | Decide how overlapping phase and platform tasks are delivered, and mark the superseded ones ([decision](#decided-overlapping-phase-and-platform-tasks)) | Two plans described the same work at different depths | S |
| DIW-753 | Cancelled | Define the unbuilt remainder of DIW-113 as its own task | Not needed: DIW-113's own scope is built, and every unbuilt section of S01 and S04 belongs to a later task ([mapping](#home-and-run-view-sections-still-to-build)). The audit's first reading, that DIW-113 needed rework, was wrong | — |
| DIW-754 | Implemented: `pnpm check:mermaid` with pinned `mermaid@12.3.0` in the `verify` job; keyword checks remain in `check:governance` | Parse every Mermaid diagram in CI with a pinned Mermaid | `pnpm check:governance` checked the diagram type and known keyword mistakes only; two diagrams in PR #49 passed it and failed to parse until rendered by hand | S |
| DIW-755 | Implemented in the follow-up to PR #49 (12 November 2026) | Re-verify how Codex, Gemini CLI, Copilot and Cursor load instruction files, against their current documentation | Only Claude Code's behaviour was verified in the audit. The check found the Cursor and Copilot rows wrong; the table, its sources and the Cursor adapter are corrected ([agent governance §1](engineering/agent-governance.md#1-one-instruction-source)) | S |

Related controls delivered with the security CI work (no separate DIW key; state is in [secure development §4](engineering/secure-development.md#4-controls-in-the-order-they-become-necessary)): OpenSSF Scorecard workflow (public-gated with DIW-748), Diwan Semgrep rules in the `security` job, SonarQube scan workflow (owner-gated on `SONAR_PROJECT_KEY` / `SONAR_TOKEN`, [sonarqube.md](engineering/sonarqube.md)), and scaffolds for Syft+Cosign and Trivy for the first distributed build / release images.
| DIW-756 | Approved | Let the server tests run when the user is root (containers, cloud agent sessions) | The embedded test PostgreSQL fails at `initdb` with "Permission denied" on its temporary folder when `pnpm verify` runs as root on Linux, so an agent in a container cannot run the server tests without `DIWAN_TEST_DATABASE_URL` | S |
| DIW-858 | Approved | Number, unit, duration, size and money formatting helpers in `@diwan/i18n`, with a fixture per row of [19 §4](19-voice-and-copy.md#4-arabic--العربية) in both languages. The owner confirmed the rule on 11 November 2026 | — | S |
| DIW-859 | Implemented, not Verified: built and merged into `main` by [pull request 51](https://github.com/nasraldin/diwan/pull/51) on the owner's instruction, signed off in the merge commit; unit tests pass in CI. The macOS end-to-end assertions in `apps/desktop/e2e/shell.e2e.test.ts` have never been run: run them on a Mac to close the task | Centre the window controls over the collapsed sidebar. The buttons are 52 px wide and placed 24 px from the window edge (`TRAFFIC_LIGHTS` in `apps/desktop/src/main/main.ts`); the collapsed rail is 72 px wide starting at 8 px, so they sit 16 px from its start and 4 px from its end. With the sidebar collapsed the inset must be 18 px (8 + (72 − 52) / 2), in both directions; the renderer has to tell the main process the sidebar mode. Acceptance: equal space on both sides of the controls in the collapsed rail in English and Arabic, unchanged when expanded, and correct after toggling and after a resize | Reported by the owner from the running app on 11 November 2026; the library *Sidebar* is corrected to match | S |
| DIW-757 | Approved | Declared agent model: every agent commit carries an `Agent-Model` trailer, and CI fails a pull request whose agent commits declare no model or one that is not in `authorizedModels`; the policy gains the `declared` enforcement level | Catches a session started on the wrong model or a silent fallback, in interactive sessions where attestation is impossible. Needs exact model ids pinned by the owner first | S |

### Found by the follow-up audit (12 November 2026)

PR #49 merged on 11 November 2026. A follow-up audit of `main` the next day checked the documents against the source code, the whole backlog and each tool's documentation. What it could correct from evidence is corrected in its pull request. What needs the owner's decision, or is too large for a correction, is recorded here as **Proposed**: none of these is approved, and none is scheduled.

| Key | Status | Task | Why | Size |
|---|---|---|---|---|
| DIW-873 | Proposed | Verify the single preset set adopted by [ADR-0036](adr/0036-supervision.md) across storage, policy, composer, QA and onboarding | Preserve existing effective rules. Test ambiguous historical values, locked actions and upgrades without privilege expansion | S |
| DIW-874 | Proposed | Verify L0–L5 enforcement and compatibility under [ADR-0037](adr/0037-security.md) | Check actual provider restrictions, cleanup and refusal to downgrade across all supported platforms | S |
| DIW-875 | Proposed | Verify [ADR-0060](adr/0060-review-governance.md) against ADR-0014 and FR-64. | Test one-time bootstrap, per-device lock and revocation, membership isolation and remote transport without changing beta defaults. | S |
| DIW-876 | Proposed | Resolve artifact packaging and review distribution of managed Neo4j components. Preserve remote and lightweight installations. | [Graph placement](diwan/graph.md) is settled. Verify offline setup, versions and redistribution before bundling. | S |
| DIW-877 | Proposed | Give each unbuilt phase task (DIW-112 and DIW-2xx–6xx, 59 rows) the fields a Ready task needs ([documentation standards §3](engineering/documentation-standards.md#3-tasks)): dependencies, files and ownership, interfaces, acceptance cases, out of scope. Start with the four in [What to build next](#what-to-build-next): DIW-112, DIW-216, DIW-402 and DIW-403. Split the nine tasks sized L (DIW-008, 010, 013, 201, 303, 513, 601, 603, 867) | These rows are one line each, with criteria such as "Per spec" (DIW-215), "Per S08" (DIW-507) and "S02 behaviours" (DIW-209), and no recorded dependencies. Thirty newer tasks depend on them. Only the platform and 11 November plans meet the standard today | L → split by phase |
| DIW-878 | Proposed | Requirement traceability: every task names the FR, US or ADR it serves; every FR names its tasks or is marked Deferred; the [traceability map](architecture/traceability.md) gains a requirement column; `pnpm check:governance` checks both directions | 72 of the 108 requirements in [02](02-product-requirements.md) are named by no task row or plan, and FR-76–89 appear nowhere outside 02. 118 of 262 tasks name no requirement. 02 has no status per requirement, so "Approved in direction" (FR-96–107) is not a defined status | M |
| DIW-879 | Proposed | Write every decided order into the plans' **Depends on** lines and the graph, and make the check read them: DIW-214 before P06's review step, DIW-404 before P13 and P15, DIW-406 before P16, DIW-201/202 before P33, DIW-506 before DIW-501's opencode criterion; P44's "All stateful slices" and P13's "P10–P12" as explicit lists; DIW-759 and DIW-764 are called parallel but both own `packages/contracts/src/events/run-events.ts`. Split the 44-node dependency graph by gate | The check reads only `Pnn` tokens, so a dependency written as a DIW key or in words is invisible to it. The graph renders 5,800 px wide with unreadable crossings, against the twenty-node rule in [documentation standards §4](engineering/documentation-standards.md#4-diagrams) | M |
| DIW-880 | Proposed | One home per platform requirement: merge or cross-reference the overview specifications (FR-64–71) and the detailed ones (FR-76–89) that restate them, and use one status vocabulary in their headers | Pairs such as quality-and-environments and execution-environments, or integrations-sync-and-migration and connector-sync-and-migration, state the same requirement twice, against "every fact has one home". Names drift between them: "Infrastructure target" and "Deployment target"; "Integration Hub" is used once and never defined | M |
| DIW-881 | Proposed | Bring the remaining built diagrams in line with the code: run transitions into `waiting` and out of `handed_off` ([lifecycles](architecture/lifecycles.md), [04 §3.2](04-domain-model.md)); a new sign-in on a device ends its earlier sessions; the runner key can be kept in a file (`--key-store file`), and the server always sends an empty secret list today ([security](architecture/security.md)); four cardinalities in the [data diagram](architecture/data.md) that do not match nullable columns. Add status headers to 05, 08, 09, 12 and 22 | Found by comparing the diagrams with `apps/server` and `apps/runner`; each is small, none changes a decision. Recorded instead of corrected because each needs the code read again by whoever changes it | S |

### Found by the Phase 1 realignment (12 November 2026)

Each Phase 1 task is being checked against the current documents, one pull request per task. These findings fall outside the task that found them. The checks of DIW-107, DIW-108 and DIW-109 confirmed findings inside those tasks that were never applied; they are kept in [the realignment findings](superpowers/plans/2026-11-12-phase-1-realignment-findings.md) for the Go port of the supervisor, the runner and the claude-code adapter. Like the rows above, they are **Proposed**: none is approved, and none is scheduled.

| Key | Status | Task | Why | Size |
|---|---|---|---|---|
| DIW-882 | Proposed | Decide how the web client (DIW-503) reaches the API: served by the server from the API's own origin, or from another origin. If another origin, the server answers CORS preflight for the origins in `DIWAN_ALLOWED_ORIGINS` only, and the request guard ([03 §2.1](03-architecture.md)) stays as it is. Record the decision in 03 §2.1 and [14 §2](14-security-and-privacy.md) | The server has no CORS or preflight handling (`apps/server/src`, checked for DIW-105). The request guard admits a browser request from an allowed `Origin`, but the browser blocks the answer without CORS headers, so a web client on another origin could not call the API. Today's clients send no `Origin`: the desktop app calls the API from its main process. No document says where the web client is served from | S |
| DIW-883 | Proposed | Decide who owns the automatic compaction of run logs in the `events` table after 90 days ([03 §4](03-architecture.md#4-data--storage)). Either add it to DIW-788 (Storage and retention) as an acceptance case, or give it its own task | 03 §4 says run logs are compacted after 90 days; nothing in `apps/server` does it (checked for DIW-105). DIW-788 cites 03 §4, but its plan only measures storage and removes what the owner previews and confirms ([plan](superpowers/plans/2026-11-11-settings.md#diw-788-storage-and-retention)); none of its acceptance cases compacts anything automatically | S |
| DIW-884 | Proposed | Bring two built strings in line with [19 §3](19-voice-and-copy.md#3-english), in both languages: `firstRun.chrome.timeLeft` says "About two minutes left" where 19 §3 asks for digits (DIW-111); and decide whether `run.handedOff.title` ("This run was continued in a new run.") keeps its full stop. 19 §3 rules out full stops on buttons, labels and single-line helpers but does not say whether a title written as a sentence is one; say which in 19 §3 (DIW-113) | Found while checking DIW-104's copy tests. No test can catch either: the catalog does not mark which keys are titles, and spelled-out numbers such as "one-time code" or "the two passwords" are correct elsewhere. `firstRun.chrome.timeLeft` appears in the committed first-run screenshots (`apps/desktop/e2e/screenshots/s12-a1-*`, `s12-a2-*`, `s12-b1-*`), which only a Mac run refreshes ([DIW-751](#audit-follow-up-tasks)); no screenshot shows the handed-off banner | S |
| DIW-885 | Proposed | Price usage on the server: add the price table (`packages/contracts/src/pricing.ts`, per provider and model, kept current by a scheduled check) and the model to `usage` events, so an API-key account's cost is tokens × price ([06 §7](06-agents-and-providers.md#7-usage--credits)) | 06 §7 names the price table and the model in `usage` events as a follow-up with no task key; until then the server prices nothing and passes on the agent's own cost (`costUsd: null` for Codex). Found while checking DIW-102: the `@diwan/contracts` description and docs/13 promised pricing schemas that do not exist | M |
| DIW-886 | Proposed | Give each run route's 409 in the OpenAPI document the codes it answers ([03 §2.1](03-architecture.md)): `run_not_active`, `run_already_paused`, `run_not_paused`, `run_still_stopping`, `run_machine_removed` and `run_refused`, each on the routes that send it, instead of the one shared description | `packages/contracts/src/api/runs.ts` shares one 409 description (`runnerProblems`) that names only `run_not_active` and `run_refused`, so a generated client's documentation leaves out four codes the server sends. The codes themselves are in `ApiErrorCode`; only the route descriptions are short. Found while checking DIW-102 | S |

### Desktop platforms and e2e VMs (14 November 2026)

The desktop app supports only macOS today, and its end-to-end tests run on the developer's own machine. The owner decided that Linux and Windows builds start now, and that Windows VMs use QEMU on every host. Plan: [desktop platforms and e2e in VMs](superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md). Approved by the owner on 14 November 2026; DIW-887 and DIW-888 go first.

| Key | Status | Task | Why | Size |
|---|---|---|---|---|
| DIW-887 | Implemented (PR #69): `pnpm e2e` passed 30/30 in a macOS VM twice on the owner's Mac (4 min 26 s cached), checkout untouched; `pnpm test:tools` 20/20; CI `desktop e2e (macos)` runs `test:e2e` | `pnpm e2e` runs the desktop e2e in a fresh VM of the target OS, chosen by the host: the provider seam and Tart for macOS guests (Linux and Windows guests are refused until DIW-891); a working-tree snapshot goes in, results come out; `--host` only on request; `pnpm verify` stops running the e2e | The e2e opens windows on the developer's Mac and rewrites screenshots in the checkout ([16 §8](16-conventions.md#8-ci), DIW-751) | M |
| DIW-888 | Implemented (PR #70): CI `desktop build (linux)` and `desktop build (windows)` green (run 43771625879: AppImage and .deb x64/arm64; NSIS x64 and arm64, 213.5 and 200.8 MB); in fresh VMs on the owner's Mac on 16 November 2026, the arm64 .deb on Ubuntu 24.04 and the arm64 installer on Windows 11 (per-user, no prompt) each opened the app's first window | Build the desktop app for `linux-x64`, `linux-arm64`, `win32-x64` and `win32-arm64` as well as macOS: Windows programs in the vendor manifest (pinned SHA-256), electron-builder per OS (unsigned in CI), CI jobs `desktop build (linux)` and `desktop build (windows)` (the Windows one in DIW-891's Windows VM). Windows on Arm runs the x64 Postgres under emulation (no arm64 build exists; owner decision) | The app builds only for macOS; every macOS-only assumption added now makes the port larger | L |
| DIW-889 | Implemented (PR #85): CI `desktop e2e (linux)` 30/30 in a fresh Ubuntu 24.04 GNOME VM (run 43805454419); `pnpm e2e --os linux` on the owner's Mac; the control plane starts Postgres, Temporal and the server with no Docker, survives a restart and leaves nothing running; the secret key in the Secret Service keyring, failing closed with Linux text | Run the desktop app on Linux: process supervision without macOS-only calls, `safeStorage` with libsecret failing closed, XDG paths, sign-in without Touch ID; the e2e passes in an Ubuntu desktop VM; CI `desktop e2e (linux)` | DIW-888 builds it; this makes it work and proves it | L |
| DIW-890 | In progress. On the merged DIW-975 desktop, all 32 Electron tests passed on Windows ARM64 and x64, including local installation and service reuse ([CI](https://github.com/nasraldin/diwan/actions/runs/47438880937)). | Run the desktop app on Windows: process supervision with Job Objects, `safeStorage` (DPAPI), `%LOCALAPPDATA%` paths; the e2e passes in a Windows 11 VM under QEMU; CI `desktop e2e (windows)` | The control plane relies on POSIX process groups, signals and `/bin/ps` | L |
| DIW-891 | Implemented (PR #71): Ubuntu 24.04 GNOME and Windows 11 images built from pinned sources on the owner's Mac (16 November 2026: Ubuntu in 7 min, Windows Setup in 11 min, both answering SSH with their own keys); `pnpm e2e --os linux` end to end; CI `desktop build (windows)` green in the QEMU runner, before and after its generic names (runs 43652835492, 43771625879); the Ubuntu image (recipe 3) logs in to a clean desktop, with nothing opened over it; `pnpm test:tools` 40/40 | Scripts for reproducible QEMU base images (Ubuntu LTS desktop, Windows 11) from pinned sources, and the QEMU provider (HVF, KVM or WHPX) that `pnpm e2e` and CI's VM runner use with them; recipes shared with DIW-711 and DIW-712 | DIW-887, 889 and 890 need Linux and Windows VMs that every developer and CI build the same way | M |
| DIW-926 | Implemented (PR #79): `CHANGELOG.md` holds every merged PR (#1–#78); `scripts/governance/pull-request.test.mjs` covers the check (titles, new lines, links, waivers, comments and code blocks, a missing base failing closed); CI `verify` runs it on every pull request | `CHANGELOG.md` in Keep a Changelog format with the history so far, and the pull-request check: a `feat`, `fix` or `perf` PR adds its line under Unreleased (with its link) or gives a reason; Conventional PR titles ([design](superpowers/specs/2026-11-15-releases-changelog-and-user-guide-design.md), [plan](superpowers/plans/2026-11-16-releases-changelog-and-user-guide.md)) | Users and testers need to know what changed, in their words, and releases are cut from it | S |
| DIW-927 | Implemented for beta ([v0.1.0-beta.82](https://github.com/nasraldin/diwan/releases/tag/v0.1.0-beta.82), `19b2937`, 27 assets, [release run 49145625074](https://github.com/nasraldin/diwan/actions/runs/49145625074)). Stable promotion and retry evidence remain open | Releases: on a user-facing merge to `main`, the next SemVer version, the changelog cut, a tag, the macOS app signed with the owner's Developer ID and notarised, Windows and Linux packages for x64 and arm64, a GitHub Release with a download table, `SHA256SUMS.txt` and SBOMs ([design](superpowers/specs/2026-11-15-releases-changelog-and-user-guide-design.md), [plan](superpowers/plans/2026-11-16-releases-changelog-and-user-guide.md)) | Invited testers, and later the public, install real versions instead of building from source | L |
| DIW-928 | Implemented ([PR #87](https://github.com/nasraldin/diwan/pull/87), `c88ab8b`). Check the beta installers in fresh VMs and capture applicable Gatekeeper and SmartScreen warnings | The user guide in `docs/user-guide/`: install on macOS, Windows and Linux, first run and everyday use, updating and uninstalling, step by step with screenshots; a map of the code each page describes, and a check that fails a PR which changes it without the page ([design](superpowers/specs/2026-11-15-releases-changelog-and-user-guide-design.md), [plan](superpowers/plans/2026-11-16-releases-changelog-and-user-guide.md)) | People installing the app need steps that match the app they download | M |
| DIW-929 | Implemented (Windows x64, Ubuntu x64 and Fedora x64 E2E passed in [release run 49145625074](https://github.com/nasraldin/diwan/actions/runs/49145625074)) | An x64 machine in the owner's homelab as a CI runner: the desktop e2e on x64 Windows and Linux, so x64 releases lose their "not yet tested on x64 hardware" mark ([design](superpowers/specs/2026-11-15-releases-changelog-and-user-guide-design.md)) | The owner's Mac is Apple silicon | M |
| DIW-930 | Implemented ([PR #148](https://github.com/nasraldin/diwan/pull/148)): ships the platform-specific Bloom icons ([brand guide](../brand/README.md)) in macOS (`.icns`), Windows (7-frame `.ico` and AppX tiles) and Linux (8 PNG sizes plus window PNG) desktop packages, refreshes desktop e2e snapshots in light and dark, and updates the first-run and everyday-use guides in English and Arabic; reading icon paths from `config/brand.json` stays with DIW-918/DIW-922 | The app's icon in every package: macOS `.icns`, Windows `.ico`, Linux PNG sizes, generated from the brand's app icon (today `brand/svg/diwan-app-icon.svg`), taken from the brand configuration once ADR-0022's DIW-918 exists | Every package shows Electron's default icon (seen in the Ubuntu dock, 16 November 2026) | S |
| DIW-931 | Proposed | Copy that names the device the app runs on: the 43 English strings (and their Arabic) that say "this Mac" or "Touch ID" (first run, control-plane status and errors, sign-in) take the OS's word (this Mac, this computer, this PC) and its sign-in method, or a neutral one; docs/19 checklist in both languages | On Linux and Windows the app says "On this Mac" and offers Touch ID (seen in the e2e, 16 November 2026) | M |

### Desktop window and backdrop (16 November 2026)

On 15–16 November 2026 the owner stated that the desktop window is one design on every operating system (no system title bar, one set of window controls in the sidebar), that toolbar controls have an *Icon and text* and an *Icon only* display at one height, and that the window backdrop is a choice: Glow, the wave wallpaper, Plain, or an image from the owner's machine. The design is drawn in the design system and unpublished ([design handoff](design/HANDOFF.md#desktop-window-backdrop-and-appearance-controls-2026-11-16)). Requirement FR-109, [specification](platform/desktop-window.md), [ADR-0020](adr/0020-one-desktop-window-on-every-os.md) (proposed), [plan](superpowers/plans/2026-11-16-desktop-window-and-backdrop.md). **Every row is Proposed until the owner approves the plan**; DIW-899 is a decision and goes first.

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-892 | Proposed | Export the glow, wallpaper and scrim colour tokens (twenty, with alpha, light and dark) to `packages/tokens` | 899; 779 for the high-contrast values | S |
| DIW-893 | Proposed | `WindowBackdrop` in `packages/ui` and the desktop shell: Glow (default), Waves and Plain, mirrored in Arabic, light and dark, with the contrast check | 892 | M |
| DIW-894 | Proposed | Window chrome on Linux: frameless window, drawn window controls in the sidebar, drag and resize areas, system shortcuts; the same window e2e as macOS | 889, 893, ADR-0020 accepted | M |
| DIW-895 | Proposed | Window chrome on Windows: as DIW-894, plus snap layouts and the system menu | 890, 893, ADR-0020 accepted | M |
| DIW-896 | Proposed | Toolbar labels: the *Icon and text* / *Icon only* preference, and every toolbar control 36 high | 780 for its place in Settings | S |
| DIW-897 | Proposed | Background setting: the backdrop cards, browsing for an image, validation, the local copy and its failure states | 893, 781, 898 (steps 1–3) | M |
| DIW-898 | Proposed (design) | Design follow-ups: picked-image states, a picture icon, a decision on dim and blur, Dark boards for three Foundations pages, primitives for the accessibility-mode colours, overlapping parts, publish the library, align the Flows and Desktop App windows | — | M |
| DIW-899 | Decided by the owner, 16 November 2026 | Names the code uses: **neither name**. Code and configuration use neutral names and the product name lives in one brand configuration ([ADR-0022](adr/0022-product-name-in-one-place.md), proposed for its details). The design system file already uses `--ds-*` code syntax and neutral part names. The work is DIW-918–925 | — | S |

### Shell panels: notifications and the side workspace (16 November 2026)

On 16 November 2026 the owner asked for two toolbar buttons: one opens every notification in a panel on the end side, where an item opens its details and the list can be marked read, archived and cleared; the other opens a side workspace with the built-in browser, the terminal, changes, the other tools and the workspace's own views in tabs, resizable, which can dock at the side or along the bottom, fill the page area or open as its own window. The sidebar's show and hide control becomes the same button. The design is drawn in the design system and unpublished ([design handoff](design/HANDOFF.md#shell-panels-notifications-and-the-side-workspace-2026-11-16)). Requirement FR-110, [specification](platform/shell-panels.md), [ADR-0021](adr/0021-side-workspace-and-built-in-browser.md) (proposed), [plan](superpowers/plans/2026-11-16-shell-panels.md). **Every row is Proposed until the owner approves the plan**; DIW-900 is a decision and goes first.

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-900 | Proposed (decision) | Settle the open decisions: where the terminal lives (S25's bottom dock and the side workspace), which tools ship first, Settings as a tab or the modal, what archive and clear mean, the bottom heights, shortcuts; accept or change ADR-0021 | — | S |
| DIW-901 | Proposed | `ToolbarIconButton` in `packages/ui`: the sidebar toggle, the notifications button with its count and the side workspace button | 900; 896 | S |
| DIW-902 | Proposed | Panel area and resizing in the desktop shell: one panel at a time, at the side or along the bottom, the resize handle by pointer and keyboard, limits, the per-device preference, the icon-only toolbar under 880 | 901 | M |
| DIW-903 | Proposed | Archived and cleared state for notifications: contracts, migration, API operations and events; a waiting approval or question is never archived or cleared, enforced on the server | 900; 301 | S |
| DIW-904 | Proposed | Notifications panel changes to S06: opened by the bell, *All* filter, day headings, an item opens its subject, the ⋯ menu actions with confirmation, the empty state, 400 to 560 | 902, 903; 302 | M |
| DIW-905 | Proposed | Side workspace: the tool registry, tabs, the tab strip, the New tab view, per-project tabs kept on the device, moving between side and bottom | 902 | M |
| DIW-906 | Proposed | Terminal and Changes tabs, mounting the existing components with their own policy checks | 905; 866, 869 | M |
| DIW-907 | Proposed (tracking) | The remaining tools as their features land: the five workspace views, Files, Editor, Database, Review, Runs | 905 and each tool's own task | M |
| DIW-908 | Proposed | Built-in browser: a sandboxed view owned by the main process, its own session per project, navigation and request guards, the address and security state, refusals, clear browsing data, a threat-model row | 905; ADR-0021 accepted; 910 (steps 1–2) | L |
| DIW-909 | Proposed | Full view and the side workspace's own window: the second window, moving tabs, sessions and views, lock, sign-out and close for a set of windows | 905; 908 | M |
| DIW-910 | Proposed (design) | Design follow-ups: the browser's states, the clear-all confirmation, the too-narrow behaviour, control states, the tools drawn as tiles only, the other views docked along the bottom, the Assistant tab resized, S06 and S25 in the Desktop App file, publish | — | M |

### Project navigation (16 November 2026)

On 16 November 2026 the owner noted that opening a project shows no navigation of its own, and asked where DevOps, Security, SEO and later areas belong. The owner approved the recommended direction: they belong to each project, the sidebar becomes the project's navigation when a project is opened, the workspace keeps its five views and gains roll-ups, and there is no *Other* item. This would replace the project tabs decided on 11 November ([10 §2](10-ux-and-information-architecture.md#project-and-agents-tabs)). Drawn in the design system and unpublished ([design handoff](design/HANDOFF.md#project-navigation-2026-11-16)). Requirements FR-111 and FR-112, [specification](platform/project-navigation.md), [plan](superpowers/plans/2026-11-16-project-navigation.md). **Every row is Proposed until the owner approves the plan**; DIW-911 is a decision and goes first.

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-911 | Proposed (decision) | Settle the open decisions: replace the project tabs in 10 §2, the section list, groups and defaults, DevOps and Operations, the Arabic for DevOps, sections from extensions | — | S |
| DIW-912 | Proposed | Project level in the sidebar: routes, back row, project switcher, groups, the collapsed rail, last section per project, accessibility | 911 | M |
| DIW-913 | Proposed | Sections setting per project: contract, server, *Project settings › Sections*; hiding is not access control and stops nothing | 911; 917 (step 1) | S |
| DIW-914 | Proposed (tracking) | Register a section for each screen that exists: Board, Specifications, Runs, Changes, Files, Database, DevOps, Security, Quality | 912, 913 and each screen's own task | M |
| DIW-915 | Proposed | Workspace roll-ups on Home and the workspace overview that open a project's section | 914 | S |
| DIW-916 | Proposed (documents) | Write the SEO specification for FR-112, or record the decision to drop it | 911 | S |
| DIW-917 | Proposed (design) | Design follow-ups: the Sections setting, the project Overview, the switcher menu and flyout, counts, New tab at the project level, the App Shell boards, roll-up cards | — | M |

### Neutral names (16 November 2026)

On 16 November 2026 the owner stated that the product name is not final and must not appear in code or configuration: neutral names everywhere, and the name in one place, so that choosing the final name changes only the brand. This answers DIW-899. Today the name appears about 2,360 times in 374 code and configuration files. [ADR-0022](adr/0022-product-name-in-one-place.md) (proposed), [plan](superpowers/plans/2026-11-16-neutral-names.md). The design system file is done; **every code row is Proposed until the owner approves the plan**.

On 6 December 2026 the owner confirmed **Diwan** (ديوان), the desktop and Windows application ID `com.nasraldin.diwan`, and the neutral naming conventions from PR #135. The shared brand configuration is in [config/brand.json](../config/brand.json).

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-918 | Implemented in [PR #142](https://github.com/nasraldin/diwan/pull/142) for the shared name, app ID, slug, development RP ID, Touch ID suffix and database name. Review the remaining fields against the December decision | `config/brand.json` and its schema. Original scope included display name per language, CLI name, app id, URL scheme, data folder, database and Temporal names, Keychain service, domains | ADR-0022 accepted | S |
| DIW-919 | Proposed | Tokens: `--dw-*` to `--ds-*` (about 2,020 uses), generator and Swift output regenerated | library published | M |
| DIW-920 | Withdrawn | Workspace package scope (`@diwan`) | — | M |
| DIW-921 | Proposed | Environment variables: `DIWAN_*` to `APP_*` (about thirty), including `deploy/`, `infra/` and `.github/`; the server refuses old names | — | M |
| DIW-922 | Proposed. Desktop packaging already reads the name and ID from `@diwan/contracts/brand` | System identifiers (product name, app id, URL scheme, data folder, database, Temporal, Keychain) read from the brand configuration | 918 | M |
| DIW-923 | Proposed | Strings interpolate `{brand}`; feature terms in the glossary lose the name | 918 | M |
| DIW-924 | Proposed | Governance check that fails on the name outside the brand configuration and documents; document file names; the rule in AGENTS.md and 16 §6 | 919–923 | S |
| DIW-925 | Proposed (design); mostly done in Figma on 17 November 2026 ([handoff](design/HANDOFF.md#app-shells-shared-names-and-the-file-conversion-2026-11-17)): the name is one Brand variable, no label or sentence types it in any of the eight files. Left for when the name is chosen: the brand-story prose (20 text blocks), the files' own names, and setting the variable | When the name is chosen: the brand-name variables, the text layers that contain the name in a sentence, the brand pages and the other Figma files | — | S |

### App shells and shared names (17 November 2026)

On 17 November 2026 the owner asked for one design system that every Figma file points to: the desktop shell in the library is the truth for every desktop screen, every shared part is used in every file so a library change reaches all of them, the product name is typed nowhere, and the assistant takes the name of the character the owner picks (default Robot). The design is done and published: three shells (App Shell, Web Shell, Setup Panel), one Brand variable collection, platform logos, and every working screen of the Desktop App, Web and iOS & iPadOS files converted. [Specification](platform/app-shells.md), [plan](superpowers/plans/2026-11-17-app-shells-and-names.md), [design handoff](design/HANDOFF.md#app-shells-shared-names-and-the-file-conversion-2026-11-17). On 18 November 2026 the rest followed: phone and tablet shells, shells for dialogs, sheets and panels, charts that take real data, and every screen of the three product files rebuilt from library parts (DIW-942–947). **Every code row is Proposed; nothing is built.**

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-932 | Proposed (decision) | Settle: each character's name in English and Arabic, whether the owner can type a name, `glossary.assistant` as "Assistant", the Web Shell's toolbar buttons at 768 and 390, where the character art lives | — | S |
| DIW-933 | Proposed | The assistant's name comes from the character: character ids in `packages/contracts`, `character.*.name` and an `{assistant}` placeholder in the catalogs, `glossary.askDiwan` removed | 932; 923 | M |
| DIW-934 | Proposed | `AppShell` owns the window (sidebar expanded, collapsed or none; backdrop; toolbar); every desktop page renders content only | 893, 901, 935 | M |
| DIW-935 | Proposed | `Sidebar` in `packages/ui`: window controls on or off | — | S |
| DIW-936 | Proposed | `SetupPanel` in `packages/ui` for first run and setup: four counted stages, six rows, Language listed and not counted; both layouts use it | 934 | M |
| DIW-937 | Proposed | Logos that read the brand configuration: `Wordmark`, `Lockup`, `PlatformLogo` (desktop, web, iOS, iPadOS, Android; inline, stacked) | 918 | S |
| DIW-938 | Proposed | `WebShell` in the web client: 1440, 1024, 768, 390; no window controls; the assistant panel docked on the trailing edge | 503, 882, 935 | M |
| DIW-939 | Proposed | Small parts that changed in the library: the checklist row's optional third-party mark (off by default), `AssistantAvatar` in place of `DiwanAvatar`, the scan viewfinder on iOS | 112, 204, 303 | S |
| DIW-940 | Proposed (design) | Design follow-ups: the Web file takes the library update, Web Shell buttons at 768 and 390, App Shell boards with the project level, the iOS kit audit, the Desktop Archive, the Arabic read-through | 932 | M |
| DIW-941 | Proposed | A lint or governance check that a page never imports the sidebar, toolbar, backdrop or window controls | 934; 938 | S |
| DIW-942 | Done (decision, 18 November 2026): the owner chose Readex Pro for both languages and IBM Plex Mono for code. Recorded in [docs/12 §3](12-design-system-and-brand.md#3-typography) and `AGENTS.md` §7 | Typography: the published library uses Readex Pro for both languages and IBM Plex Mono for code; the code says Geist and Geist Mono. Decide which is right and record it | — | S |
| DIW-943 | Implemented ([PR #149](https://github.com/nasraldin/diwan/pull/149), `47fb6fa`). Typography checks and DIW-919 remain open | Typography in code follows DIW-942 (Readex Pro, IBM Plex Mono replace Geist, Geist Mono): tokens, font files and their licences, font loading, the Arabic-never-in-mono rule (Arabic running text in the sans face; Latin identifiers and numerals isolated in mono), snapshots | 942, 919 | M |
| DIW-944 | Proposed | Surface shells in `packages/ui`: `ModalShell` (sizes, eyebrow, hugging content, scrim), `SideSheetShell`, `SidePanelShell`, `SettingsModal` with a content slot and Back; every dialog, sheet and panel in the desktop renderer uses them | 934 | M |
| DIW-945 | Proposed | One height per button size in both languages, close as the icon button, a single focus ring that follows its card, scrim and always-dark tokens exported and used; a test that an Arabic label does not change a button's height | 919 | S |
| DIW-946 | Proposed | Charts take real data: points, ticks, labels, bar values, donut segments, up to six series; the card mirrors in Arabic and the time axis does not | 919 | M |
| DIW-947 | Proposed | `IPhoneShell` and `IPadShell` in the iOS app (large, inline or no navigation bar; tab bar, composer or none; sidebar expanded, collapsed or none; SE without the home indicator), with content in the shell's slot | 303 | M |

| DIW-925 | Proposed (design) | When the name is chosen: the brand-name variables, the text layers that contain the name in a sentence, the brand pages and the other Figma files | — | S |

### Headless node, Go core and one API (21 November 2026)

On 20–21 November 2026 the owner decided that the system must run fully without any interface, with every client a way to reach it and the command line able to do whatever the interface can; that the server, runner and command line are rewritten in Go as one program; and that one schema-first API serves every client. Nothing is released, so the rework is done now. [ADR-0023](adr/0023-headless-node.md)–[ADR-0026](adr/0026-replaceable-engines.md) and [ADR-0031](adr/0031-release-1-scope.md) (accepted target, 22 November 2026), [node service](platform/node-service.md), [plan](superpowers/plans/2026-11-21-go-node-migration.md). The plan lists what happens to each built part and which existing tasks continue inside the node. **The records are accepted (DIW-948); each task row below stays Proposed until the owner approves that task.** DIW-975 replaces the desktop's embedded control plane with the node on this Mac. The TypeScript server, runner and Compose deployment stay until their own tasks retire them.

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-948 | Done (decision, 22 November 2026): the owner accepted all ten records as recommended. Each record and the [ADR index](adr/README.md) carry the status and date | The owner accepts or changes ADR-0023 to ADR-0032; statuses, the ADR index, AGENTS.md §7, 03 and 13 follow | — | S |
| DIW-949 | Done (22 November 2026): the kill-during-timer test passes with Temporal inside the node and as a separate program on macOS 26.6, Ubuntu 24.04 and Windows 11 (arm64 VMs); reports in `spikes/node-temporal/results/`, result and recommendation in its [README](../spikes/node-temporal/README.md) | Spike: a Go node with Temporal embedded on a managed PostgreSQL, on macOS, Linux and Windows; sizes, memory and the fallback | 948 | M |
| DIW-950 | Done (22 November 2026): every client (Go, Chrome, Firefox, Safari, a sandboxed Electron page, iOS simulator) receives every event once and in order through reset and stalled connections; `curl` and the breaking-change check pass; logs in `spikes/schema-clients/results/`, result and recommendation in its [README](../spikes/schema-clients/README.md) | Spike: one schema generating Go, TypeScript and Swift clients, with the resumable event stream | 948 | M |
| DIW-951 | Done (22 November 2026): sizes, rebuild, start on demand and the limits measured on a 16 GB Ubuntu VM; the edition change not run by the owner's decision (rebuild time measured instead); terms recorded for P01 with no conclusion; reports in `spikes/graph-footprint/results/`, result in its [README](../spikes/graph-footprint/README.md) | Spike: Neo4j Community on a laptop under a fixed limit; start on demand; edition change; terms recorded for P01 | 948 | M |
| DIW-1010 | Proposed | The three spikes on x64 (the owner's Proxmox machines): DIW-949 on macOS, Linux and Windows x64; DIW-950 with Firefox and Safari over HTTPS against a test certificate authority trusted inside a VM; DIW-951 on an x64 laptop-sized machine | 949, 950, 951 | S |
| DIW-1011 | Proposed | Tests that fail under host load, found during the Go node migration (22 November 2026): `@diwan/policy` "loads its entry module" (5 s timeout), `@diwan/desktop` control-plane "removes a postmaster.pid…" and vendor "downloads, verifies, extracts…" (connect timeout), `@diwan/desktop` control-plane "leaves no process behind when the app itself is killed with SIGKILL" (120 s), the desktop e2e (linux) "Sign in: Touch ID, waiting, password, wrong password, recovery code, locked" (`setLanguage`'s `expect.poll` on the page direction, default timeout; PR #94's run, while VMs ran beside it), and two Go test-database connections reset after about 120 s (`node/internal/store`, `node/internal/auth`). Each passed alone. Fixed so far: `@diwan/i18n` catalog/fixture/validate tests and `@diwan/policy` smoke import use a 30s Vitest budget (Vitest default 5s timed out under CI load on PRs #107/#108; PR #112); the first-run owner step's Continue (US-14 and the B1 steps), which reads "Starting…" until the local control plane has started, now waits for it with the startup's 150 s budget (`continueOwner`). Fix each at its root (a real budget, or the race it hides); keep the test PostgreSQL log and print its end when a test fails, so a reset names its cause | — | S |
| DIW-1012 | Implemented ([PR #160](https://github.com/nasraldin/diwan/pull/160), `695a14a`, watchdog and recovery scripts). Confirm live recovery and VPN routing | Self-hosted CI runners stall without recovering (found 22 November 2026): a runner VM that loses its connection keeps "Retrying until reconnected" for hours while GitHub shows it offline and jobs stay queued; and Tart VMs on Softnet get no route out while the host's default route is a VPN tunnel (QEMU guests do). The launchers (`local.ci-runner.macos`, `local.ci-runner.qemu.*`) should replace a runner that has been offline for a set time, and the macOS runner setup should document or handle a VPN default route | — | S |
| DIW-1013 | Done (22 November 2026): `scripts/go/check.mjs` builds main packages with `-o` into a temp folder; `scripts/go/check.test.mjs` "does not leave a binary in a single-main module after the build step (DIW-1013)" copies the lint-error fixture, runs the check, and asserts the file tree is unchanged | `scripts/go/check.mjs`'s build step (`go build ./...`) writes a binary into the module folder when the module has a single main package, as the fixtures under `scripts/go/fixtures/` do, so `pnpm test:tools` leaves an untracked `fixture` executable in the working tree (found 22 November 2026). Build without writing into the source tree, and test that the tree is unchanged afterwards | — | XS |
| DIW-1014 | Proposed | The desktop's embedded control plane sometimes does not start after a relaunch (found 22 November 2026; the first-run e2e "resumes after a restart: B1 before the owner exists…" failed on PRs #97 and #104, waiting 120 s for B1). The test answers A2 "On this Mac", quits about 3 s later and launches again; in the failing run's `control-plane.log` neither launch logs "control plane phase: starting" (a passing run logs it about 2 s after "app ready"), and the second launch sits for 273 s with nothing logged. Find whether A2's choice is lost, or `running.start()` waits on something the first launch left (its data folder's lock or a half-started PostgreSQL), fix it at the root, and keep the test as the regression case | — | S |
| DIW-952 | Done (PR #92, 22 November 2026): CI verify runs `pnpm check:go` on Go 1.27.4 (build, six cross-builds, golangci-lint, race tests, govulncheck); `scripts/go/check.test.mjs` proves a wrong Go, a lint error, a failing test and a vulnerable dependency each fail it | Go toolchain, repository layout, lint, tests, vulnerability check and Sonar in `pnpm verify` and CI | 948 | M |
| DIW-953 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): `pnpm check:proto` (lint, breaking against main, generated Go, TypeScript, Swift and OpenAPI current) in verify and CI; `scripts/proto/check.test.mjs` (stale files found; a removed field and a renumbered tag refused); `node/internal/api` tests (a string field with no rule fails; the schema's rules refuse a request before the handler runs); `@diwan/api-client` and `NodeAPITests` round-trip the health message | `proto/` as the one contract: lint, breaking-change check, generated Go, TypeScript and Swift, OpenAPI as an output | 950, 952 | M |
| DIW-954 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): `node/internal/schema` `TestTheSchemaCoversEveryEntityEventAndKey`, `TestEverySampleRoundTripsToTheSameJSON` (69 round-trips of the samples in `packages/api-client/testdata/proto-parity.json`, each also valid by the schema's rules), `TestNullsAndOmissionsBothWays`; `@diwan/api-client` `contracts-parity.test.ts` (lists checked against `@diwan/contracts`, the same round-trips); `@diwan/contracts` `proto-parity.test.ts` keeps the fixture current | Entities, events and validation keys in the schema, with parity tests against `packages/contracts`; users, memberships and roles | 953 | M |
| DIW-955 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): `node/internal/store` tests against a real PostgreSQL 18 — `TestTheSchemaIsTheTypeScriptServers` (0000–0006 give the catalog the TypeScript migrations give), `TestMigratesFromEveryEarlierVersion`, `TestASecondNodeIsRefusedWhileOneMigrates`, `TestAFailedMigrationLeavesThePreviousVersion`, `TestTheNodeRefusesToStartWhenTheDatabaseCannotBeMigrated`, `TestEventsAreAppendOnly`, `TestAnInstallationKeepsAnOwner`, `TestTwoConcurrentChangesCannotLeaveNoOwner` (READ COMMITTED, REPEATABLE READ, SERIALIZABLE), `TestConcurrentFirstAccounts`, `TestAMembershipHasExactlyOneScopeAndOneInForce`; the governance check covers the Go migrations in docs/architecture/data.md | Database layer and migrations in Go: tables of `0000`–`0006` plus users and memberships; forward-only, locked | 952, 954 | M |
| DIW-956 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): `node/internal/auth` tests against PostgreSQL 18 carry the cases of `apps/server/src/auth` by name (the table is in the plan's outcome), plus `TestPeople` (invite, role, removal ends sessions, last Owner kept), `TestATokenFromOneDeviceIsRefusedOnAnother`, and the security review's refusal tests `TestARemovedPersonCannotSignIn`, `TestSignInAndRemovalAtTheSameTime`, `TestDeviceAuthorisation`, `TestInvitationAuthorityIsCurrent`, `TestAPreMigrationDeviceGoesWithTheFirstAccount`, `TestMigration0008RefusesDevicesWithoutAnOwner`, `TestAnotherPersonCannotUseTheFirstAccountsDevice`, `TestEverySignInVerifiesOnePassword`, `TestUnknownAndKnownAddressesLockAlike` and `TestForgottenAddressesArePruned`; migration `0008` | Identity, sessions and devices; invitations and roles | 955 | M |
| DIW-957 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): `node/internal/auth` tests against PostgreSQL 18 carry the WebAuthn, TOTP and recovery-code cases of `apps/server/src/auth` and its route tests by name (the table is in the plan's outcome): `TestTOTP`, `TestRecoveryCodes`, `TestSecretStore`, `TestPasskeys`, `TestTwoStepSignIn`, `TestRecoveryCodeSignIn`, `TestAnonymousPasskeyChallengeBudget`, `TestRevokingADeviceDeletesEverySingleDevicePasskeyBoundToItNotSyncedOnes`, plus `TestSecondFactorsArePerPerson`; migration `0010` | Passkeys, two-step codes and recovery codes | 956 | M |
| DIW-958 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): `node/internal/api` tests against PostgreSQL 18 — every schema method declares an access rule and every non-public one refuses an unauthenticated call (`TestEveryMethodDeclaresAnAccessRule`, `TestAnUnauthenticatedCallToAnyMethodButThePublicOnesIsRefused`); origin.test.ts carried by name; HTTP-level first-run, sign-in, lock, refresh, devices and people cases; DIW-957's passkeys, unlock, two-step codes, recovery codes and the anonymous challenge budget (`TestPasskeysOverTheAPI`, `TestUnlockOverTheAPI`, `TestTwoStepOverTheAPI`, `TestRecoveryCodesOverTheAPI`, `TestAnonymousPasskeyChallengeBudgetOverTheAPI`, `TestTheStepUpMethodsAreTodays`); problem errors with stable keys and validation issues; per-address limits; `GET /v1/health` as today | API core: Connect handlers, stable errors, rate limits, host and origin checks; every method has an authorisation rule | 954, 956 | M |
| DIW-959 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): `node/internal/events` (log, listener, stream) and `app.events.v1.EventService` (`ListEvents`, `StreamEvents` with `caught_up` and heartbeats); `log.test.ts` and `routes/events.test.ts` carried by name (`TestAppend`, `TestList`, `TestTheEventStream`, `TestACursorPastTheEndOfTheLog`, `TestLiveDeliveryWhenTheListenerConnectionDrops`, `TestListEvents`, `TestSessionChecksOnAnOpenStream`) and two copies on one database (`TestSeveralCopiesOfTheNode`: a stream on one copy sees what the other appends, in order, under concurrent appends), plus `TestAuthEventsArePublishedAsTheContractSays` and `TestAuthEventsAcceptANotificationFromNotify`, under the race detector; DIW-975 starts the notifier and EventService from `serve` | Event log and stream: append, replay, resume, across several API copies | 955, 958 | M |
| DIW-960 | Done (22 November 2026): `node/internal/runner/channel` store+hub and API enrollment/connect/revoke (`#115`); channel and API tests against PostgreSQL; multi-copy hub forwarding covered in hub tests | Runner channel and hub, safe for several API copies: connection registry and forwarding | 959 | M |
| DIW-961 | Verified ([acceptance evidence](superpowers/plans/2026-11-21-go-node-migration.md#diw-965-runs), [PR #165](https://github.com/nasraldin/diwan/pull/165)). Implemented ([PR #124](https://github.com/nasraldin/diwan/pull/124), `38681cf`, 23 November 2026): `node/internal/runner` carries the cases of `apps/runner` for identity, keystore, outbox and transport by name, with the reconnect end-to-end tests against a real node process and PostgreSQL 18 (`TestSurvivesTheServerBeingKilledMidRunEveryEventStoredOnceInOrder`, `TestSurvivesTheRunnerRestartingWhileTheServerIsDownEventsReplayFromDisk`, `TestReplaysALargeBacklogAfterAnOutageBatchesStayWithinAFrame`); the outbox survives a kill at any byte of a write (`TestAnOutboxSurvivesBeingKilledDuringAWrite`, `TestAKillAtAnyByteOfTheLastWriteLeavesALoadableOutbox`); enrolment from the command line (`TestEnrolmentWorksFromTheCommandLineAndTheMachineThenConnects`, `TestAnInsecureServerIsRefusedFromTheCommandLineBeforeAnythingIsCreated`), under the race detector. Record platform coverage for protected storage and reconnect. DIW-975 wires the desktop runner watcher and DIW-965 enforces event and log caps | Runner role: identity, keystore, outbox, reconnect, enrolment | 960 | M |
| DIW-962 | Verified ([acceptance evidence](superpowers/plans/2026-11-21-go-node-migration.md#diw-965-runs), [PR #165](https://github.com/nasraldin/diwan/pull/165)). Implemented ([PR #125](https://github.com/nasraldin/diwan/pull/125), `b9b2fb9`, 23 November 2026): `node/internal/runner/git` is the only package that starts `git` (`HardenedGit`: names the repository from the main clone's records, checks the sandbox link before and after each call, fixed environment, locked settings, every filter, diff and merge driver turned off, `SettingsChangedError` when settings or attributes change during a call, Git older than 2.41 refused); `home.PrepareWorktree` creates a sandbox per task without running a driver; `scan` reports twelve tools and `appnode runner start` passes it as the daemon's `Scan`; `redact` has the `Redactor` and the `SecretRegistry`. Cases carried by name from `git.test.ts`, `scan.test.ts`, `home.test.ts` and `redact.test.ts` (`TestRefusesAGitFileThatPointsAnywhereElse`, `TestTurnsOffEveryFilterDriverTheRepositoryDefinesByAnyName`, `TestFailsWhenAPathAppearsDuringTheCall`, `TestNeverRunsAFilterDriverIncludedOnlyForTheSandboxsBranch`, `TestReportsGitAtTheCheckoutAttributeSourceBoundary`, `TestDoesNotWaitForAProbeThatIgnoresSIGTERM`, `TestRedactor`), under the race detector; the Go Semgrep rules `diwan.node-runner-no-raw-git` and `diwan.node-no-log-secret-field` fire on a throwaway file and find nothing in `node/`. Record Windows coverage for the shell-based cases. DIW-965 added checkpoint commits | Runner: worktrees, hardened Git, scan and redaction, with Go Semgrep rules | 961 | M |
| DIW-963 | Verified ([acceptance evidence](superpowers/plans/2026-11-21-go-node-migration.md#diw-965-runs), [PR #165](https://github.com/nasraldin/diwan/pull/165)). Implemented ([PR #126](https://github.com/nasraldin/diwan/pull/126), `765fe37`, 23 November 2026): `node/internal/adapters` has the `Adapter` interface with its normalised events (each checked against the schema's `RunEvent` through `outbox.Encode`), `process` (a process group per agent, lines capped at 1 MiB with the output paused past 1 MiB held, a stop that ends everything the agent started and fails closed when a group member cannot be signalled), `contract` (the shared suite, 21 scenarios, and the scripted fake program that replays transcripts in the TypeScript suite's own script format) and `claudecode` (`claude -p` with stream-json both ways, pinned to 2.1.319 up to but not including 2.2.0, settings and project instructions from a private folder outside the worktree, questions and permission requests through the stdio permission host, pause, stop and rate limits). `claudecode/fixtures/2.1.319` is copied unchanged and the whole contract suite passes against it (`TestContract`, `TestPlaysOnlyTranscriptsThatExist`), under the race detector. Cases carried by name from `adapter.test.ts`, `translate.test.ts`, `session.test.ts`, `lines.test.ts` and `process.test.ts` (`TestRunsClaudeWithStreamJSONBothWaysTheStdioPermissionHostAndTheRunIDAsSession`, `TestDeniesAPermissionPromptWithTheReasonAndTheCommandNeverCountsAsRun`, `TestStopTerminatesACLIThatIgnoresTheInterruptAfterTheGrace`, `TestASecretAcrossTheLineLimitIsRedactedInTheRunLog`, `TestTheStderrExcerptInACrashErrorIsCutOnlyAfterRedaction`, `TestOnlyThePinnedRangeIsSupported`, `TestProjectInstructionsNeverReadsAFileOutsideTheWorktreeThroughALinkOrAnImport`, `TestAnAskUserQuestionRequestIsAQuestionWithAFreshIDOtherRequestsAreDenied`). Two live Claude Code tests and Windows coverage remain open | Adapter contract with its harness, and the Claude Code adapter | 962 | M |
| DIW-964 | Done (17 December 2026, [acceptance evidence](superpowers/plans/2026-11-21-go-node-migration.md#diw-964-codex-adapter), [PR #165](https://github.com/nasraldin/diwan/pull/165)). Implemented ([PR #127](https://github.com/nasraldin/diwan/pull/127), `937419b`, 23 November 2026): `node/internal/adapters/codex` is the Codex adapter on the contract of DIW-963 (`codex exec --json`, one process per turn, the prompt on standard input and the final message's schema in a private file outside the worktree; an answer or a message resumes the same thread with `resume <thread> -`; pause and a message interrupt the turn with SIGINT, then terminate it after a grace; usage is each turn's share of the thread's running total; pinned to Codex CLI 0.167.0 exactly). `limits.go` classifies a failed turn as a limit (with its reset time read in local time, and no time guessed when none is printed) or a sign-in problem. `codex/fixtures/0.167.0` is copied unchanged and the shared `contract.Suite` passes against it (`TestContract`, 21 scenarios, under the race detector). Cases carried by name from `adapter.test.ts` (16 of 16: not the four live ones), `events.test.ts` (10 of 10), `limits.test.ts` (6 of 6), `lines.test.ts` (5 of 5), `version.test.ts` (2 of 2) and `contract.test.ts` (1 of 1), among them `TestRateLimitedTheRealUsageLimitTranscriptEndsTheStreamWithoutFinished`, `TestSignedOutANonRetryableErrorThatSaysToRunCodexLoginThenFailed`, `TestClassifyFailureReadsTheRealUsageLimitMessageWithItsResetTimeToday`, `TestQuestionAsksWaitsForSendResumesTheSameThreadWithTheAnswerThenFinishes`, `TestRedactionBeforeShorteningNeverLeavesAFragmentOfASecretWhereASummaryIsCut`. All four live Codex cases passed in both implementations on macOS. Native Windows evidence remains open for DIW-977 | Codex adapter | 963 | S |
| DIW-965 | Verified (17 December 2026, `ccabe7f`). Implemented ([PR #128](https://github.com/nasraldin/diwan/pull/128), `698868c`, 23 November 2026): `node/internal/runs` (projection, store, reconcile, the start/pause/stop/resume state machine, hub `Wire` and `OnRevoked`) and `node/internal/runner/runmgr` (`runner.Runs`, wired from `appnode runner start` with the Claude Code and Codex adapters). Cases carried by name from `projection.test.ts` and the route machine, and from `apps/runner/src/runs.test.ts` (`TestRunsAnAgentInItsSandboxStampsSeqCheckpointsAndFinishes`, `TestPauseStopsAtASafePointCheckpointThenPausedRequestedAndNoFinished`, `TestR1ShutdownPausesARunningRunAndSaysSoWithPausedRunnerStopping`, `TestR8ARunWhoseEventsPileUpUnackedIsPausedWithAReasonWithinTheCap`, `TestR20APausedRunWithoutItsHandoffStaysPaused`, and the others named in the migration plan), under the race detector against PostgreSQL 18 for the store. [PR #165](https://github.com/nasraldin/diwan/pull/165) adds Go lifecycle and resource tests. DIW-975 added HTTP run routes. DIW-976 adds the generated run RPCs and checks revocation across both transports. Desktop validation, safe refusals, retries, stop recovery and the packaged Go process passed the [acceptance checks](superpowers/plans/2026-11-21-go-node-migration.md#diw-965-runs) | Runs: store, projection, reconcile, pause and resume | 960, 963 | M |
| DIW-966 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): `node/internal/api` and `node/internal/usage` tests against PostgreSQL 18 — `workspaces.test.ts` (updateOwner, workspaces), `period.test.ts`, `summary.test.ts` and `routes/usage.test.ts` carried by name (`TestUpdateOwnerFirstRunB2`, `TestWorkspacesFirstRunB3`, `TestDayBoundsTheOwnersCalendarDay`, `TestUsageSums`, `TestSafeSums`, `TestBillingOf`, `TestRemainingOfASubscriptionsRemainingIsAnEstimate`, `TestUsageCaptureAndTheUsageView`); ADR-0032 in `TestWhoMayUseWorkspacesTheOwnerProfileAndUsage`; usage capture from run events is DIW-965's | Workspaces, the owner profile and usage on the Go node: `WorkspaceService`, `OwnerService`, `UsageService`, each method's access rule in the schema and its role checked under ADR-0032 | 958 | S |
| DIW-967 | Done (22 November 2026): `node/internal/policy` ports `decide()` with the catalog, conditions and fail-closed refusals of `packages/policy` (`TestCatalogDefaultModeAndLock`, `TestConditions`, `TestTimeWindows`, `TestUnknownActionFailsClosed`, `TestUndecidable`, … under `-race`); P03 `Authorise` / `ValidateGrant` (`TestP03_LockedParentDeniesAutoChild`, `TestP03_MandatoryConstraintDeniesScopeOverride`, `TestP03_ExpiredOrWrongRevisionGrantDenied`, `TestP03_UnknownCatalogActionFailsClosed`); `node/internal/api` `SetGatedProcedure` / `RecordAuthorisation` / `policyInterceptor` (`TestAGatedMethodCalledWithoutADecisionFailsClosed`, `TestAGatedMethodWithAnAllowedDecisionSucceeds`). No product action route is gated yet (runs are DIW-965) | Policy engine ported with its vectors and called on every gated method (carries P03) | 958 | M |
| DIW-968 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): `node/internal/flows/temporal` `TestConformance` passes the suite of `node/internal/flows/flowstest` against Temporal 1.32.2 in the node's process (restart in the middle, timer after a restart, late approval, cancellation, at-least-once steps with stable idempotency keys, and the state of record with the engine's history deleted); `TestOnlyTheTemporalPackageImportsTemporal`; every Temporal port requires mutual TLS (`TestOnlyTheEnginesCertificateReachesIt`, `TestEveryPortRequiresTheEnginesCertificate`, `TestNoServiceServesHTTP`); migration `0009_step_results` | Workflow interface, Temporal implementation and the conformance suite | 949, 955 | M |
| DIW-969 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): `node/internal/supervisor` — the control plane's supervisor, process, record, lock, state, status and log cases carried by name (`supervisor_test.go`, `processes_test.go`, `small_test.go`, `postgres_test.go`), passing on macOS 27.2.1, Ubuntu 24.04.5 and Windows 11 (e2e VMs); `TestKillingTheNodeLeavesPostgresRunningAndTheRestartedNodeAdoptsIt`, `TestAdoptTakesOverTheRunningExactMatchAndStopsADuplicate`, `TestRefusesALivePidWhoseStartTimeDiffersAReusedPidStopsTheRealOne`; record format in [system processes](platform/system-processes.md#process-records) | Supervisor: managed services, records, locks and logs, with services outliving every client | 949, 955 | M |
| DIW-970 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): in fresh VMs of macOS 26.6.2, Ubuntu 24.04.5 and Windows 11 Pro (arm64), `node/internal/supervisor/service/e2e/vm.mjs` passes install, answering after a power cycle with no client, upgrade keeping the data, return to the previous build when the new one does not start, removal keeping the data, and purge stopping the PostgreSQL a killed node left (`e2e/results/`); unit tests in `node/internal/supervisor/service`; `build-node` in the release workflow | Service installation, start at login, upgrade with rollback and removal on macOS, Linux and Windows | 969 | M |
| DIW-971 | Done (22 November 2026): `node/internal/cli` registers one command per schema method (`system.get-health`, `auth.sign-in-with-recovery-code`, …); `TestEveryMethodHasACommandAndEveryCommandHasAMethod`, `TestParityFailsWhenAMethodHasNoCommand`, `TestParityFailsWhenACommandHasNoMethod`; `--json` output validates (`TestJSONOutputValidatesAgainstTheSchema`, `TestMethodCommandJSONRoundTrip`); offline `status`/`start`/`stop`/`logs`/`doctor` (`TestLogsAndDoctorWorkWithTheNodeStopped`); sign-in without a browser via recovery code (`TestSignInWithRecoveryCodeWorksWithoutABrowser`). Widens DIW-856 | Command line generated from the schema, the parity check, offline commands (widens DIW-856) | 958 | M |
| DIW-972 | Done (PR #129, 23 November 2026): `node/internal/mcp` builds one tool per unary schema method from the same descriptors as the command line (`TestEachExposedToolMapsToOneMethod`); a call is the API call, so a gated method fails closed without an authorisation and succeeds with one (`TestAToolPassesPolicyAsItsMethodDoes`); listing uses `auth.Decide` on the method's access rule, and a method the caller may not use is absent (`TestAToolForAMethodTheCallerMayNotUseIsNotListed`). ADR-0019's browser, office and connector capabilities are reserved command names (`TestTheAutomationToolsOfADR0019ArePresent`) and become tools when the schema has a method for each. The schema does not define them yet, so they are not listed and nothing is offered in their place. `appnode mcp` speaks MCP on standard input and output. Not yet: those methods in the schema (Playwright, ego-lite, LibreOffice, the five connector modes); today's `serve` role registers only the public system service, so a live token is classified only when the devices and auth services are registered | MCP server generated from the schema | 971 | M |
| DIW-973 | Done (22 November 2026; approved by the owner's hand-off of the migration plan that day): `node/internal/local` — Unix socket / Windows named pipe with owner-only permissions; `serve` and `status` use it by default (`TestAnotherUserOnTheMachineCannotConnect`, `TestABrowserPageCannotReachTheNode`, `TestTheAPIAnswersOverTheLocalEndpoint`, `TestStatusUsesTheLocalSocketByDefault`); desktop wiring is DIW-975 | Local socket and named pipe for clients on the same machine | 969 | S |
| DIW-974 | Done (PR #130, 23 November 2026): `deploy/server/Dockerfile` builds `diwan-server` from `node/cmd/appnode` (Go 1.27.4, uid 10001) and Compose runs that image with the same publish line, backups and restore. `compose.static.test.ts` (13) and, with `APP_COMPOSE_TEST=1`, `compose.integration.test.ts` (12) passed. Go under the race detector: `TestContractRoutesMatchTheDesktopClient`, `TestExternalServe*`, `TestHealthcheck*`. Temporal stays beside the node until a later task | Compose deployment, backup and restore on the Go image | 970 | M |
| DIW-975 | Verified ([17 December 2026 acceptance](superpowers/plans/2026-11-21-go-node-migration.md#diw-975-the-desktop-app-uses-the-node-on-its-own-machine)). Implemented ([PR #131](https://github.com/nasraldin/diwan/pull/131), `2030bfa`): a disposable macOS guest adopted a socket-only install, returned authenticated passkey options and ran a Git worktree with the enrolled Go runner after the desktop client disconnected. The desktop installs or finds `appnode`, talks to it over the local socket (`src/node/local-node.ts`, `socket.ts`) and does not stop it on quit. The embedded control plane is removed. `serve` mounts the HTTP routes the desktop already calls, including the event stream. This machine creates the owner with no setup code (`TestCreateOwnerOverHTTPNeedsNoSetupCode`, `TestLocalSocketPeerNeedsNoSetupCode`, `TestCodeNeededWithoutAPeerStillAsks`). Desktop unit and guest-recipe tests listed in the PR. The macOS arm64 package passed inspection of its loose files and app.asar for embedded runtimes and passed deep signature verification. CI now inspects each package before signing. On `4561f34`, all 32 desktop E2E tests passed on [macOS](https://github.com/nasraldin/diwan/actions/runs/47435486653/job/145399645962), [Linux](https://github.com/nasraldin/diwan/actions/runs/47435486653/job/145399645982), [Windows x64](https://github.com/nasraldin/diwan/actions/runs/47435486653/job/145399645981) and [Windows ARM64](https://github.com/nasraldin/diwan/actions/runs/47435486653/job/145399645955), including first-run installation or discovery and controlling the same run after Electron quits. A standard Windows user completed the installer and service-helper credential prompts in a fresh guest and confirmed the service stayed healthy after Electron exited ([packaged test](https://github.com/nasraldin/diwan/pull/131#issuecomment-7425611067)). | The desktop app uses the node on its own machine; the embedded control plane is removed | 957, 965, 970, 973 | M |
| DIW-976 | Done ([PR #172](https://github.com/nasraldin/diwan/pull/172), `be5cbdc`, 17 December 2026). Implemented in `75dee05` and `eaa82a8` following [PR #166](https://github.com/nasraldin/diwan/pull/166). [Generated route, session, runner and stream acceptance checks](superpowers/plans/2026-11-21-go-node-migration.md#diw-976-the-desktop-main-process-uses-the-generated-client) | The desktop uses the generated client for sessions, refresh and event replay | 975 | M |
| DIW-977 | In progress (owner approved incremental retirement on 17 December 2026, branch `codex/diw-977-retirement`, [test inventory](engineering/diw-977-parity.md)) | Retire the TypeScript server, runner, contracts, policy and adapters; documents and diagrams describe what exists | 964, 966, 967, 974, 976 | S |
| DIW-978 | Proposed | Kubernetes installation with several API copies | 960, 974 | M |

### Modules and the System area (21 November 2026)

The owner asked for a platform that others can extend without rebuilding it, and for full control of everything it runs: a process manager, sizes the user can change, and a licence manager for any licensed component. One manifest describes every managed component and all four read it. [ADR-0027](adr/0027-modules-and-component-manifest.md), [ADR-0028](adr/0028-system-tools.md) (accepted target, 22 November 2026), [modules](platform/modules.md), [Processes](platform/system-processes.md), [Resources](platform/system-resources.md), [Licences](platform/system-licences.md), [plan](superpowers/plans/2026-11-21-modules-and-system-tools.md). Every row is Proposed and waits for the Go node.

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-979 | Proposed | Component manifest and registry | 969 | M |
| DIW-980 | Proposed | Module host: stage, review, pin, run as a separate program with a scoped token | 979 | M |
| DIW-981 | Proposed | Module permissions in the policy catalogue; `module.install`; Lockdown | 967, 980 | S |
| DIW-982 | Proposed | Module views in isolated frames, on desktop and web | 981 | M |
| DIW-983 | Proposed | Module commands, API namespace and tools for agents | 981 | M |
| DIW-984 | Proposed | Extension points the project tools will need: project section, findings to work items, graph links, schedules, per-project switch | 983 | M |
| DIW-985 | Proposed | Managed services as components: PostgreSQL, the workflow engine, Neo4j, the artifact store; terms shown, checksums, offline bundle | 979 | M |
| DIW-986 | Proposed | Processes: registry, measurements, actions, offline command line, leftover clean-up | 979 | M |
| DIW-987 | Proposed | Processes views | 982, 986, 995 | S |
| DIW-988 | Proposed | [Resources](diwan/resources.md) · six profiles, Adaptive default, hardware validation, fair admission and enforcement per system | 985 | M |
| DIW-989 | Proposed | Resources views | 982, 988, 995 | S |
| DIW-990 | Proposed | Licences: slots, sealed store, apply, expiry; Neo4j edition change; the platform's own slot | 985 | M |
| DIW-991 | Proposed | Licences views | 982, 990, 995 | S |
| DIW-992 | Proposed | [Graph contract](diwan/graph.md) with primary Neo4j, lightweight relational support and verified replay for P28–P30 | 951, 985 | M |
| DIW-993 | Proposed | Module SDKs for Go and TypeScript, a template and a guide | 983 | M |
| DIW-994 | Proposed | Modules view with the review step | 982, 995 | S |

### Desktop shell, the Notch and the web client (21 November 2026)

Electron stays, as a thin shell held to written rules and measured budgets; the Notch becomes its own process with one interface on every desktop system; the web client is in release 1 and the iOS app follows it. [ADR-0029](adr/0029-thin-desktop-shell.md), [ADR-0030](adr/0030-standalone-notch-process.md), [ADR-0031](adr/0031-release-1-scope.md) (accepted target, 22 November 2026), [desktop shell](platform/desktop-shell.md), [plan](superpowers/plans/2026-11-21-desktop-shell-notch-and-web.md). DIW-995 is design work and can start at once.

| Key | Status | Task | Depends on | Size |
|---|---|---|---|---|
| DIW-995 | Proposed (design) | Designs for release 1: the System area, module review, node status, several users, the window-closed state, first run with the service; desktop and web, both languages, both modes | — | M |
| DIW-996 | Proposed | Shell boundary: allowed imports of the main process; the page is destroyed when the window closes | 976 | S |
| DIW-997 | Proposed | Start-up: one-file main bundle, screens and heavy tools on demand | 996 | M |
| DIW-998 | Proposed | Page performance: virtualised lists, bounded events, one update per frame, workers, the blur rule | 996 | M |
| DIW-999 | Proposed | Long sessions: memory reload, crash recovery, suspended browser tabs | 996 | S |
| DIW-1000 | Proposed | Security additions: navigation and new windows blocked, update verification, supported Electron versions, refusal tests on three systems | 976 | M |
| DIW-1001 | Proposed | Budgets measured and enforced in CI; first values written into the specification | 997, 998, 999 | M |
| DIW-1002 | Proposed | The Notch as its own process, started by the node (macOS) | 976 | M |
| DIW-1003 | Proposed | The Notch on Windows | 1002 | M |
| DIW-1004 | Proposed | The Notch on Linux | 1002 | M |
| DIW-1005 | Proposed | The Notch gate: idle and memory on three systems | 1003, 1004 | S |
| DIW-1006 | Proposed | Web client for release 1, served by the node (delivers DIW-503, settles DIW-882) | 958, 995 | M |
| DIW-1007 | Proposed | Node status, start and stop in the tray and Settings | 975, 995 | S |
| DIW-1008 | Proposed | First run with the node as a service | 970, 995 | M |
| DIW-1009 | Proposed (design) | The Settings page in the Web file: every section of [S09](screens/S09-settings.md) at 1440, 1024, 768 and 390, at workspace scope and at Global scope for the app level ([S28](screens/S28-app-level.md)); *System* is already drawn | 995 | M |

### Release 1 and what waits (21 November 2026)

[ADR-0031](adr/0031-release-1-scope.md) (accepted target, 22 November 2026) sets release 1 as the core: the node, the API and its clients, users and policy, workspaces to approvals, workflows and the knowledge graph, modules and the System area, the desktop shell, the Notch and the web client. The iOS app follows release 1. Database, Design, DevOps, Security and SEO become first-party tool modules after it, and their specifications are revisited then; the implementation tasks of their existing specifications (Database Studio, project security DIW-817–820, operations DIW-832–836, design handoff DIW-848–850, the SEO specification DIW-916 and the delivery tasks of the platform plan) wait for release 1; design tasks already in progress (DIW-816, DIW-831) are unaffected. No task status is changed by this section.

DIW-948 is accepted, and [What to build next](#what-to-build-next) is revised with it: work that changes the server, the runner or the contract continues in the Go node after its port, and interface-only work continues as it is.

### Open and deferred items from the 21 November direction

An index, so none is forgotten. Each item's home is the linked page; this table restates nothing.

| Item | Settled by | Home |
|---|---|---|
| Temporal inside the node on one machine, or a separate program | DIW-949: inside (22 November 2026) | [ADR-0026](adr/0026-replaceable-engines.md) |
| The event stream on the schema's streaming method, or on WebSocket | DIW-950: the streaming method (22 November 2026) | [ADR-0025](adr/0025-schema-first-api.md) |
| Neo4j default size, start on demand, and reading a store after a licence ends | DIW-951: measured (22 November 2026); the store-after-licence case not run, rebuild from the log instead | [ADR-0026](adr/0026-replaceable-engines.md) |
| Licence review of how Neo4j is distributed | P01 | [ADR-0026](adr/0026-replaceable-engines.md) |
| The embeddings store | Already open | [target architecture](architecture/target-architecture.md) |
| The service's default scope on Windows and Linux | DIW-970 | [node service](platform/node-service.md#open-decisions) |
| The permission vocabulary for modules; whether views may load remote content | DIW-981 | [modules](platform/modules.md#open-decisions) |
| A registry of modules hosted by the project | Later, optional | [modules](platform/modules.md#open-decisions) |
| How much history a process row keeps; stopping a process on another machine | DIW-986 | [Processes](platform/system-processes.md#open-decisions) |
| Calibrate component ceilings and fair project weights per device class | DIW-988 | [Resources](platform/system-resources.md#open-decisions) |
| Several licences for one component; central distribution in Enterprise | DIW-990 | [Licences](platform/system-licences.md#open-decisions) |
| The budget values; the cap on live browser tabs | DIW-1001 | [desktop shell](platform/desktop-shell.md#open-decisions) |
| The Notch gate on each system | DIW-1005 | [ADR-0030](adr/0030-standalone-notch-process.md) |
| Where System sits in the navigation | Decided 21 November 2026: the app level | [S28](screens/S28-app-level.md) |
| The specification of each project tool; Design scope; the SEO specification; the order the tools are built in | After release 1 | [project tools](platform/project-tools.md#decided-to-revisit-after-release-1) |
| The iOS app | After release 1 | [ADR-0031](adr/0031-release-1-scope.md) |
| Android | On hold | [ADR-0010](adr/0010-ipad-and-android.md) |
| A lighter desktop shell | When one offers per-view sessions and reliable transparency and blur on Linux | [ADR-0029](adr/0029-thin-desktop-shell.md#when-to-look-again) |

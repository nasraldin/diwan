# 15 · Roadmap & tasks

Each phase ends with something usable daily. Task IDs (`DIW-###`) become the first items on Diwan's own board once Phase 2 ships (P10 — build it with itself).

Legend: **S** ≤ ½ day · **M** ≤ 2 days · **L** must be split before work starts. FR/US references point to [02](02-product-requirements.md).

## Current implementation snapshot

Source inspection on 2026-11-10, based on `aceb2d0`. The Community/Enterprise vision adopted in ADR-0016 does not change this source baseline; its expanded capabilities remain planned. **Implemented** below means code is present, not that all task acceptance criteria, local checks or CI have been verified in this documentation pass. The phase tables remain the delivery plan; their task rows are not completion checkboxes.

| Area / task | Source state | Evidence and limits |
|---|---|---|
| Foundation, contracts, tokens and i18n (DIW-101–104) | Implemented | Workspace manifests; `packages/contracts/src/api`, generated OpenAPI/Swift client; `packages/tokens`; `packages/i18n`. Schemas for future entities do not imply their features exist. |
| API and owner auth (DIW-105–106) | Implemented | `apps/server/src/app.ts` registers health, events, owner/auth/devices, runners, runs and workspace routes. Projects, board, Assistant and approval routes are not registered. |
| Embedded control plane and packaging (DIW-107/107b) | Implemented | `apps/desktop/src/control-plane`, `src/packaging` and `electron-builder.config.mjs`. Starts Postgres, Temporal dev server and API; starting Temporal is not an implemented workflow worker. Signing/passkey limits: [14 §5](14-security-and-privacy.md#5-desktop-app-signing). |
| Runner and adapters (DIW-108–110) | Implemented | `apps/runner/src/{runner,runs,outbox,home,git}.ts`; Claude Code and Codex in `packages/adapters/src`. Checkpoints and handoff checks already exist; automatic cross-provider continuation remains planned. |
| First run (DIW-111) | Implemented with documented gaps | `apps/desktop/src/renderer/first-run`, `sign-in.tsx`; [S12 implementation](screens/S12-onboarding.md#implementation-diw-111). Creates the first workspace, then opens Home. |
| Workspace overview (DIW-112) | Planned | S14 checklist and embedded local-runner setup are not built. An existing runner can be enrolled separately. |
| Desktop shell and local-folder runs (DIW-113) | Implemented in part | `apps/desktop/src/renderer/{app,home,run-view,start-run}.tsx`; [S01](screens/S01-home.md#implementation-diw-113) and [S04](screens/S04-run.md#implementation-diw-113) specify remaining sections/actions. Routes currently cover Home and Run only. |
| Usage (DIW-114) | Partial foundation | Run usage events and summed run usage exist; a dedicated Usage view is not built. |
| Server deployment (DIW-115) | Implemented | [Compose and backup/restore guide](../deploy/README.md); no deployment was exercised in this pass. |
| Policy engine (DIW-401) | Standalone implementation | `packages/policy/src/{decide,conditions,explain,change}.ts`. Apps do not import it yet; workflow integration, approvals and full runner enforcement are pending. Existing adapter restrictions are not the complete policy system. |
| Catalog validation (DIW-512) | Implemented | `packages/i18n/src/{validate,icu,context,skeleton}.ts` and shared format fixtures. Runtime text editing/publishing and language packs (DIW-513–516) remain planned. |
| Workflows, code hosts and main CLI | Scaffold only | `apps/workflows/src/index.ts`, `packages/codehosts/src/index.ts`, `apps/cli/src/index.ts` export empty surfaces. The separate `diwan-runner` CLI is implemented. |
| Board, Assistant, mobile/web clients, notification service and Notch | Planned | Contracts/designs exist for portions of these features. `apps/ios`, `apps/web`, `apps/android`, `packages/assistant`, `packages/notch-geometry` and `packages/notch-native` do not exist yet. Auth notifications are recorded by `apps/server/src/auth/notify.ts`; general routing/delivery is pending. |

Historical design evidence and implementation plans describe their own starting points. Use this snapshot and the linked source/spec implementation sections for current status; do not infer completion from a Figma frame, task number or unchecked historical plan.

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

- DIW-111/113 already provide first-run and desktop run-view foundations; DIW-112/114 remain unfinished.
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
| DIW-011 | Web: sign-in/pairing + responsive Home/Board/Approvals/Assistant | M | 1440/1024/768/390 |
| DIW-012 | Prototypes F0 (first run), F1–F3, F7 | S | Clickable on desktop and iOS frames |
| DIW-018 | *(planned)* S17 Languages & text: A–I and all states (desktop EN/AR, light/dark) + iOS subset | M | Every section and state in [S17](screens/S17-languages.md); editor with plural fields and preview; mirrored AR. Desktop A, B step 3, C–I, conflict, offline and empty are done; the rest is listed in S17 › Design |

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
| DIW-209 | Board: work items, columns, DnD rules, WIP, DoR check, dependencies | M | S02 behaviours |
| DIW-210 | Temporal TaskWorkflow (implement → change request) | M | Survives server restart mid-run |
| DIW-211 | Per-task worktrees in `.diwan/worktrees`, branch naming, checkpoint commits | S | Two tasks never share a worktree; main clone untouched |
| DIW-212 | `HANDOFF.md` contract enforced by runner | S | Run cannot finish without updated handoff + checkpoint |
| DIW-213 | Rate-limit handling: Cooling accounts, ProviderCooldownWorkflow, fallback chain | M | Simulated limit → next provider continues from checkpoint < 2 min |
| DIW-214 | Change requests & CI status ingestion (GitHub + GitLab webhooks) | M | PR/MR linked on card; CI status visible |
| DIW-215 | Task detail S03 (overview, runs, activity, diff) | M | Per spec |
| DIW-216 | Agent questions: `question` → Needs you → answer → resume | S | Answer from desktop resumes the run |
| DIW-217 | **Assistant v1**: panel S16, conversation store, read tools (`diwan.query`, repo read), source chips | M | Answers cite live data; EN/AR replies |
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
| DIW-402 | Runner-side enforcement (Claude hooks, Codex sandbox, command/path guards) | M | Blocked actions return reason to agent; audit entry; the agent sandbox denies writes to the shared gitdir's `config`, `config.worktree`, `info/` and `hooks/` (the main clone's `.git` and its `worktrees/<name>/` folders), so no agent can change the Git settings, attributes or hooks the runner and other runs read (docs/14 §2) |
| DIW-403 | ApprovalWorkflow + S05 on all clients | M | Timeout behaviours; always-allow creates scoped rule |
| DIW-404 | DispatcherWorkflow (ready-queue, capacity, WIP, path overlap, machine assignment) | M | Assignment reasons recorded; no double assignment |
| DIW-405 | Planner + S11 proposal review (`plan.apply`) | M | Invalid planner JSON rejected; accepted items DoR-checked |
| DIW-406 | Reviewer stage (different provider), QA stage (criteria evidence), DoD gate | M | Awaiting You only with CI + review + evidence |
| DIW-407 | Settings UI S09 generated from schemas + CLI `diwan config` | M | Same keys in UI and CLI; audit + revert; i18n keys (EN/AR) for the scope levels (Global / «عام», Workspace, Project, Agent, [S09](screens/S09-settings.md)) and for the “Local only” code host ([S14](screens/S14-workspace-overview.md), [S15](screens/S15-new-project.md)) |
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

## Diwan Notch delivery track

[Feature requirements](22-diwan-notch.md) define the optional Mac activity surface. The track depends on Phase 1 desktop/server foundations, Phase 2 Assistant/events and Phase 4 enforcement for mutations. Read-only activity, clocks/progress and startup can precede policy-gated actions. Attachments and settings follow their explicit contracts; future widgets remain deferred. Allocate board task IDs when implementation is scheduled; existing phase numbers do not change. Implementation tasks (N0.1–N6.4), platform matrix and dependencies: [notch native implementation plan](superpowers/plans/2026-11-08-notch-native-implementation.md) and [ADR-0013](adr/0013-notch-host.md).

## Approved platform implementation backlog

Owner approved the plan on 10 November 2026. These are documentation task keys, not newly created GitHub issues. Existing DIW-001–605 remain stable. Every row is **planned**, not runtime completion evidence. Size/release dates are assigned when each slice is scheduled; broad provider/commercial expansions must be split before code.

| Key | Approved delivery slice | Plan | Existing work to extend |
|---|---|---|---|
| DIW-701 | Record PostgreSQL/Temporal core and Neo4j knowledge architecture | [P01](superpowers/plans/2026-11-10-platform-expansion/01-decisions-and-documentation.md) | DIW-105/107/107b/210/510 |
| DIW-702 | Publish domain specifications and reconcile the roadmap | [P02](superpowers/plans/2026-11-10-platform-expansion/01-decisions-and-documentation.md) | All existing roadmap tasks; no renumbering |
| DIW-703 | Add mandatory constraints and versioned action grants | [P03](superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | DIW-401/402/403/409 |
| DIW-704 | Persist native project work and readiness | [P04](superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | DIW-205/209/215/405 |
| DIW-705 | Expose typed supervisor tools and model selection | [P05](superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | DIW-217–220/405/409/509 |
| DIW-706 | Complete session interaction, checkpoints and Git review | [P06](superpowers/plans/2026-11-10-platform-expansion/02-policy-and-native-work.md) | DIW-113/201–203/214–216 |
| DIW-707 | Define environment, guest and automation contracts | [P07](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | FR-65; DIW-402 |
| DIW-708 | Persist isolated workspaces and recover before cleanup | [P08](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | DIW-208/211/212/402 |
| DIW-709 | Manage provider installation and offline toolpacks | [P09](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | New toolchain work |
| DIW-710 | Deliver the supported Tart execution slice | [P10](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Mac isolation extension |
| DIW-711 | Deliver Windows QEMU/WHPX execution | [P11](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Windows platform extension |
| DIW-712 | Deliver Linux KVM/libvirt and provider alternatives | [P12](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | Linux platform extension |
| DIW-713 | Schedule background resources and safe live viewing | [P13](superpowers/plans/2026-11-10-platform-expansion/03-isolated-execution.md) | DIW-404/502 |
| DIW-714 | Model node identity, membership and enrollment | [P14](superpowers/plans/2026-11-10-platform-expansion/04-collaboration.md) | FR-64; ADR-0014/0015 |
| DIW-715 | Implement exclusive assignments and partition recovery | [P15](superpowers/plans/2026-11-10-platform-expansion/04-collaboration.md) | DIW-404; runner recovery foundation |
| DIW-716 | Persist QA plans, cases, runs and manual results | [P16](superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | DIW-209/406; FR-68 |
| DIW-717 | Discover and execute existing test frameworks | [P17](superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | DIW-406 |
| DIW-718 | Build grounded QA planning, autonomy presets and gates | [P18](superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | DIW-403/405/406/408/409 |
| DIW-719 | Manage official Android toolchains and device leases | [P19](superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | New; distinct from DIW-601–605 |
| DIW-720 | Route iOS builds, devices and supported UI tests | [P20](superpowers/plans/2026-11-10-platform-expansion/05-quality-and-devices.md) | New iOS build/device provider |
| DIW-721 | Authorise revision-bound workspace file access | [P21](superpowers/plans/2026-11-10-platform-expansion/06-workspace-and-documents.md) | FR-71; existing file references |
| DIW-722 | Add code, PDF/media viewers and artifact review | [P22](superpowers/plans/2026-11-10-platform-expansion/06-workspace-and-documents.md) | DIW-215; FR-71 |
| DIW-723 | Run LibreOffice processing in an isolated worker | [P23](superpowers/plans/2026-11-10-platform-expansion/06-workspace-and-documents.md) | FR-71 |
| DIW-724 | Import projects with secret-safe staged discovery | [P24](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | DIW-205/511; FR-66/67 |
| DIW-725 | Provide Database Studio connections, browsing and query control | [P25](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | FR-67 |
| DIW-726 | Store immutable artifacts and reproducible evidence | [P26](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | FR-68/71; DIW-406 |
| DIW-727 | Compare declared and live database schemas | [P27](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | FR-67/69 |
| DIW-728 | Build a revision-aware source evidence graph | [P28](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | DIW-511; FR-66 |
| DIW-729 | Analyse changes and display architecture evidence | [P29](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | FR-66 |
| DIW-730 | Add permission-aware hybrid retrieval and local embeddings | [P30](superpowers/plans/2026-11-10-platform-expansion/07-project-intelligence.md) | DIW-509/511; FR-66 |
| DIW-731 | Model environments, targets, connections and bindings | [P31](superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | FR-69 |
| DIW-732 | Connect Kubernetes, Linux hosts and container targets | [P32](superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | New delivery adapters |
| DIW-733 | Respect GitOps authority and stage infrastructure expansion | [P33](superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | DIW-201/202; new delivery track |
| DIW-734 | Promote immutable releases with gates and recovery | [P34](superpowers/plans/2026-11-10-platform-expansion/08-delivery.md) | DIW-406; FR-69 |
| DIW-735 | Define work/document connector SDK and integration modes | [P35](superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | DIW-201/202 partial overlap; FR-70 |
| DIW-736 | Implement Jira progress and permission-aware Confluence ingestion | [P36](superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | FR-70 |
| DIW-737 | Build durable sync and three-way conflicts | [P37](superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | FR-70 |
| DIW-738 | Migrate with reconciliation and explicit authority cutover | [P38](superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | FR-70 |
| DIW-739 | Add remaining work systems and offline import/export | [P39](superpowers/plans/2026-11-10-platform-expansion/09-integrations.md) | DIW-201/202; FR-70 |
| DIW-740 | Define public extension loading and Community independence | [P40](superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | FR-72–75; docs 23/24 |
| DIW-741 | Specify and implement safe offline Enterprise licensing | [P41](superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | Commercial scope; no CE runtime implementation now |
| DIW-742 | Stage Enterprise governance modules without closing Community | [P42](superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | Commercial scope |
| DIW-743 | Verify cross-platform clients and bilingual product flows | [P43](superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | DIW-301–309/503/512–516/601–605; Notch track |
| DIW-744 | Close observability, backup and upgrade recovery | [P44](superpowers/plans/2026-11-10-platform-expansion/10-distributions-and-release.md) | DIW-115/502/510; FR-73 |

The [master plan](superpowers/plans/2026-11-10-platform-expansion/README.md) owns dependency gates and recovery sequencing. P01–P44 are stable plan references mapped above. Acceptance cases live beside each detailed task; no app/test evidence was generated by approving this documentation. Stage Community execution and evidence before broad connectors/commercial modules.

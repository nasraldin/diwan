# 15 · Roadmap & tasks

Each phase ends with something usable daily. Task IDs (`DIW-###`) become the first items on Diwan's own board once Phase 2 ships (P10 — build it with itself).

Legend: **S** ≤ ½ day · **M** ≤ 2 days · **L** must be split before work starts.

## Phase overview

| Phase | Goal | You can… | Exit criteria |
|---|---|---|---|
| **0 · Design** | Screens and prototypes for the core flows | Review the whole product in Figma | S01–S06 desktop + iOS approved; F1–F3 prototyped |
| **1 · Foundation** | Replace terminal windows | Start Claude Code / Codex runs from the desktop app and watch them live, with usage | 1 week of daily use without opening a terminal to check an agent |
| **2 · Board & handoff** | Work flows through a board; limits don't stall work | Plan tasks, run them in worktrees, auto-handoff on limits, PRs on GitHub | A limit handled automatically end-to-end |
| **3 · Mobile & notifications** | Follow up away from the desk | Answer questions and approve from iPhone and Telegram | F2 and F3 done for real from the phone |
| **4 · Supervisor & quality gates** | Diwan assigns and verifies work | Dispatcher, Planner, Reviewer/QA, policies with Ask/Auto, approvals with evidence | A full week where every merge passed an Approval with evidence |
| **5 · Polish & breadth** | Comfort and coverage | Skills registry, budgets, web client, WhatsApp/email, retro, more adapters | v1 success criteria in [02 §5](02-product-requirements.md) |

Arabic/English and RTL are **not** a phase: every UI task includes both languages from day one.

---

## Phase 0 · Design

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-001 | Desktop S01 Home (EN/AR, light/dark) | M | Matches spec; all states in [10 §5](10-ux-and-information-architecture.md); uses library only |
| DIW-002 | Desktop S02 Board + S03 Task detail | M | 7 columns, WIP, DoR indicator, side sheet with tabs; AR mirrored |
| DIW-003 | Desktop S04 Run + S05 Approval + S06 Notifications panel | M | Live, waiting, limited, failed states; approval modal + always-allow confirmation |
| DIW-004 | iOS Home, Inbox, Approval sheet (Face ID), Live run | M | 402×874; Dynamic Type check; AR mirrored |
| DIW-005 | iOS Live Activity, widgets, push categories (S13) | S | Compact/expanded/minimal presentations |
| DIW-006 | Desktop S07 Agents, S08 Usage, S09 Settings, S10 ⌘K, S11 Plan | L → split | Each per spec |
| DIW-007 | Web: pairing + responsive Home/Board/Approvals | M | 1440/1024/768/390 |
| DIW-008 | Prototypes F1–F3 | S | Clickable on desktop and iOS frames |

## Phase 1 · Foundation

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-101 | Monorepo scaffold (pnpm, Turborepo, TS config, lint, Vitest, CI) | S | `pnpm build test lint` green in CI; layout per [13 §2](13-tech-stack.md) |
| DIW-102 | `packages/contracts`: entities, events, settings schema, OpenAPI generation | M | Zod schemas for [04](04-domain-model.md) entities; OpenAPI emitted; Swift client generation script |
| DIW-103 | `packages/tokens` from Figma variables (CSS + Swift) | S | Light/dark/RTL CSS variables; token names = Figma code syntax |
| DIW-104 | `packages/i18n` en/ar catalogs + glossary keys | S | All glossary terms present; ICU plural rules for Arabic |
| DIW-105 | Server: Fastify, Postgres (Drizzle), events table, WebSocket, device pairing | M | Pair a device; receive events over WS; migrations run in Compose |
| DIW-106 | Runner daemon: register, heartbeat, run lifecycle, log streaming | M | Runner appears online; reconnects after server restart without losing events |
| DIW-107 | Adapter: claude-code (headless, events, usage, rate-limit detection) | M | Contract tests: start, activity, question, usage, rate_limited, finish |
| DIW-108 | Adapter: codex (exec/SDK, events, usage, rate-limit detection) | M | Same contract tests pass |
| DIW-109 | Desktop shell: Electron + React, sidebar, Home (Running now), Run view with xterm + timeline | M | Start a run on a repo path; watch live; pause/stop; EN/AR switch |
| DIW-110 | Usage capture + Usage view (today, by account) | S | Every run shows tokens/cost; subscription remaining marked ≈ |
| DIW-111 | Deploy: docker-compose (postgres, server), Tailscale notes, backups | S | One command up; nightly pg_dump |

## Phase 2 · Board & handoff

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-201 | Workspaces, projects, repos (GitHub App) | M | CRUD in desktop; repo linked; key prefix generates IDs |
| DIW-202 | Work items + board (columns, DnD rules, WIP, DoR check, dependencies) | M | S02 behaviours; blocked items show blockers |
| DIW-203 | Temporal setup + TaskWorkflow (implement → PR) | M | Workflow survives server restart mid-run |
| DIW-204 | Worktrees per run, branch naming, checkpoint commits | S | Two runs on different tasks never share a worktree |
| DIW-205 | `HANDOFF.md` contract enforced by runner | S | Run cannot finish without updated handoff + checkpoint |
| DIW-206 | Rate-limit handling: Cooling accounts, ProviderCooldownWorkflow, fallback chain | M | Simulated limit → next provider continues from checkpoint in < 2 min |
| DIW-207 | GitHub integration: push, open PR, CI status webhooks | M | PR created with task link; CI status visible on card |
| DIW-208 | Task detail S03 (overview, runs, activity, diff) | M | Per spec |
| DIW-209 | Agent questions: `question` event → Needs you → answer → resume | S | Answer from desktop resumes the run |

## Phase 3 · Mobile & notifications

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-301 | Notification service: events → rules → threads → deliveries + log | M | Routing per [08](08-notifications.md); read state synced |
| DIW-302 | Desktop notifications panel S06 | S | Tabs, threads, keyboard actions |
| DIW-303 | iOS app shell: pairing, Home, Inbox, Board (read), Run timeline | L → split | Generated Swift client; EN/AR; dark mode |
| DIW-304 | APNs push with actionable categories | S | Approve/Deny/Reply from lock screen (low/medium risk) |
| DIW-305 | Approval sheet with Face ID for high risk | S | High risk cannot be approved without biometrics |
| DIW-306 | Live Activities + widgets | M | Run progress live; Pause from widget |
| DIW-307 | Telegram bot (owner chat only): notifications, approve/deny, reply, quick capture | M | Unknown chat ids ignored and audited |

## Phase 4 · Supervisor & quality gates

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-401 | Policy engine (`decide`) + action catalog + scopes/locks + explain | M | Unit tests for every catalog action; explain output as in [07](07-settings-and-policies.md) |
| DIW-402 | Runner-side enforcement (Claude hooks, Codex sandbox, command/path guards) | M | Blocked actions return reason to agent; audit entry |
| DIW-403 | ApprovalWorkflow + S05 on all clients | M | Timeout behaviours; always-allow creates scoped rule |
| DIW-404 | DispatcherWorkflow (ready-queue, capacity, WIP, path overlap) | M | Assignment reasons recorded; no double assignment |
| DIW-405 | Planner + S11 proposal review (`plan.apply`) | M | Invalid planner JSON rejected; accepted items DoR-checked |
| DIW-406 | Reviewer stage (different provider), QA stage (criteria evidence), DoD gate | M | Awaiting You only with CI + review + evidence |
| DIW-407 | Settings UI S09 generated from schemas + CLI `diwan config` | M | Same keys in UI and CLI; audit + revert |
| DIW-408 | Presets, Away mode, quiet hours, kill switches | S | Pause all stops runs < 10 s on every client |

## Phase 5 · Polish & breadth

| ID | Task | Size | Acceptance criteria |
|---|---|---|---|
| DIW-501 | Skills registry + per-adapter compilation | M | One skill reaches Claude, Codex and opencode runs |
| DIW-502 | Budgets + `budget.exceed` | S | Run pauses at budget per policy |
| DIW-503 | Web client build + responsive layouts | M | Approvals usable at 390 px |
| DIW-504 | Email (digest, critical, signed links) + WhatsApp escalation | M | Links single-use, 15-min expiry |
| DIW-505 | Manager: daily catch-up, weekly retro | S | "Since you last looked" on Home |
| DIW-506 | Adapters: opencode, gemini-cli | M | Contract tests pass |
| DIW-507 | Usage view complete (charts, budgets, per task) | S | Per S08 |
| DIW-508 | ⌘K command palette with "Ask Diwan" | S | Per S10 |

## Risks & open questions

| Risk | Mitigation |
|---|---|
| Agent CLIs change output formats | Adapter contract tests; pinned versions |
| Subscription limits are opaque | Learned estimates labelled "≈"; detection from limit messages |
| Antigravity has no headless mode | Treat as second-class (pty-generic) until it does |
| Scope creep | Each phase must be used daily before the next starts |

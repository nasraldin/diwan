# 02 · Product requirements (PRD)

Version 0.1 · Owner: Nasr · Status: agreed baseline

Requirement IDs (`FR-xx`) are referenced from the [roadmap](15-roadmap-and-tasks.md) and [screen specs](screens/README.md).

## 1. Scope summary

| In scope (v1) | Out of scope (v1) |
|---|---|
| Owner account with password + passkey, first-run setup | Teams, sharing, permissions for other people |
| Workspaces → projects → board (Agentic Scrumban) | Sign-up for additional users |
| Projects created/imported on **GitHub, GitLab (cloud or self-hosted) or local only**, with Diwan-managed clones | Bitbucket, Azure DevOps (later via CodeHost interface) |
| Diwan Assistant (chat, actions, provider fallback, basic mode) | |
| Multi-provider agent execution with failover | Training or hosting models |
| Supervisor (dispatcher + planner agent) | Non-code project management |
| Policies, approvals, audit | Android app, Windows app |
| Usage, credits and cost tracking | Billing |
| Notifications: in-app, push, Telegram, WhatsApp, email, webhook | Slack/Discord (later, via webhook) |
| Desktop app (macOS), iOS & iPadOS app, web client | Android app — Phase 6, on hold |
| Arabic + English built in, full RTL; owner-added languages and custom text ([21](21-languages-and-text.md), proposed) | Diwan shipping and maintaining languages other than English and Arabic |

## 2. Functional requirements

### 2.1 Workspaces & projects
- **FR-01** Create, rename, archive workspaces (e.g. *Work*, *Home*). Each workspace has a colour, an icon and default policies.
- **FR-02** Create projects inside a workspace through the New project wizard ([S15](screens/S15-new-project.md)): **new** (Diwan creates the repository), **import** (existing GitHub/GitLab repo) or **local folder**. A project has one primary repository, a default branch, CI, context (summary, stack, commands, environments, sensitive paths, rules), default agents, gate rules and budget. Details: [17 §6](17-first-run-and-project-lifecycle.md).
- **FR-03** Projects can be paused (no new runs dispatched; running runs finish or pause per policy).
- **FR-04** Switch workspace/project from the sidebar and from ⌘K.

### 2.2 Board & work items
- **FR-05** Work items of type **Epic, Story, Task, Bug**, with title, description, acceptance criteria (checklist), labels, priority (P0–P3), estimate (S/M/L), dependencies, assignee profile (optional), linked branch/PR.
- **FR-06** Board columns per [05 · Agentic Scrumban](05-agentic-scrumban.md): Backlog → Ready → In Progress → Review → QA → Awaiting You → Done, with WIP limits.
- **FR-07** Dependencies: a task is *dependency-ready* only when all blockers are Done. Blocked tasks show what they wait for.
- **FR-08** Definition of Ready check before a task can enter Ready (criteria present, dependencies known, size ≤ M).
- **FR-09** Quick capture: create a backlog item from anywhere (⌘K, iOS share sheet, voice dictation, Telegram message to the bot).
- **FR-10** "Plan this" on an Epic/Story invokes the Planner agent, which proposes child tasks with acceptance criteria and dependencies; the user accepts, edits or rejects the proposal.

### 2.3 Agents, providers & runs
- **FR-11** Provider accounts: Claude (subscription / API key), OpenAI Codex (subscription / API key), Gemini, opencode, others via adapter. Each has status (Active, Cooling until…, Exhausted, Disabled, Error).
- **FR-12** Agent profiles: name, role, instructions, skills, allowed tools, provider fallback chain, concurrency limit, budget. Built-in profiles ship for every role in [06](06-agents-and-providers.md).
- **FR-13** A **run** is one attempt by one agent on one task in an isolated git worktree. Runs stream events (status, activity summary, tool calls, file changes, questions, usage).
- **FR-14** Live run view: plain-language activity line, progress against acceptance criteria, cost so far, full log, optional live terminal.
- **FR-15** Controls on a run: pause, resume, stop, redirect (send a message), hand off to another agent.
- **FR-16** Agents can ask the human a question; the run waits (or continues on other work) until answered from any client or channel.
- **FR-17** Rate-limit handling: detect limit + reset time, checkpoint, mark the account Cooling, and reassign per the fallback chain and policy.
- **FR-18** Handoff: every run updates `HANDOFF.md` (done, next, decisions, open questions) and pushes a checkpoint commit; the next agent starts from it.

### 2.4 Supervisor
- **FR-19** Dispatcher assigns dependency-ready tasks to agent profiles by role match, provider availability, budget, concurrency and WIP limits.
- **FR-20** Planner/manager agent is invoked on demand for: breaking down work, re-planning after failure, triaging blocked tasks, daily catch-up summary, weekly retro.
- **FR-21** If a planner run fails or its provider is unavailable, the next profile in its fallback chain is used; project state is never held by the planner.

### 2.5 Review, QA & delivery
- **FR-22** Every implementation produces a change request (GitHub PR, GitLab MR, or Diwan review for local-only projects). Review agent comments on it; QA agent maps each acceptance criterion to evidence (test, log line, screenshot).
- **FR-23** CI status is ingested from the code host (GitHub checks, GitLab pipelines) or from the local test run for local-only projects; CI is the source of truth for "tests pass".
- **FR-24** Gate rules decide what needs human approval (e.g. merge to main, migrations, infra paths, new dependencies).
- **FR-25** Merge happens through the code host (or locally for local-only projects) — by the user, or by Diwan when the policy for that action is Auto.

### 2.6 Settings & policies
- **FR-26** Every setting is schema-defined and editable from desktop, iOS (subset), web and CLI with the same API.
- **FR-27** Scopes with inheritance and locks; "explain" shows the effective value and where it comes from.
- **FR-28** Action catalog with modes Off/Ask/Notify/Auto and conditions (paths, labels, diff size, cost, branch, time).
- **FR-29** Presets (Supervised, Balanced, Autopilot), Away mode, quiet hours, kill switches.
- **FR-30** Every setting change and every decision is audited, versioned and reversible; dry-run of policies against past runs.

### 2.7 Approvals
- **FR-31** Approval request shows what, why (policy that triggered it), evidence, cost and risk, with actions: Approve once · Always allow here · Deny (with note) · Edit & approve.
- **FR-32** "Always allow here" creates a scoped rule (shown before saving).
- **FR-33** Approvals can be answered from desktop, iOS (Face ID for high-risk), web, Telegram (low/medium risk only by default), email link.
- **FR-34** Approval timeout behaviour per policy: deny, auto, or escalate.

### 2.8 Notifications
- **FR-35** In-app notification centre (desktop panel, iOS inbox, web) with Needs you / Updates / FYI, grouped per task, read state synced everywhere.
- **FR-36** Channels: APNs push, Telegram bot, WhatsApp Business, email, webhook. Routing rules by severity, workspace, project and event, with escalation and digests.
- **FR-37** Delivery log for every notification.

### 2.9 Usage & credits
- **FR-38** Tokens and cost recorded per run; rolled up per task, project, workspace, agent and provider account.
- **FR-39** For subscription plans: consumed is exact (from agent output/logs), remaining is an estimate learned from observed limits and reset times; the UI labels estimates as such.
- **FR-40** Budgets per project/agent/day with policy action `budget.exceed`.

### 2.10 Skills & plugins
- **FR-41** Skills registry with scopes (global, workspace, project, agent) compiled to each agent's native format by the runner.

### 2.11 Clients
- **FR-42** Desktop (macOS): full product incl. embedded terminals and diff review.
- **FR-43** iOS: Home, Inbox, approvals, questions, live runs, board (read + move), usage, key settings, Live Activities, widgets.
- **FR-44** Web: same React app as desktop minus terminals, responsive to phone width.
- **FR-44a** iPadOS (same app as iOS): sidebar + content layout, multi-column Board with drag and drop, Task detail as split view, Assistant side panel, keyboard shortcuts (⌘K, ⌘J, J/K, A/D), Split View / Stage Manager. No terminal; no agent hosting.
- **FR-44b** Android phone & tablet (Phase 6, on hold): feature parity with iOS & iPadOS using Material 3 patterns.
- **FR-45** CLI `diwan`: status, config get/set/explain, approve, pause, logs, policy test.

### 2.12 Language
- **FR-46** Arabic and English across all clients and notification channels; per-device language choice; full RTL mirroring per [12](12-design-system-and-brand.md).
- **FR-46b** *(proposed, [21](21-languages-and-text.md))* The owner can change the text of any string in any language, add a language by translating the standard file or by asking Diwan to translate it, preview changes on the real screens, publish them to every client and channel, and revert them.

### 2.13 Owner account & first run
- **FR-47** First run per [S12](screens/S12-onboarding.md): language → where Diwan runs (this Mac / server) → owner account → about you → first workspace → workspace Overview.
- **FR-48** Single owner account: full name, preferred name, email, password (≥ 12, breach check), passkey/Touch ID, 10 recovery codes, optional TOTP 2FA. No further sign-ups.
- **FR-49** Sign-in required on every client; idle auto-lock (desktop 30 min default); new-device sign-in raises a Critical notification; device list with revoke.
- **FR-50** Owner profile (timezone, working hours, update preference) drives greetings, quiet hours and default routing.
- **FR-51** Embedded control plane on the Mac, or a self-hosted server; "Move to server" migration later.

### 2.14 Workspace setup & machines
- **FR-52** Workspace Overview hosts a resumable setup checklist (C1–C6) that unlocks items in order of need and becomes the workspace dashboard when complete ([S14](screens/S14-workspace-overview.md)).
- **FR-53** Machine scan detects agent CLIs (installed, signed in), Git and helpers; a signed-in CLI is usable immediately as an implicit account.
- **FR-54** Each machine has a Diwan home folder (default `~/Diwan`) with the layout in [17 §5](17-first-run-and-project-lifecycle.md); main clones are never modified by agents; agents use per-task worktrees under `.diwan/worktrees`.
- **FR-55** Add machines with a one-time enrollment command; assign machines to workspaces.

### 2.15 Code hosts & project lifecycle
- **FR-56** Connect GitHub (Diwan GitHub App), GitLab (gitlab.com or self-hosted URL + token) and/or Local only; workspace defaults for host, owner/group, visibility, default branch.
- **FR-57** Provisioning workflow creates the repository (if new), initial files (README, .gitignore, license, AGENTS.md, CLAUDE.md, CI), branch protection, labels and webhooks, clones into the home folder, verifies commands, and shows every step live with retry.
- **FR-58** Clones on other machines are created on demand; main clones fast-forwarded after merges.
- **FR-59** Daily drift check of host settings with one-click fix; generic "change request" for PR/MR; local-only projects reviewed and merged inside Diwan.

### 2.16 Diwan Assistant
- **FR-60** Assistant reachable from ⌘J/⌘K, panel, iOS (text + voice) and Telegram; answers from live data with source chips; acts via catalogued actions with confirmation cards ([18](18-diwan-assistant.md), [S16](screens/S16-assistant.md)).
- **FR-61** Own profile and provider chain; per-message quick/deep routing; transparent fallback mid-conversation; "answered by" indicator.
- **FR-62** Basic mode without any model (EN/AR intent grammar) for core commands; optional local model as last chain step.
- **FR-63** During setup the Assistant can explain, recommend and fill checklist forms and the project wizard; it never submits and never handles auth or secrets.

## 3. Key user stories

| ID | As the user I want to… | So that… | Acceptance |
|---|---|---|---|
| US-01 | Write a feature request and press "Plan this" | the planner breaks it into ready tasks | Proposal shows tasks with criteria + dependencies; accepted tasks land in Ready |
| US-02 | See at a glance what needs me | I act on the 2–3 things that matter | Home lists all pending approvals, questions and failures first |
| US-03 | Have a task continue when Claude hits its limit | work doesn't stall | Task resumes on next provider within 2 min with handoff note; I'm notified (Info) |
| US-04 | Approve a merge from my phone in the car park | I don't need my laptop | Push → approval sheet → Face ID → merged; audit shows device |
| US-05 | Answer an agent's question from Telegram | the run continues | Reply in Telegram reaches the run; in-app item marked answered |
| US-06 | Set "never auto-merge to main" for everything | I'm safe by default | Global lock; no lower scope can override; explain shows the lock |
| US-07 | Turn on Away mode | I'm only disturbed for critical items | Routing switches; quiet hours respected except Critical |
| US-08 | See what each provider has cost me this month | I can choose plans wisely | Usage view by provider/project with exact vs estimated values |
| US-09 | Add a skill once and have every agent use it | consistency | Runner compiles skill into each agent format on next run |
| US-10 | Use the whole app in Arabic | it feels native | All screens mirrored; code stays LTR; no truncated labels |
| US-11 | Pause everything with one button | I stay in control | All runs pause within 10 s; banner shows paused state on all clients |
| US-12 | Review a PR with evidence for every criterion | I trust "done" | Awaiting-you view shows CI, review, criteria-evidence table |
| US-13 | Protect my dashboard with my own account | nobody else can approve merges | Sign-in required; passkey works; new-device sign-in alerts me |
| US-14 | Finish first-run setup in ~10 minutes | I start working quickly | Owner + workspace in < 3 min; checklist resumable |
| US-15 | Create a new project and have Diwan create a private GitHub (or GitLab) repo | I don't do repo admin by hand | Repo created, protected, CI + AGENTS.md committed, cloned to `~/Diwan/<ws>/<project>` |
| US-16 | Import my existing GitLab repo | agents work on it safely | Repo linked, webhooks set, clone created, Architect study offered |
| US-17 | Tell the Assistant "create a project for my booking app on GitHub" | setup by conversation | Wizard filled, review shown, nothing created until I confirm |
| US-18 | Ask "what needs me?" when all providers are out of credit | I'm never stuck | Basic mode answers instantly |

## 4. Quality requirements

| Area | Requirement |
|---|---|
| Latency | Run events visible on desktop < 1 s, on iOS < 2 s after emission |
| Reliability | No task state lost on crash of runner, server or client; workflows resume |
| Availability | Single node; restart < 1 min; runners reconnect automatically |
| Security | See [14](14-security-and-privacy.md); all traffic over Tailscale; Face ID for high-risk approvals |
| Accessibility | WCAG AA contrast, keyboard-first desktop, Dynamic Type on iOS, VoiceOver labels |
| i18n | 100% of UI strings externalised; RTL snapshot tests per screen |

## 5. Success criteria for v1

1. A full week of personal development where no terminal is opened just to check on an agent.
2. At least one provider limit handled automatically without the user intervening.
3. Every merge in that week passed through an Approval card with evidence.
4. Diwan's own backlog is planned, built and reviewed inside Diwan.

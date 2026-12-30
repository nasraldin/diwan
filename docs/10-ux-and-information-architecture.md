# 10 · UX & information architecture

[Workflow automation](diwan/workflow-operations.md) · Page runs and display pending effects.

[Interaction Engine](diwan/interaction-operations.md) · Show control owner, proofs and pending effects.

[Infrastructure Engine](diwan/infrastructure-operations.md) · Surface incomplete coverage.

[Delivery Engine](diwan/devops-operations.md) · Expose actual stage health, partial outcomes and recovery eligibility.

[Quality Engine](diwan/quality-operations.md) · Show scoped Quality Center results without writable verdicts.

[Execution environments](diwan/environment-continuity.md) · Viewing never conveys input authority.

[Project architecture](diwan/projects.md) · Use twelve projections over shared task state.

[Session architecture](diwan/session-operations.md) · Keep the Session Center accessible across styles.

[Workspace architecture](diwan/ui-operations.md) · Keep workflow routing opt-in and scenes reversible.

[Identity architecture](diwan/identity-operations.md) · Keep selected authority and active organization visible.

[Reliability architecture](diwan/reliability-operations.md) · Show freshness, impact and the next permitted action.

[Communication architecture](diwan/network-streams.md) · Subscribe by active view and release closed subscriptions.

[Extension architecture](diwan/extension-operations.md) · Show effective rights, activation cost and recovery in each supported style.

[Routing Inspector and scoped usage](diwan/ai-operations.md) · ADR-0040

[Storage Inspector and Time Machine](diwan/storage-operations.md) · ADR-0039

[Windowed views and bounded event flow](diwan/resource-lifecycle.md) · ADR-0038

[Trusted controls](diwan/data-trust.md#extensions-and-protected-views) remain available outside every style. Provide a protected route to the [Security Center](diwan/security-operations.md#security-center-and-audit).

[Supervisor controls](diwan/continuity.md#operator-view-and-away-mode) must remain accessible across all layouts. Show separate actual, reserved, uncertain and forecast costs. Label incomplete work, stale state and pending stop acknowledgments.

See [first launch](diwan/setup.md#first-launch) for guided and custom setup. A hardware recommendation is separate from the default. Offer Majlis independently of the preset. Preview resource impact and migration before applying changes.

## Interaction model

Use [workspace styles](diwan/workspaces.md) for all new work. A screen defines an intent, semantic actions, accessible state and evidence. Its position is chosen per user. Provide four distinct starting layouts and private agent-generated alternatives, with live preview, versioning, rollback and a trusted recovery path.

| Interaction | Invariant across layouts |
|---|---|
| Open a project | Restore selection, local drafts and cursor by stable IDs |
| Watch and redirect a run | Preserve stream ordering, terminal ownership and authorization |
| Review an approval | Trusted host shows the actual target and impact |
| Change navigation | Keep deep links, keyboard reachability, RTL and focus |
| Remove a style | Fall back without closing the task |

The older layouts below document interactions to test when migrating.

<details>
<summary>Earlier design and beta reference · retained for traceability only</summary>

## 1. UX principles

| # | Principle | In practice |
|---|---|---|
| U1 | **Attention first** | Home answers: *Needs you → Running now → Since you last looked*. Nothing else above the fold. |
| U2 | **One primary action per surface** | Every card/row has at most one Primary button (Approve, Answer, Retry, Review PR). |
| U3 | **Plain language** | "Waiting for your approval", not `PENDING_GATE`. Activity lines describe intent ("Writing tests for refund rules"). |
| U4 | **Progressive disclosure** | Card → detail panel → full log/terminal. Raw output never first. |
| U5 | **Same meaning, same colour, everywhere** | 7 statuses ([04 §4](04-domain-model.md)) with fixed tokens on desktop, iOS, web, push, Telegram. |
| U6 | **Keyboard first on desktop** | ⌘K for everything; J/K lists; A/D approve/deny; G H/B/A/U/S navigation. |
| U7 | **Calm** | Neutral surfaces, one accent, motion only for live state (pulse on running dot). No red unless Failed/Danger. |
| U8 | **Explain the system** | Every automated decision has a "Why?" (policy, dispatcher reason). |
| U9 | **Bilingual parity** | Every screen designed and tested in EN-LTR and AR-RTL. No fixed-width labels. |
| U10 | **Empty states teach** | Each empty state says what to do next and offers the action. |
| U11 | **Your layout, same flow** | Guided flows render in the owner's chosen layout — *Conversation* (default) or *Step by step* — switchable any time from the top bar without losing answers. Detailed choices open as **rich panels** in either layout ([ADR-0011](adr/0011-layout-variants-and-rich-panels.md)). |

## 2. Navigation

### Desktop & web

```
┌──────────────┬──────────────────────────────────────────┬────────────────┐
│ Sidebar      │ Top bar: breadcrumb · ⌘K search · Pause  │                │
│              ├──────────────────────────────────────────┤ Notifications  │
│ ◉ Home       │                                          │ panel          │
│ ▦ Board      │              Main view                   │ (collapsible)  │
│ ◎ Agents     │                                          │ Needs you │    │
│ ▥ Usage      │                                          │ Updates   │    │
│ ⚙ Settings   │                                          │ Info           │
│ ──────────── │                                          │                │
│ WORK         │                                          │                │
│  ■ Ajrly  •2 │                                          │                │
│  ■ Auvra     │                                          │                │
│ HOME         │                                          │                │
│  ■ Diwan  •1 │                                          │                │
│ ──────────── │                                          │                │
│ Runners ●●○  │                                          │                │
└──────────────┴──────────────────────────────────────────┴────────────────┘
```

- **Five top-level views only**: Home, Board, Agents, Usage, Settings. The Library (FR-95, planned) adds a sixth after Usage; everything else added since lives in a tab or a panel (see *Project and Agents tabs* below), not in the sidebar. Inbox lives in the right panel (desktop/web) and as a tab on iOS.
- Sidebar lists workspaces → projects with running-count dots; selecting a **workspace** opens its Overview (S14), selecting a **project** scopes Board/Agents/Usage.
- Top bar carries **✦ Ask Diwan** (⌘J) which opens the Assistant panel (S16); it shares the right panel with Notifications as tabs.
- In Arabic the whole frame mirrors: sidebar on the right, panel on the left.
- *Proposed 16 November 2026, not approved:* the top bar gains a notifications button and a side workspace button; the end-side panel is resizable; and a side workspace shows tools and the workspace's own views in tabs beside or under the page ([shell panels](platform/shell-panels.md), FR-110).

#### Project and Agents tabs

> **Proposed change (16 November 2026, direction approved by the owner, not yet applied here):** a project's sections move from tabs into the sidebar, which becomes the project's navigation when a project is opened ([project navigation](platform/project-navigation.md), FR-111). DIW-911 rewrites this section; until then it stands as written.

Decided on 11 November 2026 under the owner's standing approval to choose the direction, so that the lifecycle screens have a place without adding sidebar items:

| Where | Tabs | Screens |
|---|---|---|
| **A project** (the sidebar's *Board*, scoped to the selected project) | Board · List · Specifications · Security · Operations | S02, [S21](screens/S21-specifications.md), [S19](screens/S19-project-security.md), [S22](screens/S22-operations.md) |
| **Agents** | Live · Profiles · Accounts · Runners · Automations · Performance (the first four exist on S07; the last two are new) | S07, [S20](screens/S20-automations.md), [S23](screens/S23-agent-performance.md) |
| A work item | … · Activity · Discussion | [S24](screens/S24-discussion.md) |
| Any page | the terminal panel, docked at the bottom | [S25](screens/S25-terminal.md) |

The sidebar keeps its items: Home, Board, Agents, Usage, Library, Settings. The Board's existing *Board | List* switch becomes the first two of the project tabs; the Board frames and the Agents frames were redrawn with these tabs on the same day. The owner can overrule this placement; nothing is built on it yet.

### iOS (tab bar)

`Home · Inbox · Board · Agents · Settings` — Usage lives inside Agents; Inbox tab carries the Needs-you count badge. A floating **Ask** button on Home and Inbox opens the Assistant.

## 3. Screen inventory

| ID | Screen | Desktop | Web | iOS | Spec |
|---|---|---|---|---|---|
| S01 | Home | ✅ | ✅ | ✅ | [S01](screens/S01-home.md) |
| S02 | Board | ✅ | ✅ | ✅ (column pager) | [S02](screens/S02-board.md) |
| S03 | Task detail | ✅ (side sheet / full) | ✅ | ✅ | [S03](screens/S03-task-detail.md) |
| S04 | Run (live) | ✅ incl. terminal | ✅ no terminal | ✅ | [S04](screens/S04-run.md) |
| S05 | Approval | ✅ (panel + modal) | ✅ | ✅ sheet + Face ID | [S05](screens/S05-approval.md) |
| S06 | Notifications / Inbox | ✅ panel | ✅ | ✅ tab | [S06](screens/S06-notifications.md) |
| S07 | Agents & runners | ✅ | ✅ | ✅ | [S07](screens/S07-agents.md) |
| S08 | Usage & credits | ✅ | ✅ | ✅ | [S08](screens/S08-usage.md) |
| S09 | Settings & policies | ✅ | ✅ | subset | [S09](screens/S09-settings.md) |
| S10 | Command palette ⌘K | ✅ | ✅ | — (search) | [S10](screens/S10-command-palette.md) |
| S11 | Plan proposal review | ✅ | ✅ | ✅ (read + accept) | [S11](screens/S11-plan-proposal.md) |
| S12 | First run & sign-in | ✅ | ✅ (sign-in) | ✅ (pairing) | [S12](screens/S12-onboarding.md) |
| S13 | iOS system surfaces | — | — | Live Activity, widgets, push | [S13](screens/S13-ios-system.md) |
| S14 | Workspace overview (checklist → dashboard) | ✅ | ✅ | ✅ (read + pair) | [S14](screens/S14-workspace-overview.md) |
| S15 | New project wizard | ✅ | ✅ | — | [S15](screens/S15-new-project.md) |
| S16 | Diwan Assistant | ✅ panel | ✅ | ✅ full screen | [S16](screens/S16-assistant.md) |
| S17 | Languages & text (planned) | ✅ | ✅ | subset | [S17](screens/S17-languages.md) |
| S18 | Library (planned) | ✅ | not specified | not specified | [S18](screens/S18-library.md) |
| S19 | Project security (planned) | ✅ | not specified | not specified | [S19](screens/S19-project-security.md) |
| S20 | Automations (planned) | ✅ | not specified | not specified | [S20](screens/S20-automations.md) |
| S21 | Specifications (planned) | ✅ | not specified | not specified | [S21](screens/S21-specifications.md) |
| S22 | Operations (planned) | ✅ | not specified | not specified | [S22](screens/S22-operations.md) |
| S23 | Agent performance (planned) | ✅ | not specified | not specified | [S23](screens/S23-agent-performance.md) |
| S24 | Discussion (planned; a tab) | ✅ | not specified | not specified | [S24](screens/S24-discussion.md) |
| S25 | Terminal (planned; a panel) | ✅ | — | — | [S25](screens/S25-terminal.md) |

## 4. Key flows (design these as prototypes)

### F0 · First run
A1 language → A2 this Mac → B1 owner account + Touch ID → B2 about you → B3 workspace *Home* (Balanced) → S14 checklist → C1 scan finds Claude Code signed in → **Assistant wakes up** → C3/C4 (connect GitHub) → C5 "Create a private GitHub project called Ajrly, Next.js" said to the Assistant → S15 filled → D7 review → Create → provisioning ✓ → Board "Describe what you want to build first". Full rules: [17](17-first-run-and-project-lifecycle.md).

### F7 · Ask Diwan
⌘J → "Why is AJR-142 blocked?" → answer with source chips → "Give it to Codex" → confirmation card → Confirm → task reassigned; later "answered by Codex · Claude back at 14:00" when Claude is cooling.

### F1 · From idea to running tasks
⌘K *Plan a feature…* (the palette's new-item action for features) → write the feature → **Plan this** → S11 proposal (six tasks with dependencies and criteria; five meet the Definition of Ready) → *Accept all* → five items in Ready, one in Backlog → dispatcher starts the 2 with no dependencies → Home shows them under *Running now*.

### F2 · Agent asks a question (away from desk)
Push "Builder asks: soft-delete or hard-delete?" → long-press → reply "Soft delete" → run resumes → Inbox item marked answered on all devices (open Diwan: the item says it was answered from the notification, and the run's timeline shows the answer).

### F3 · Approve a merge from the phone
Push "Approve: merge PR #48 into main" → tap → S05 sheet (evidence: CI ✓, review ✓, 5/5 criteria, +184 −32, $1.84) → Approve → Face ID → "Merged" toast → task moves to Done.

### F4 · Provider limit and handoff
Info notification "Claude limit reached — Codex took over AJR-142" → task card shows agent chip change and handoff marker → Usage shows Claude *Cooling until 14:00* → at 14:00 account returns to Active.

### F5 · Tighten autonomy
Settings → Policies → `deps.add` → change Ask→Auto for project *Diwan* only → Explain shows effective value and scope → audit entry → (optional) `policy test` preview before saving.

### F6 · Pause everything
Top-bar **Pause** (or iOS widget) → confirm → all runs pause within 10 s → amber banner on every client → **Resume**.

## 5. Universal states every screen must design

Loading (skeleton, not spinner) · Empty (teaching) · Error (what happened + retry) · Offline (last synced time) · Paused (amber banner) · Arabic RTL · Dark mode · Compact density (desktop).

## Expanded project workspace

Provide project navigation for work, agent sessions, QA, execution environments, delivery/release stages, architecture, databases, files/artifacts and integrations. Preserve attention-first Home/Run flows and the simple direct-agent entry path. New domains share typed server actions and the existing client security boundary.

Each surface needs loading/empty/partial/offline/permission-denied/unsupported/stale/conflict/recovery states, accessible keyboard navigation and native EN/AR copy in light/dark. Architecture/source links open exact revisions; a test report states missing platforms. Live environment observation and exclusive takeover are separate controls. Connector setup previews mappings, writes and cutover before execution.

Before implementation, extend the relevant screen spec or allocate a new unused screen ID. Existing Home/Run routes and Figma frames do not establish implementation of these surfaces. Tasks DIW-706/713/716/721–725/729/731/734–738/743 own the affected views.

</details>

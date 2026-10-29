# 10 · UX & information architecture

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
│ ⚙ Settings   │                                          │ FYI            │
│ ──────────── │                                          │                │
│ WORK         │                                          │                │
│  ■ Ajrly  •2 │                                          │                │
│  ■ ISKAN     │                                          │                │
│ HOME         │                                          │                │
│  ■ Diwan  •1 │                                          │                │
│ ──────────── │                                          │                │
│ Runners ●●○  │                                          │                │
└──────────────┴──────────────────────────────────────────┴────────────────┘
```

- **Five top-level views only**: Home, Board, Agents, Usage, Settings. Inbox lives in the right panel (desktop/web) and as a tab on iOS.
- Sidebar lists workspaces → projects with running-count dots; selecting a project scopes Board/Agents/Usage.
- In Arabic the whole frame mirrors: sidebar on the right, panel on the left.

### iOS (tab bar)

`Home · Inbox · Board · Agents · Settings` — Usage lives inside Agents; Inbox tab carries the Needs-you count badge.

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
| S12 | Onboarding & pairing | ✅ | ✅ | ✅ | [S12](screens/S12-onboarding.md) |
| S13 | iOS system surfaces | — | — | Live Activity, widgets, push | [S13](screens/S13-ios-system.md) |

## 4. Key flows (design these as prototypes)

### F1 · From idea to running tasks
⌘K "New item" → write feature → **Plan this** → S11 proposal (5 tasks, deps, criteria) → *Accept all* → items in Ready → dispatcher starts 2 runs → Home shows them under *Running now*.

### F2 · Agent asks a question (away from desk)
Push "Builder asks: soft-delete or hard-delete?" → long-press → reply "Soft delete" → run resumes → Inbox item marked answered on all devices.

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

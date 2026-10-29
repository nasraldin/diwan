# S14 · Workspace overview · نظرة عامة على مساحة العمل

**Purpose:** the home of a workspace. During setup it hosts the **setup checklist**; afterwards it is the workspace dashboard. Spec of the checklist logic: [17 §5](../17-first-run-and-project-lifecycle.md).

## Layout — setup state (desktop)

```
Sidebar (workspace selected) │ Header: "Good afternoon, Nasr. Let's get Home ready."   [Ask Diwan ✦]
                             │ Progress: ▓▓░░░░ 2 of 6 · "About 10 minutes left"
                             │ ┌ C1 This machine ✓ ─ Claude Code ✓ Codex ✓ Git ✓ · ~/Diwan [Change] ┐
                             │ ├ C2 Machines ─ This Mac ✓ · [+ Add machine]                          ┤
                             │ ├ C3 Agent accounts ─ [+ Add account]          (expanded, active)      ┤
                             │ ├ C4 Code hosts ─ [GitHub] [GitLab] [Local only]                     ┤
                             │ ├ C5 First project ─ locked: "Connect a code host first"             ┤
                             │ └ C6 Take Diwan with you (optional) ─ [Pair iPhone] [Telegram]       ┘
                             │ Right column: "What is a workspace?" help card · folder layout preview
                             └ Assistant panel (slides in after C1 when an agent is usable)
```

## Checklist item anatomy
Row: status icon (pending / active / done ✓ / skipped / locked 🔒) · title · one-line summary of current state · primary action · "Skip" (optional items) · expand chevron. Expanded body contains the item's form inline (no modal), with its own Save.

| Item | Inline content |
|---|---|
| C1 | Tool scan table (tool, version, signed-in state, action), **Home folder** path picker with tree preview, "Re-scan" |
| C2 | Machines list (name, OS, online, adapters), **Add machine** → modal with install command + one-time token countdown (15:00) |
| C3 | Accounts list; Add → provider picker → kind (subscription / API key) → secret field (stored in chosen machine's keychain) → Test |
| C4 | Host cards: GitHub (Connect → app install flow; shows connected account/orgs), GitLab (URL + token + Test; shows groups), Local only (toggle). **Workspace defaults**: host, owner/org/group, visibility, default branch |
| C5 | Button **Create project** → opens S15 |
| C6 | QR for iPhone pairing; Telegram link button |

## Assistant moment
After C1 completes with a signed-in agent: toast + panel slides in (S16) with greeting *"Hi Nasr, I'm your Diwan Assistant. Keep using the checklist, or just tell me what you want."* and 3 suggestion chips: "Create a project for me", "What does Balanced mean?", "Connect GitHub".
If no agent: a small card "Connect an agent account (C3) and I'll be able to help."

## Layout — dashboard state (after setup)
Header: workspace name, preset badge, Pause workspace · Row 1: Needs you (workspace-scoped) · Row 2: Running now · Row 3: **Projects** grid (Project card: name, key, host icon + repo, status counts, running agents, cost this month) + **New project** card · Row 4: Machines & accounts health strip. A "Setup complete ✓" chip links to the archived checklist.

## States
Locked item tooltip explains the prerequisite · host connection error with retry · machine offline · enrollment token expired → regenerate.

## iOS
Overview shows checklist read-only with deep links "Continue on your Mac" except C6 (pair this phone) and Telegram; dashboard state is the workspace view of Home.

## Arabic
Mirrored; paths, commands and tokens LTR in code blocks.

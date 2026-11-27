# S14 · Workspace overview · نظرة عامة على مساحة العمل

**Purpose:** the home of a workspace. During setup it hosts the **setup checklist**; afterwards it is the workspace dashboard. Spec of the checklist logic: [17 §5](../17-first-run-and-project-lifecycle.md).

## Layout — setup state (desktop)

```
Sidebar (workspace selected) │ Header: "Good afternoon, Nasr. Let's get Home ready."   [Ask Moca Studio ✦]
                             │ Progress: ▓▓░░░░ 2 of 6 · "About 10 minutes left"
                             │ ┌ C1 This machine ✓ ─ Claude Code ✓ Codex ✓ Git ✓ · ~/Moca Studio [Change] ┐
                             │ ├ C2 Machines ─ This Mac ✓ · [+ Add machine]                          ┤
                             │ ├ C3 Agent accounts ─ [+ Add account]          (expanded, active)      ┤
                             │ ├ C4 Code hosts ─ [GitHub] [GitLab] [Local only]                     ┤
                             │ ├ C5 First project ─ locked: "Connect a code host first"             ┤
                             │ └ C6 Take Moca Studio with you (optional) ─ [Pair iPhone] [Telegram]       ┘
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
After C1 completes with a signed-in agent: toast + panel slides in (S16) with greeting *"Hi Nasr, I'm your Moca Studio Assistant. Keep using the checklist, or just tell me what you want."* and 3 suggestion chips: "Create a project for me", "What does Balanced mean?", "Connect GitHub".
If no agent: a small card "Connect an agent account (C3) and I'll be able to help."

## Layout — dashboard state (after setup)
Header: workspace name, preset badge, Pause workspace · Row 1: Needs you (workspace-scoped) · Row 2: Running now · Row 3: **Projects** grid (Project card: name, key, host icon + repo, status counts, running agents, cost this month) + **New project** card · Row 4: Machines & accounts health strip. A "Setup complete ✓" chip links to the archived checklist.

## States
Locked item tooltip explains the prerequisite · host connection error with retry · machine offline · enrollment token expired → regenerate.

## iOS
Overview shows checklist read-only with deep links "Continue on your Mac" except C6 (pair this phone) and Telegram; dashboard state is the workspace view of Home.

## iPad
Design (Figma — iOS & iPadOS › 12 · iPad · First run & overview), section `58:3128`, landscape and portrait in the four variants: Still setting up (read only; *Pair your iPad* acts here) · Dashboard after setup (Needs you, Running now, Projects, Machines & accounts) · Nothing needs you. [DIW-013 evidence](../design-evidence/DIW-013/README.md).

## Arabic
Mirrored; paths, commands and tokens LTR in code blocks.

## Design (Figma — Desktop App › 00b · Workspace overview (S14))
Built from the published library in the app shell: a glass sidebar (workspace switcher, navigation, projects, machines), a toolbar (breadcrumb, ⌘K search, Pause all, Ask Moca Studio), opaque content and an optional trailing panel. Every row ships in **EN·Light · EN·Dark · AR·Light · AR·Dark**.

| Section | Node | Rows |
|---|---|---|
| Setup checklist | `66:2718` | C1 This machine (tool scan + Moca Studio folder) · C1 done → Assistant joins (C2 Machines, toast, Assistant panel with suggestions) |
| Setup states | `67:1882` | C2 Add machine (install command + one-time code) · C2 code expired · C2 machine offline · C3 Agent accounts · C4 Code hosts · C4 host connection error · C5 First project unlocked · Locked item with tooltip |
| Dashboard | `69:9127` | After setup (Needs you → Running now → Since you last looked → Projects → Machines & accounts) · Nothing needs you (calm) |

Decisions:
- Only the active checklist item has a primary action. Pending items show nothing actionable, and optional items show Skip.
- When the active item would sit below the fold, the frame shows the scrolled state, with content passing under a scroll-edge backing below the toolbar.
- The modal for adding a machine sits on a translucent ink scrim. The dialog is opaque, because glass is only for controls.


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the dashboard grows up to the 1280 px reading width.

**Flow states (DIW-012):** Desktop App › 00b, section *S14 · Flow states (DIW-012)*: C5 with the request made to the Assistant and the filled draft (F0, `386:15289`). Every row is in EN·Light · EN·Dark · AR·Light · AR·Dark; prototypes: [DIW-012 evidence](../design-evidence/DIW-012/README.md).

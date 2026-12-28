# S14 · Workspace overview · نظرة عامة على مساحة العمل

**[Target supervision behavior](../diwan/continuity.md).** Show authorized project rollups, resource contention and substitutes without leaking another project’s private details.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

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

## Implementation (DIW-112)
Desktop: `apps/desktop/src/renderer/screens/{overview,overview-setup,setup-checklist,add-machine-dialog}.ts(x)`, with *Setup Progress*, *Checklist Item*, *Help Card* and *Tree Row* from `@diwan/ui`.

- **Done comes from data, not from a stored tick** ([17 §5](../17-first-run-and-project-lifecycle.md)), so progress survives a restart by itself. C1 is done once a runner has scanned its tools (this Mac first); C2 once a machine is enrolled; C3 once an agent account is active. The node adds an account for each signed-in command line tool it finds and sends `provider_account.updated`. The first tool scan unlocks C2 and C3. The open item is the first one still to do. If the machine or account list fails to load, Overview offers *Try again*.
- **Setup is complete when every item that can be done is done**, which today is C1–C3. Overview then shows the dashboard, with a *Setup complete* chip that reopens the checklist. The time left is two minutes for each remaining step that can be done. While setting up, the sidebar shows *Setting up · N of 6* under the workspace name.
- **C1** shows the tools the runner found, with their state, and its folder. With no runner on this Mac, *Set up this Mac* picks the runner folder (`~/Diwan` by default) and starts the runner, as on Start a run. On another server, it offers *Add a machine*.
- **C2** lists machines with their state and last seen, warns when one is offline, and on a server opens *Add a machine*: a one-time code from `createRunnerEnrollment`, the `appnode runner enroll` command with both copyable, the countdown, *Get a new code* once it expires, and a confirmation when the new machine joins. The node on this Mac accepts connections from this Mac only, so there the button is locked with that reason.
- **C3** lists accounts with their state. *Add an API key* is locked until the node can store one.
- **C4–C6 are locked**, with a *Why?* tooltip naming what is missing: code hosts (DIW-201–204), creating a project, which needs a code host (S15), and mobile pairing (iOS). The *New project* card on the dashboard is locked the same way.

Differences from Figma, on purpose: the folder is the runner's folder, and C1 has no *Choose…* or *Re-scan*, because the node has no call to change the folder or rescan on request (the folder is chosen when the runner starts). C1 says *Continue* rather than *Save and continue*, because nothing is saved there. C2 has no per-workspace assignment toggles, because the runner's workspaces are not reported yet. There is no Assistant moment and no *Learn more* link, because neither has a destination yet. The enrolment command uses `appnode`, with no install script. The System › Machines tab still shows its own enrolment code, not this dialog.

## States
Locked item tooltip explains the prerequisite · host connection error with retry · machine offline · enrollment token expired → regenerate.

## iOS
Overview shows checklist read-only with deep links "Continue on your Mac" except C6 (pair this phone) and Telegram; dashboard state is the workspace view of Home.

## iPad
Design (Figma — iOS & iPadOS › 12 · iPad · First run & overview), section `58:3128`, landscape and portrait in the four variants: Still setting up (read only; *Pair your iPad* acts here) · Dashboard after setup (Needs you, Running now, Projects, Machines & accounts) · Nothing needs you. [DIW-013 evidence](../design-evidence/DIW-013/README.md).

## Arabic
Mirrored; paths, commands and tokens LTR in code blocks.

## Design (Figma — Desktop App › 00b · Workspace overview (S14))
Built from the published library in the app shell: a glass sidebar (workspace switcher, navigation, projects, machines), a toolbar (breadcrumb, ⌘K search, Pause all, Ask Diwan), opaque content and an optional trailing panel. Every row ships in **EN·Light · EN·Dark · AR·Light · AR·Dark**.

| Section | Node | Rows |
|---|---|---|
| Setup checklist | `66:2718` | C1 This machine (tool scan + Diwan folder) · C1 done → Assistant joins (C2 Machines, toast, Assistant panel with suggestions) |
| Setup states | `67:1882` | C2 Add machine (install command + one-time code) · C2 code expired · C2 machine offline · C3 Agent accounts · C4 Code hosts · C4 host connection error · C5 First project unlocked · Locked item with tooltip |
| Dashboard | `69:9127` | After setup (Needs you → Running now → Since you last looked → Projects → Machines & accounts) · Nothing needs you (calm) |

Decisions:
- Only the active checklist item has a primary action. Pending items show nothing actionable, and optional items show Skip.
- When the active item would sit below the fold, the frame shows the scrolled state, with content passing under a scroll-edge backing below the toolbar.
- The modal for adding a machine sits on a translucent ink scrim. The dialog is opaque, because glass is only for controls.


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the dashboard grows up to the 1280 px reading width.

**Flow states (DIW-012):** Desktop App › 00b, section *S14 · Flow states (DIW-012)*: C5 with the request made to the Assistant and the filled draft (F0, `386:15289`). Every row is in EN·Light · EN·Dark · AR·Light · AR·Dark; prototypes: [DIW-012 evidence](../design-evidence/DIW-012/README.md).

## Desktop UI on this branch

The workspace setup design preview starts with the machine scan and projects folder. It includes an enrolment dialog with a waiting and expired example, a separate offline machine, agent account controls, and code-host selection and retry. The Assistant opens alongside the checklist after the first step, greets the owner and offers setup suggestions above its composer. The preview uses the selected workspace’s name when one is available. Create project starts the New project wizard, while the Assistant opens its sample draft directly in Review. Closing the wizard returns to the same checklist and conversation. The dashboard shows sample projects, running work, accounts and machines, with a separate all-clear state.

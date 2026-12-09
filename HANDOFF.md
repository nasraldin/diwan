# Handoff — Design System & Desktop UI (`feat/design-system-and-desktop-ui`)

## Desktop workflow navigation (DIW-111, 9 December 2026)

- The audited workflows have 49 product routes. Find them in the related desktop areas, from direct actions such as Board’s **Plan a feature** and Settings’ **Languages & text**, or by searching the command palette. Cover and Explorations are available under **Design references**. [Entry points and frame inventory](docs/design/desktop-frame-audit.md#regular-desktop-entry-points)
- New Project passes the wizard’s draft into provisioning and returns to Review with the draft intact. A local draft shows folder linking, with progress, failure, retry, and ready in the walkthrough. Settings and System open the requested section.
- Example actions stay in the renderer. The tray design is available in System as menu bar controls. Native tray registration and backend integration remain separate work.
- Reviewed all 49 routes in English and Arabic in both themes at 1440 × 900 and 1000 × 760 using sample preload data. The same combinations covered regular entry points for Board, Settings, Assistant, Inbox, System, the command palette, and the project wizard. No new tests or desktop e2e.

## Frame audit, 9 December 2026

- Compared all 356 previously unchecked entries against Figma. Grouped screen states were opened in English and Arabic in both themes, and standalone theme trials used the palette and direction specified by their source frames. The batch covers Workspace Overview, New Project, Home, Assistant, Usage and Activity, Board, Approval, Inbox with its sidebar collapsed, the Command Palette, Plan, and the app-level Workspaces, Machines and Usage views, the Lifecycle page, the inline Run Files thread, System Status and Members, Languages & Text, and the Cover and onboarding exploration references, System Controls, Agents, Run, the Terminal panel, first run and sign-in, and full-page Settings. No entries remain with a route-only review status. [Frame audit](docs/design/desktop-frame-audit.md)
- Workspace sample data now shows the installation summaries and tables. Home previews use the shared run rows and compact attention cards, and the Command Palette passes a query to the Assistant composer. Plan includes its graph skeleton and distinguishes tasks ready for the Board from those eligible for immediate dispatch.
- The full-page Settings preview covers all 15 early policy and settings entries, including scope inheritance, Auto confirmation, the explanation sheet, notification channels, the registry, device revocation and activity. The layout and actions were checked at 1440 × 900 and 1000 × 760 in English and Arabic in both themes.
- Rechecked 23 Settings dialog entries in both languages and themes at 1440 × 900 and 1000 × 760. The batch covers search, the three Appearance layouts, policy, notification routing, agent defaults, shortcut capture, Assistant, Notch, preview features, security, devices, storage and erase confirmation.
- The Extensions, Terminal and theme editor pass covers 18 additional entries. Verified the cached catalogue, pinned reviews, connection and update states, new skill fields, the three open terminal menus and font refusal, and the dark palette, colour editing, theme actions and custom accent at both widths in both languages and themes.
- Compared the 21 standalone theme trials at both widths using each frame’s specified palette and direction. The Home provider meter now uses the accent, and completed Run criteria use the remapped status colour.
- The final 17 flow entries cover the first-run conversation, the workspace checklist and its Assistant handoff, Home, and the initial Command Palette. The comparisons use sample renderer data and native prompts represented by the app’s preview states.
- The Board comparison covers nine states, including the column loading skeletons, blocked drag feedback, sortable list, and the collapsed sidebar. An additional Task Detail comparison checked its open action from the Board.
- Workspace Overview now starts from C1 and has sample enrolment, agent account and code-host states. The project wizard opens over the checklist and preserves the Assistant draft conversation on close. Normal and calm dashboards share the run and project summaries.
- Lifecycle previews keep Project or Agents navigation above their content and open their own empty states. They show finding evidence and the held gate, saved schedule and event settings, coverage links, the ordered rollback steps, an agent comparison, and inline discussion.
- System Status previews use the shared app-level sidebar, process table, startup steps and confirmations. Members uses the installation table, full-page details, invitation and last-Owner dialogs, and the branded sign-in screen. The tray is an in-app representation.
- System Controls has inline process and module details, safety confirmations, capacity and licence review, and the four-step module install preview. All 26 source entries were opened at both window sizes.
- New Project previews now start at D1 or open the seeded Review, preserve a kept draft when reopened, and show the command, account and machine controls in their respective steps. The flow covers running, repository-name conflict, retry and Ready.
- The Assistant docks beside the Home preview or opens a full conversation. It shows linked answers, an action confirmation, sample account setup, task context, composer selections, attachments, Connections, and the voice examples.
- Usage has five summary metrics, stacked daily costs, account limits, a project breakdown and the daily budget prompt. Activity shows a year of example data and handles empty, loading and error states independently in its chart.
- Run now shows the timeline and durations, terminal takeover dialog, file diff and line discussion, and the handoff and failure states. The Terminal preview docks below the Board or Run and supports resize, expansion, connection states and simulated actions.
- `pnpm verify` passed with 53 successful workspace tasks. Desktop renderer comparisons used sample preload data. Diwan Dev reloaded to the lock screen on this Mac. No new tests or desktop e2e.

## Desktop frame follow-up (8 December 2026)

- Reviewed the Figma page inventory and added a [frame audit](docs/design/desktop-frame-audit.md) with 24 pages, 1,801 frame entries and the corresponding preview entry points. The audit identifies verified interactions and open fidelity gaps by source node.
- Expanded S03 Task Detail and S04 Run Detail, S06 Inbox, S07 Agents, S08 Usage activity, S09 Settings, S10 Command Palette, S14/S15 workspace and project setup, S16 Assistant, S18 Library, S25 Side Workspace, and S27 service setup. The F0, F1 and F7 preview paths show their sample UI transitions. The existing backend responsibilities and contracts are unchanged.
- Browser review rendered all 34 preview routes in EN light/dark and AR light/dark at 1440 × 900 and 1000 × 760. All 48 Task Detail variants rendered at 1440 × 900 with a 640 px sheet. Browser checks also exercised the F0, F1 and F7 sample journeys, representative first-run states and sign-in with simulated desktop calls. Selected interactions in Task, Run, Inbox, Usage, Library, Assistant, Terminal, Agents, Settings, the palette, project setup and service setup were exercised with sample preload data in EN light and AR dark. No new tests or desktop e2e. Existing catalog fixtures were regenerated for the added messages.
- Preview examples use session-local state. Usage has a shared data source for its visualization and table. Library's checkout uses a reconstructed example and the run export viewer presents plain text. The tray uses an in-app representation. The remaining individual visual comparisons and native first-run states remain open in the frame audit.

## Desktop Figma implementation pass (8 December 2026)

Scope from the owner: implement the Desktop App designs as UI on this branch, with backend work and new tests or VM e2e deferred. The Figma MCP inventory found 24 pages, including 19 product pages and 1,781 frames at the two desktop widths. The count includes language, theme, navigation and prototype variants. [Figma file](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU)

### Implemented in this pass

- **S15 / DIW-205:** the `#/projects/new` route opens a 960 × 820 wizard over Overview. New, Import and Local folder can enter Basics, choose where the code lives, fill Context and Agents & limits, and reach Review. Import and Local skip Starting point. Review can open an earlier step. Closing a changed draft asks whether to keep it, and reopening keeps its values and current step while the same workspace remains selected. Workspace creation is available in System and Start a run in Home. The wizard makes no backend writes.
- **S10:** Figma-style active row and keyboard hints, suggestions from runs needing attention, exact task-key lookup, and a selectable Assistant row for any nonempty query. Enter on the row or Command-Enter prefills the existing composer in S16. Query handoff does not submit it. Existing pause confirmation is available through the palette.
- **S06 / DIW-302:** Needs you, Updates and Info tabs, per-tab empty states, real update threads, offline status and session-local read markers in the shared Inbox panel. Selecting a notification opens its run.
- **Evidence:** browser renderer preview at 1440 × 900 using an isolated preload substitute for the calls already used by the shell. S15 New, Import and Local all reached Review with creation disabled and reopened at Review in EN light/dark and AR light/dark. S10 exact-key lookup and the unmatched-query handoff, and S06 offline, thread expansion and empty Info were checked in EN light and AR dark. No new tests or VM e2e run. The repository-wide `pnpm verify` stops at a pre-existing Prettier error in `apps/desktop/src/renderer/sign-in.tsx`, reproduced against `HEAD`.
- **Decisions:** the wizard uses an entered repository URL until host search is available. Drafts are kept in memory, scoped to the active workspace. No success or failure of a backend action is simulated in the product. The catalog fixture was regenerated with the existing formatter script.

### Current Figma coverage

Open **Desktop design previews** from the command palette. The routes render native desktop UI with examples for features awaiting node support. Preview changes are session-local. Regular routes still use the existing node APIs.

| Figma page | Sections | UI on this branch |
|---|---|---|
| `6:2` First run and sign-in | S12 | Existing guided, step-by-step and sign-in screens. Startup now shows reported stages and service states. |
| `6:3` Workspace overview | S14 | Live checklist and dashboard, plus code-host selection and failure examples. |
| `1:3` Home | S01 | Live dashboard and an example with inline answer, approval, digest, pause, offline and all-clear states. |
| `6:4` New project | S15 | D1–D7 and Keep draft in the live wizard. Review opens running, failed, retry and ready provisioning examples that lead to the Plan and Board previews. |
| `1:4` Board | S02 | Live run-backed Board plus example columns, list, filter, add, drag, task sheet, loading, empty and paused states. |
| `1:5` Task detail | S03 | Live run-backed details plus example Overview, Diff, Runs, Activity and Discussion. |
| `119:51013` Plan proposal | S11 | Dependency graph, list, inline task edits, accept, remove, replan and discard. |
| `94:2` Approval | S05 | Evidence, diff, approve, deny, rule draft, decided and expired examples. |
| `1:6` Agents and Runs | S04, S07, S25 | Live lists, runs and Side Workspace plus sample run tabs, profile/account flows and terminal states. |
| `1:7` Usage and Credits | S08, S18 | Live usage and artifact list plus sample period and chart states, budgets, activity, library filters and document viewer. |
| `1:8` Settings and Policies | S09 and theme trials | Live device preferences and search with focus on matching controls. Examples for approvals, notifications, channels, agent defaults, extensions and privacy. |
| `162:2` Languages and text | S17 | Language preferences plus example catalog editor, add-language wizard, validation, comparison, publish and history. |
| `1:9` Notifications | S06 | Live run-derived tabs and threads plus examples for replies, delivery, quiet hours and offline. |
| `1:10` Command palette | S10 | Exact task-key lookup, typo suggestions, Ask handoff and a Plan a feature form that opens drafting and review. |
| `6:5` Assistant | S16 | Live local summaries plus sample replies, references, composer controls and confirmation states. |
| `245:470` Lifecycle | S19–S24 | Security, Automations, Specifications, Operations, Agent Performance and Discussion previews. |
| `829:71` System | S26 | Live app-level tabs plus sample process actions, resource sizing, licence entry, and module review, update and refusal. Missing runtime metrics stay marked unavailable. |
| `839:71` System status and members | S27 | Real startup/unreachable presentation plus example system controls, member states, invitations, member details, last-owner guard and member sign-in. |
| `853:10781` App level | S28 | Separate app-level Workspaces, System, Members, Machines, Usage and Settings navigation, with empty and pause, machine enrolment and workspace-limit examples. |
| `0:1`, `1:12`, `1:13` and separators | Cover, prototype flows, explorations and two empty separators | The cover and four historical onboarding explorations have native previews. The plan prototype links feature entry, drafting, review and the accepted Board. |

Browser review rendered 29 design routes and seven normal routes in EN light and AR dark with example preload data. It exercised submission and acceptance of a plan, Inbox replies, profile edits, budget warnings, Assistant references, module refusal and approval, resource limits, app-wide limits and member sign-in. `pnpm verify` passed with 53 successful workspace tasks. No new tests or desktop VM e2e were run for this UI-only pass. User-guide text is updated and its VM screenshots still need refresh.

At the end of the 8 December pass, remaining fidelity work included remaining first-run variants, additional S09 policy and theme variants, remaining project repository discovery states, protected palette action variants and higher-fidelity media/export viewer states, and the native operating-system tray integration. Runtime-backed operations for the example screens are deferred.

## Multiline desktop fields (8 December 2026)

- New Project, Start a run and the desktop preview forms use the shared Textarea with the same field styling as Text Field. The rich Assistant composer uses its own glass surface and fits its text input within it.
- Browser measurements reproduced a 26 px overflow on the trailing edge of Basics before the fix. Afterward, the Description edges matched the adjacent input grid at 1280 px in English light and 1000 px in Arabic dark. The remaining multiline fields and the Assistant composer were checked at both sizes.

## Page width after the desktop preview pass (8 December 2026)

- Applied the full-width layout from `21408e47` to the design preview and System and app-level pages. Their page grids fill the space beside either sidebar and shrink when the Side Workspace is docked.
- Browser checks covered all 29 previews, their index and six app-level routes at 1920 px in English and 2200 px in Arabic. Narrow windows, the side dock and the System tabs also stayed within the available width. Desktop build and governance checks passed.

## Done
- **Central Design Tokens (`@diwan/tokens`, `DIW-943`)**:
  - Updated Figma variable export (`packages/tokens/figma/variables.json`, 7 collections / 357 variables: `Primitives`, `Accent`, `Color`, `Dimension`, `Language`, `Font options`, `Brand`) with `Readex Pro` (`font/sans`) and `IBM Plex Mono` (`font/mono`).
  - Rebuilt CSS (`tokens.css` with 8 colour modes across light/dark, colour-vision deficiency modes, high contrast, 6 accent palettes, and `:lang(ar)` typography rules), TypeScript (`resolveColor`, `cssVar`, full token maps), and Swift (`Tokens.swift`).
  - Updated unit & Swift tests (`packages/tokens/src/*.test.ts`, `packages/tokens/swift/Tests/DesignTokensTests/TokensTests.swift`).
- **Central UI Library (`@diwan/ui`)**:
  - Removed all `Geist` / `Geist Mono` font dependencies (`pnpm-workspace.yaml`, `packages/ui/package.json`), bundled the open-licence Figma font options via `@fontsource*` (`Readex Pro`, `Google Sans`, `Google Sans Flex`, `Rubik`, `Tajawal`, `Noto Sans Arabic`, `Zain`, `Roboto`, `Open Sans`, `Inter`, `Arimo`, `Noto Sans`, `Raleway`, `IBM Plex Mono`, `JetBrains Mono`, `Source Code Pro`, `Fira Code`, `Cascadia Mono`, `Momo Signature`; all SIL `OFL-1.1`, credited in `NOTICE`), and added Nerd Font stacks with bundled fallbacks in `@diwan/tokens` for all 11 terminal presets.
  - Implemented Figma CSS & React components across `fonts.css`, `effects.css`, `base.css`, `icons.ts`, `brand-mark.tsx`, `window-controls.tsx`, `window-backdrop.tsx`, `kbd.tsx`, `primitives.tsx`, `shells.tsx`, `side-workspace.tsx`, `composer-controls.tsx`, `appearance.tsx`, `command-palette.tsx`, `menus.tsx`, `charts.tsx`, `product-cards.tsx`, `work-patterns.tsx`, `form-patterns.tsx`, and `pattern-cards.tsx` using logical CSS properties and theme tokens only.
  - Added `packages/ui/src/design-system.test.tsx`.
- **i18n (`@diwan/i18n`)**:
  - Added 285 EN + Modern Standard Arabic UI keys (`packages/i18n/src/locales/{en,ar}.json`), argument samples and Arabic glossary forms (`packages/i18n/src/context.json`), and regenerated `packages/i18n/fixtures/icu-format.json`. Renamed UI-only settings keys under `prefs.*` to keep `settings.*` strictly bound to `@diwan/contracts`.
- **Desktop App (`apps/desktop`)**:
  - Added persistent `UiPreferences` schema/IPC (`theme`, `accent`, `colorVision`, `highContrast`, `backdrop`, `backdropImage`, `toolbarLabels`, `character`, `terminalFontSize`, `fontUiEn`, `fontUiAr`, `fontCode`, `fontTerminal`) and window controls / image picker IPC (`apps/desktop/src/main/*`).
  - Implemented `AppShell` (`app-shell.tsx`, `shell-context.tsx`, `side-panels.tsx`) with `WindowBackdrop`, `WindowControls`, `WorkspaceSwitcher`, `MachinesMenu`, `AccountMenu`, toolbar quick actions, `CommandPalette` (`⌘K`), `PauseButton` (`⌘⇧P`), Inbox (`S06`), local-node Assistant (`S16`), and Docked Side Workspace (`S25`).
  - Implemented live-API screens: `home.tsx` (`S01`), `board.tsx` (`S02` + `S03`), `run-view.tsx` (`S04`), `agents.tsx` (`S07`), `usage-view.tsx` (`S08`), `settings-modal.tsx` (`S09` + `S17`), `overview.tsx` (`S14`), `new-project.tsx` (`S15`), `library.tsx` (`S18`), `system.tsx` (`S26`–`S28`).

## Font system (finished 7 Dec 2026, after the previous agent stopped mid-task)
- Settings → Language: English font, Arabic font, code font; Settings → Terminal: terminal font. Stored per device in `UiPreferences` (`fontUiEn`, `fontUiAr`, `fontCode`, `fontTerminal`), applied as `data-font-*` on the root element; `tokens.css` maps each to `--ds-font-default-<role>`, which `--ds-font-sans` / `--ds-font-mono` start with.
- Owner decisions (7 Dec 2026): the terminal default is **CaskaydiaCove Nerd Font** as `docs/platform/terminal.md` says (changed `default/terminal` in `packages/tokens/figma/variables.json`; the Figma library now aliases it to `terminal/caskaydia-cove` and its Brand · Fonts, Typography and font-picker pages say so; the owner must publish the library). **Ubuntu is dropped** (UFL-1.0 is not on `config/license-allowlist.txt`); its Figma variable stays as design data but is not offered or bundled.
- Nerd Fonts are not bundled: the terminal uses the installed one, falling back to a bundled face. `TerminalView` waits for `document.fonts.load` before giving xterm.js a font (xterm.js measures its cell once).
- Evidence: `apps/desktop/src/main/preferences.test.ts` ("remembers the interface, code and terminal fonts…"), `packages/tokens/src/emit-css.test.ts` (role selectors), `packages/tokens/src/index.test.ts` (option counts). `pnpm verify` passed on Node 26.14.0. Not run: `pnpm e2e` (VM) — the Settings and terminal screenshots need refreshing.
- Docs updated: `docs/12 §3` (font options table), `docs/platform/terminal.md`, `docs/platform/settings.md`, `docs/platform/app-shells.md`, `docs/03`, `docs/13`, `docs/21`, `AGENTS.md` §7. Left as is: ADR-0007 (accepted, never edited), plans, `docs/22` and `docs/screens/S17` still name Geist (out of scope; record a task).
- DIW-943 is still `Proposed` in `docs/15`; set its status only with the e2e evidence.

## First run S12 against Figma page 6:2 (7 Dec 2026)
- Owner decisions: follow the Figma frames as approved; no e2e runs on this branch until all work is done; the language control is the globe Locale Menu; B3b modes are read-only and derived from the preset (`presetMode`); a new `ci.run` action (low risk, Auto); `deploy.production` stays Ask; the composer keeps "Type or pick an answer…"; attach, microphone and the toolbar *More* button stay out until something answers them; Step by step gets the B3b *Fine-tune* page.
- Built (commits `2221cb29` … `c5499ffb`): B3b lists (Conversation: *What agents do alone*; Step by step: *Building* / *Shipping* / *Protected · Locked in every preset*), the "So far" sidebar, the stacked logo with the wordmark (`LogoWordmark tone="auto"`), the composer's offline hint, `LocaleMenu` in `ToolbarControls`, Figma copy ("Set up the app", "Hi, I'm Robot." from `assistant.name`, "Opened by the assistant"), the Glow `WindowBackdrop` on every first-run and Sign in surface (geometry fixed to library 599:4622, RTL mirrored by logical insets; the old centred aurora SVGs are deleted).
- Fixed on the way: three cards had the glass control shadow instead of `--ds-ui-shadow-xs|sm|md`; Preset's Arabic plural forms are in `context.json` instead of an `unrelatedTerms` exemption.
- Differences from Figma kept on purpose (also in `docs/screens/S12-onboarding.md`): deploy is Ask (Figma Off); *Merge to main* shows its lock; no copy points to *Settings › Policies* (not built) — the Step by step footer says "You can change this later."; in Arabic the panel overline and B2's question use «المساعد» (glossary) where Figma says «التطبيق»; first run ignores the `toolbarLabels` icon-only preference.
- App icon and name: packaged builds take `brand/desktop/*` and the product name through electron-builder. `pnpm --filter @diwan/desktop start` on macOS runs `scripts/start.mjs`: a renamed, ad-hoc re-signed copy of Electron.app ("Diwan Dev", `<appId>.dev`, brand icon) in `node_modules/.cache/diwan-dev`, so the menu bar, Dock and About panel say Diwan Dev. A bare `electron .` still gets the Dock icon from `main.ts`. The re-signed copy may ask once for Keychain access to the existing "Diwan Dev Safe Storage" item.
- App menu (macOS): `src/main/app-menu.ts`, labels sent by the page (`renderer/app-menu.tsx`, `appMenu.*` keys); *Settings…* ⌘, is on only while a Settings modal is mounted (signed in). Checked live through the main-process inspector in English and Arabic while signed out; the signed-in click that opens Settings is covered by unit tests only.
- About box (macOS): custom window (`src/main/about-window.ts`, `about-info.ts`) matching a professional Electron About — bloom icon, name, version, relative build date, *Check for Updates…*, *Copy version info* (multi-line Version/Commit/Date/Electron/Chromium/Node/V8/OS), copyright. Menu order: About → Check for Updates… → Settings…. Updates show an honest “not available yet” notice (electron-updater is a later task). Theme follows the page (light/dark). Checked live in EN light and AR.
- Not covered by unit tests: opening the Locale Menu and its keyboard (no DOM test environment in the repo). `apps/desktop/e2e/first-run.e2e.test.ts` is updated for the globe menu, "What should the app call you?" and the B3b page (`s12-b3b-step` screenshots) but has **not run**; run `pnpm e2e` at the end and refresh the S12 screenshots.

## Workspace overview S14 against Figma page 6:3 (DIW-112, 7 Dec 2026)
- Owner decisions: stay on this branch; parts with no backend show Figma's locked state with a *Why?* tooltip naming what is missing, and no fake actions.
- Built (commits `db8ad7a7` … `242ae8bb`): `@diwan/ui` *Setup Progress*, *Checklist Item*, *Help Card*, static *Tree Row*; `screens/overview-setup.ts` (checklist from runners and accounts, no stored ticks), `setup-checklist.tsx`, `add-machine-dialog.tsx` (one-time code, `appnode runner enroll` command, countdown, expiry, joined), Overview switching between checklist and dashboard, the *Setup complete* chip, the locked *New project* card, and *Setting up · N of 6* in the sidebar. The shell now has `inventoryLoaded` and handles `provider_account.updated`.
- Also fixed: 14 shell strings that had never been added (`shell.pauseAll`, the pause/resume confirmation, `sideWorkspace.expand|collapse|dockSide|dockBottom`), commit `aad6798a`; the tree row overflowing its card.
- Deviations from Figma are listed in `docs/screens/S14-workspace-overview.md` › Implementation (DIW-112).
- Checked live (`APP_DATA_DIR=/private/tmp/diwan-s14b`, signed in, no runner): EN dark, AR dark, AR light. Not checked live: C1–C3 done states and the dashboard, because *Set up this Mac* opens the native folder picker. The unit tests cover them; the e2e run should too.
- Follow-ups to record as tasks: (1) the Go node stays *starting* when `APP_DATA_DIR` is under `/tmp`, because `/tmp` is a symlink to `/private/tmp` and the postmaster path check compares the two; (2) System › Machines should reuse `AddMachineDialog` instead of showing the bare code; (3) the Figma PathField has a folder icon inside the field, and ours does not.

## Home S01 against Figma page 1:3 / section `79:2` (7 Dec 2026)
- Same gap rule as S14: real data only; missing backends stay empty or locked with *Why?*.
- Built: always-on *Needs you* (waiting/failed *Task Card Compact*, or *All clear* + *Open board*), *Why?* for approvals/questions (DIW-403/216), *Since you last looked* from finished runs without claiming Manager (DIW-505), paused warning banner on `shell.globalPaused`, locked *Ready queue* under *Usage today* (DIW-209). i18n EN/AR + context samples.
- Checked live (`/private/tmp/diwan-s14b`, EN light): All clear + locked Ready queue. Not live: Needs-you cards, finished digest, paused banner with real paused runs.
- Deviations and remaining gaps: `docs/screens/S01-home.md` › Implementation (Home against Figma `79:2`).

## Desktop shell routing & Home layout (8 Dec 2026)
- **Page transitions:** `SignedInRoutes` mounts one `AppShell` for all hash routes; only `main` content is wrapped in `AnimatePresence` (`.dw-motion-page`). Breadcrumb/nav come from `shell/route-shell.ts` plus per-page `useRegisterShellChrome` (Run, Usage).
- **Home layout (S01):** `.dw-page` fills up to `layout/content-max`; `.dw-page__main` flex-grows from 760→928 when the sidebar collapses; page padding uses `layout/content-gutter` (16px).
- **Onboarding sidebar:** the “Setting up · N of 4” line no longer uses `AnimatePresence mode="wait"` beside the logo, so clicking the bloom does not leave an empty step label.
- **Command palette (⌘K):** `packages/ui/src/styles/command-palette.css` — cap dialog height, scroll only the results list; fixes double scrollbars and clipped footer hints.

## Sidebar flyout positioning (8 Dec 2026)
- **Bug:** Machines (and Account) glass menus sat in `.dw-app__sidebar-menus` with a coarse absolute offset (`100% + 10px` / bottom `12px`) plus extra CSS insets on `.dw-glass-menu` (`space-12` start, above the zero-height wrapper). Result: large horizontal gap and menus not vertically tied to their trigger rows.
- **Fix:** `computeSidebarMenuPosition` + `useSidebarMenuAnchor` in `packages/ui/src/menus.tsx` — `position: fixed` from the trigger’s `getBoundingClientRect`, end-side gap `--dw-menu-anchor-gap` (`space-6` / 6px), bottom-aligned to the trigger, viewport-clamped, RTL via `inset-inline-start`. Shared gap token also used by the workspace switcher dropdown. Removed the old sidebar-menus absolute offsets in `app.css`.
- **Menus fixed:** Machines, Account. **Audited:** Workspace switcher (already trigger-relative; gap unified to `--dw-menu-anchor-gap`). Projects collapsed flyout not built yet — no change.
- **Verify:** open Machines / Account in EN and AR; gap ~6px, bottoms align with the row; resize window. Unit: `packages/ui` design-system test for `computeSidebarMenuPosition`. Not committed.

## Ask / Inbox float over content (8 Dec 2026)
- **Root cause:** `data-side-panel="side"` was set whenever Ask/Inbox *or* Side Workspace opened, and CSS shrunk `.dw-app__page` (`inset-inline-end: 416px`), so Home reflowed into a narrow column.
- **Fix:** Ask/Inbox always overlay (`.dw-app__dock-side` + `overlay/scrim-subtle` scrim); only Side Workspace docked `side`/`bottom` still shrinks the page. Expand fills the content area over the page. Opening Ask/Inbox closes Side Workspace and vice versa.
- **Files:** `apps/desktop/src/renderer/shell/app-shell.tsx`, `shell-context.tsx`, `side-panels.tsx`, `app.css`. Not committed.

## Overlay exclusivity & Ask z-order (8 Dec 2026)
- **Bugs:** opening Ask / Inbox / Side Workspace did not reliably close the others (call-site-only exclusivity); with bottom Side Workspace open, Ask could paint under it (DOM order after workspace + weak z gap).
- **Fix:** exclusive setters in `shell-context.tsx` — `setSidePanel(non-null)` closes Side Workspace; `setSideWorkspaceOpen(true)` closes Ask/Inbox and clears expanded. Toolbar / ⌘J / palette Ask go through those setters. Ask/Inbox DOM mounts after Side Workspace; z-index: workspace 10–11, Ask scrim 24, Ask panel 25 (highest shell overlay; `<dialog>` palette/modals stay top-layer).
- **Files:** `shell-context.tsx`, `app-shell.tsx`, `side-panels.tsx`, `app.css`, this handoff. Not committed.

## System tab strip (8 Dec 2026)
- Removed the full-width underline under `Tabs` (`.dw-tabs__rule`) — pill selection is enough; the hairline looked wrong on System.
- Optional `icon` on `TabItem`; System tabs use Activity / Workspace / Laptop / User / Shield (aligned with shell and LicenceCard). Not committed.

## Overlay scrollbars (8 Dec 2026)
- **Bug:** Chromium’s default classic scrollbar painted an opaque light-grey track over the Motion/glass backdrop on `.dw-app__page` (and other overflow areas).
- **Fix:** Global overlay-style rules in `packages/ui/src/styles/base.css` — transparent track/corner, thin thumb via `--ds-icon-default` / `--ds-icon-hover` + `scrollbar-width` / `scrollbar-color`. Applies to shell, side panels, command palette, settings, etc. First-run `scrollbar-width: none` still wins where set. Not committed.

## Side Workspace topbar clip & end spacing (8 Dec 2026)
- **Bugs:** New tab pill and dock icon buttons looked cut off (flat bottoms + rectangular “ghost” behind the pill); bottom/full dock end gutter felt larger than the start side.
- **Root cause:** (1) Glass/Control shadows from the tab strip painted into the gap and were covered by the opaque `__body` surface — hard horizontal cut through the soft shadow read as flat button bottoms + a ghost rectangle. (2) `.dw-side-workspace__tabs { overflow-x: auto }` also forces vertical clipping. (3) Tab strip lacked Figma’s 2 px padding (`615:7524`). (4) Bottom dock was `312px` vs panel `320px`, and start inset used `--ds-app-start` (content-gutter) while the end used only window-inset.
- **Fix:** bar `padding: 2px`, `min-block-size`, `overflow: hidden` (clip shadows before `__body`); tabs scrollport +2 px pad; Workspace Tab `box-sizing: border-box`; Plus stays with tabs outside the scrollport (Figma order); bottom/full dock start = sidebar edge, height `320px`, page `inset-block-end` synced. Did not touch Ask/Inbox overlay z-index / exclusivity.
- **Files:** `packages/ui/src/styles/side-workspace.css`, `packages/ui/src/side-workspace.tsx`, `apps/desktop/src/renderer/app.css`. `@diwan/ui` typecheck + renderer `tsc` clean; desktop `main/session.ts` errors are unrelated. Not committed.
- **Verify:** open Side Workspace → bottom and side; New tab pill and end icons fully rounded, no ghost rect; start/end gutters even; dock toggle / expand still work.

## Appearance theme labels missing from catalogs (8 Dec 2026)
- Settings used `t(\`appearance.theme.${mode}\`)` for system/light/dark but those keys were absent, so the UI showed raw IDs. Added EN/AR strings and a catalog regression test. Scanned other dynamic `t(\`…\`)` families in the desktop renderer; no further missing keys.

## Toolbar Ask in icon-only mode (8 Dec 2026)
- Ask was a labeled glass capsule with `AssistantAvatar` nested inside (pill-in-pill). In `toolbarLabels: icon-only` it is a 36×36 circular glass control, the same size as Pause and Bell. The face is the current character (`CharacterMark`), not the bloom.

## Continue stays one screen; character faces in Settings (8 Dec 2026)
- Continue no longer opens the startup screen on the way to Home. The button stays loading on the lock screen until Home is ready.
- Appearance → Character lists each Notch face beside its name. The closed control shows the current face and name too. Checked live in Diwan Dev: Robot, Smiling robot, Monkey, Donkey, Omar, Mariam and Talin, with the check on Robot. The list opens upward when it would run off the window. Continue was not clicked on the real profile.

## Page fill on every screen, one control size (8 Dec 2026)
- Overview setup no longer stops at 720px: the checklist grows and the 320px rail sits at the end of the window. Usage tiles, project cards, agent cards and the library share the row instead of leaving empty tracks. With no accounts, the runs list uses the full width.
- Fields are 40px (the text field). Buttons, filter chips, health pills and checklist actions are 36px. Cards use the 16px radius.

## Page fill, Ask stays open, character faces (8 Dec 2026)
- Pages fill the area beside the sidebar. The 1280px cap was leaving a wide empty band on large windows. Home’s main column grows and the 320px rail sits at the end. Board, Overview, Agents, Library, System, Usage, Run and the new-project wizard do the same.
- Ask and Inbox no longer close when the page is clicked. Close is the panel’s close control, Escape, or opening the other overlay (Ask, Inbox and Side Workspace stay mutually exclusive).
- Skip setup (no password) does not show “No password was set…” or the session-ended confirmation line.
- Ask uses the graphite Notch Character MD artwork (Robot, Smiling robot, Monkey, Donkey, Omar, Mariam, Talin) from Diwan — Notch, not a drawn stand-in.

## Sidebar menus, layout switch, search scroll, Ask name (8 Dec 2026)
- Account and Machines menus open inside the sidebar (`placement="sidebar"`), above the row that opened them. The account card does not repeat the identity; the sidebar row stays visible under it. The card is opaque (`--ds-material-group`) so rows behind it do not show through.
- Conversation ↔ Step by step keeps one `GuidedWindow`. Only `.dw-guided-page` fades. Welcome and Skip still use the full-screen transition.
- Command palette list has a definite `max-block-size` and `overflow-y: auto`, so the body scrolls and the hint row stays visible.
- Ask reads `UiPreferences.character` (default `robot`): `{character face} Ask {name}`, shortcut ⌘J, 36px tall like the other toolbar controls. Settings → Appearance → Character changes it. Names: `character.*` / `assistant.askNamed` in EN and Arabic.
- Checked live on the signed-in Home window: Ask Robot matches Pause all, the account card sits inside the sidebar, search scrolls to Settings / Appearance / Workspaces. Layout switch was not exercised (this profile is past first run). Not committed.

## Backdrop default back to Glow (8 Dec 2026)
- Motion remains a Settings › Appearance choice. Defaults and first-run / Sign-in `WindowBackdrop` use **Glow** again (preferences schema + `WindowBackdrop` prop default). Existing devices that already saved `backdrop: "motion"` keep Motion until changed in Settings.
- Glow stays the Figma aurora petals only (no extra wave layers / image change). Living feel comes from stronger sea-like petal drift CSS; Motion still adds base tint + wave SVG.

## Skip setup name gate & macOS window hide (8 Dec 2026)
- **Ready ≠ Home:** Skip setup’s “Ready on this Mac” only means the local node is up. Home opens after a display name + **Start Diwan** (`canStart` still requires a non-empty name). Hint copy `firstRun.skip.needName` when Ready but the name field is empty.
- **Dock reopen:** on macOS the red traffic light **hides** the window (`close` prevented unless quitting); Dock / activate / second-instance **show** the same window so the UI and session are not cold-reloaded. The node stays running (docs/03 §2.7). Cmd+Q / Quit still quit the desktop process.

## Skip setup Sign out soft-brick (8 Dec 2026)
- **Bug:** Skip setup / quick start created the owner with a generated passphrase the owner never saw. Account → Sign out cleared the session and landed on the password Sign in screen; no passkey/recovery path either → soft-brick until app data reset. Idle lock had the same dead end.
- **Fix:** `createOwner({ rememberLocalUnlock: true })` from quick start stores that passphrase only in Keychain-encrypted `session.bin`. Signed-out `SessionState.localUnlock` is true; Sign in shows **Continue** (EN/AR) and `session.continueLocalUnlock()` re-signs in in the main process without exposing the secret. Typed B1 passwords are not remembered that way.
- **Files:** `session.ts` / `api-shapes.ts` / IPC + preload channels, `use-first-run.ts` quickStart, `sign-in.tsx` / `app.tsx`, i18n `signIn.continue` + `signIn.localUnlockLead`, `docs/screens/S12-onboarding.md`.
- **Tests:** `session.test.ts` › "quick-start local unlock after Sign out"; `sign-in.test.ts` Continue UI. Not committed.

## Open / Backend Limitations (No Demo Data)
- Dedicated backend RPCs for project task boards/dependencies (`S02`/`S03`), approval resolution queues (`S05`), remote assistant inference (`S16`), multi-day historical usage windows (`S08`), workspace autonomy writes (`S09`), and external skill registries (`S18`) are not exposed yet on the Go node. Those screens read real `runs`, `runners`, `providerAccounts`, `workspaces`, `owner`, `usage`, `devices`, and `health` endpoints and display honest unavailable notices where write/query endpoints do not yet exist.
- Before merging: update the PR link placeholder in `CHANGELOG.md` once the PR is opened, refresh VM e2e screenshots for `docs/user-guide/` if required (`pnpm e2e` + `node scripts/user-guide/copy-screenshots.mjs`) or include the `User guide:` waiver in the PR body, and remove this `HANDOFF.md` in a final commit (`docs/16 §2`).

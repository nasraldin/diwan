# App shells and shared names Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** the code is built the way the Figma files now are: every screen is one shell plus its own content, the product name and the assistant's name each come from one place, and the logos and the small shared parts match the library.

**Specification:** [app shells](../../platform/app-shells.md). It is the one description of the design; this plan does not repeat it. Read it before any task below.

**Decisions it rests on:** [ADR-0020](../../adr/0020-one-desktop-window-on-every-os.md) (one desktop window), [ADR-0022](../../adr/0022-product-name-in-one-place.md) (the product name in one place), and the owner's decisions of 17 November 2026 listed in [app shells › Decisions](../../platform/app-shells.md#decisions).

**Implemented in part · 14 December 2026.** [PR #149](https://github.com/nasraldin/diwan/pull/149) shipped desktop UI work and the Readex Pro and IBM Plex Mono defaults. The [generated CSS](../../../packages/tokens/css/tokens.css) and [Swift tokens](../../../packages/tokens/swift/Sources/DesignTokens/Tokens.swift) carry the new fonts. DIW-919 library reconciliation and the full DIW-943 checklist below remain open.

**Architecture:** no new container, store or service. New and changed React components in `packages/ui`, the desktop renderer, and later the web client; two catalog placeholders in `packages/i18n`.

## What exists today

Checked on 17 November 2026 against `main` (d238031).

In design (done, published):

- The library has *App Shell*, *Web Shell*, *Setup Panel*, the `Window controls` property on *Sidebar*, `Logo/Wordmark`, `Logo/Lockup`, `Logo/Platform`, *Assistant Character*, *Assistant Avatar*, *Checklist Item* with `Show brand` off by default, and *Scan Viewfinder*.
- The Desktop App, Web and iOS & iPadOS files use them on every working screen ([state of the files](../../platform/app-shells.md#state-of-the-figma-files-18-november-2026)).

In code:

| Area | Today | File |
|---|---|---|
| Desktop shell | `AppShell` exists, with its own `Aurora` glow; pages are passed in as children | `apps/desktop/src/renderer/shell/app-shell.tsx` |
| Sidebar | `Sidebar`, `SidebarGroupHeader`, `RunnerItem`; no window-controls option | `packages/ui/src/sidebar.tsx` |
| Toolbar | `ToolbarControls` | `packages/ui/src/toolbar-controls.tsx` |
| First-run panel | Built inside `GuidedWindow` (progress line, privacy note) and the layouts (`SoFarItem` rows); a second glow, `BrandAurora` | `apps/desktop/src/renderer/first-run/chrome.tsx`, `conversation-layout.tsx`, `steps-layout.tsx` |
| Assistant avatar | `DiwanAvatar` | `packages/ui/src/diwan-avatar.tsx` |
| Assistant strings | `glossary.assistant` = "Diwan Assistant", `glossary.askDiwan` = "Ask Diwan" | `packages/i18n/src/locales/en.json`, `ar.json` |
| Character setting | Specified (`notch.character`, default `robot-v1`), not in `packages/contracts` | [22](../../22-diwan-notch.md) |
| Logos | `LogoSymbol` only | `packages/ui/src/logo-symbol.tsx` |
| Web client, iOS app | Not built (`apps/web`, `apps/ios` do not exist) | [15](../../15-roadmap-and-tasks.md#current-implementation-snapshot) |

## Global constraints

- **The library is the source.** Sizes, spacing, radii and colours come from tokens exported from the published library, never from a screenshot or a typed value. Where a token is missing, export it (DIW-892, DIW-919); do not hard-code.
- **A page never draws shell.** After DIW-934 no page component renders a sidebar, toolbar, backdrop, glow or window control. A page that needs something new from the shell adds it to the shell, in the library first.
- **Both languages, both themes.** Every component here ships EN-LTR and AR-RTL, Light and Dark, with snapshots of all four, logical CSS properties and no hard-coded string ([AGENTS.md §6](../../../AGENTS.md#6-definition-of-done)).
- **No name in code or catalogs.** No identifier, file, class, key or string contains the product name or a character's name. Names arrive through `{brand}` and `{assistant}` ([ADR-0022](../../adr/0022-product-name-in-one-place.md)).
- **Behaviour-preserving where it says so.** DIW-934 and DIW-936 move existing markup into shared components; routes, focus order, shortcuts and e2e flows do not change.
- **No dependency is added.** `infra/**`, `.github/**`, `deploy/**` and migrations are not touched by any task here.
- **Design tasks never detach.** A Figma screen is never fixed by detaching a shell instance or redrawing part of it; the part is changed in the library and published.

## Order

```mermaid
flowchart LR
  T932["DIW-932<br/>decisions"]
  T933["DIW-933<br/>assistant name"]
  T934["DIW-934<br/>AppShell and the page pattern"]
  T935["DIW-935<br/>Sidebar window controls"]
  T936["DIW-936<br/>SetupPanel"]
  T937["DIW-937<br/>logos"]
  T938["DIW-938<br/>WebShell"]
  T939["DIW-939<br/>small parts"]
  T940["DIW-940<br/>design follow-ups"]
  T941["DIW-941<br/>shell check"]

  T932 --> T933
  T935 --> T934
  T934 --> T936
  T934 --> T941
  T935 --> T938
  T938 --> T941
```

DIW-933 also follows DIW-923 (the `{brand}` placeholder) and DIW-937 follows DIW-918 (the brand configuration); DIW-934 follows DIW-893 (`WindowBackdrop`) and DIW-901 (`ToolbarIconButton`). DIW-933 and DIW-923 edit the same catalog files, so they are done one after the other.

## DIW-932: Decisions

**Depends on:** nothing.

A decision task: no code. The owner confirms or changes, and the result is written into [app shells](../../platform/app-shells.md) and this plan.

- [ ] The display name of each character in English and Arabic (Robot / الروبوت is settled; Smiling robot, Monkey, Donkey, Omar, Mariam and Talin are not).
- [ ] Whether the assistant's name follows the character at once everywhere, or the owner can also type a name of their own.
- [ ] `glossary.assistant`: "Assistant" / «المساعد» as the feature's name ([ADR-0022](../../adr/0022-product-name-in-one-place.md) decision 3).
- [ ] The Web Shell's toolbar buttons at 768 and 390.
- [ ] Whether the character art moves into the design system.

## DIW-933: The assistant's name comes from the character

**Depends on:** DIW-932; DIW-923 (strings interpolate `{brand}`; same files).

### Files and ownership

`packages/contracts` (the character ids and the setting, if DIW-932 keeps it where [22](../../22-diwan-notch.md) puts it), `packages/i18n` (catalogs, the validator's allowed placeholders, fixtures), every renderer file that reads `glossary.askDiwan` or `glossary.assistant`, [18](../../18-diwan-assistant.md), [19](../../19-voice-and-copy.md), the [glossary](../../glossary.md).

### Interfaces

```ts
// packages/contracts — the ids already specified in docs/22
type CharacterId =
  | "robot-v1" | "robot-v2" | "monkey-v1" | "donkey-v1"
  | "omar-v1" | "mariam-v1" | "talin-v1";
const DEFAULT_CHARACTER: CharacterId = "robot-v1";

// packages/i18n — one entry per character and language; the only place a character's name is written
// "character.robot-v1.name": "Robot" / "الروبوت"

// renderer — every string that names the assistant
t("assistant.ask", { assistant })        // "Ask {assistant}" / "اسأل {assistant}"
t("assistant.greeting", { assistant })   // "Hi, I'm {assistant}." / "مرحبًا، أنا {assistant}."
```

`assistant` is resolved once, from the character setting and the current language, and passed down; components do not look it up themselves.

### Acceptance cases

- [ ] With no setting stored, every surface shows Robot / الروبوت.
- [ ] Changing the character changes the Ask button, the assistant panel header, the greeting and the command palette entry in both languages, with no other change.
- [ ] `glossary.askDiwan` is gone; no catalog key or value contains the product name or a character's name outside `character.*.name`.
- [ ] Arabic strings read naturally with every character's name (gender and definiteness checked by the [19 §6](../../19-voice-and-copy.md) checklist); where a name does not fit a sentence, the sentence says «المساعد».
- [ ] The validator refuses an `{assistant}` string rendered without a value.

### Implementation steps

- [ ] **1.** Add the character ids and default to `packages/contracts`, with tests; no storage yet if the setting's own task has not landed, in which case the value is the default and the task says so.
- [ ] **2.** Add `character.*.name`, `assistant.ask`, `assistant.greeting`; remove `glossary.askDiwan`; change `glossary.assistant`; update fixtures.
- [ ] **3.** Resolve the name at the renderer root; replace every reader.
- [ ] **4.** Update docs 18, 19 and the glossary; EN and AR snapshots.

## DIW-934: `AppShell` owns the window; pages render content only

**Depends on:** DIW-893 (`WindowBackdrop`), DIW-901 (`ToolbarIconButton`), DIW-935.

### Files and ownership

`apps/desktop/src/renderer/shell/app-shell.tsx` and its tests, `packages/ui` (the shell's presentational parts if they move there), every page under `apps/desktop/src/renderer` that the shell wraps, the desktop e2e.

### Interfaces

```ts
type AppShellProps = {
  sidebar: "expanded" | "collapsed" | "none";   // "none": Welcome, Sign-in, lock
  breadcrumb?: BreadcrumbItem[];
  selected?: NavId;
  children: React.ReactNode;                     // the content area, nothing else
};
```

Direction and theme come from the document, not from props.

### Acceptance cases

- [ ] One shell element per window in every e2e flow; no page file imports the sidebar, the toolbar, the backdrop or a glow.
- [ ] `Aurora` is removed in favour of `WindowBackdrop`; first run's `BrandAurora` goes with DIW-936.
- [ ] `sidebar="none"` shows the backdrop and the window controls only, and Welcome, Sign-in and the lock screen use it.
- [ ] Collapsing and expanding the sidebar reflows the content area and keeps focus; the preference is kept per device as today (`sidebar-mode.ts`).
- [ ] Snapshots: three sidebar modes × EN-LTR, AR-RTL × Light, Dark match the library's *App Shell* variants.
- [ ] Menus and dialogs may cover the shell; nothing else does.

### Implementation steps

- [ ] **1.** Write the snapshot and e2e assertions first (one shell; no shell imports in pages).
- [ ] **2.** Give `AppShell` the three modes and the content slot; swap the glow for `WindowBackdrop`.
- [ ] **3.** Move each page onto it, one commit per page.
- [ ] **4.** `pnpm verify`, `pnpm e2e`.

## DIW-935: `Sidebar` window controls on or off

**Depends on:** nothing. DIW-894 and DIW-895 (drawn window controls on Linux and Windows) use the same switch.

### Files and ownership

`packages/ui/src/sidebar.tsx`, its styles and tests.

### Acceptance cases

- [ ] `windowControls` (default `true`) shows or leaves out the window-controls area in the expanded and collapsed sidebar, in both directions, and the space closes up when it is off.
- [ ] With it off there is no drag region in the sidebar.
- [ ] Snapshots for on and off × expanded, collapsed × LTR, RTL.

## DIW-936: `SetupPanel` for first run and setup

**Depends on:** DIW-934.

### Files and ownership

`packages/ui` (new `setup-panel.tsx`, styles, tests), `apps/desktop/src/renderer/first-run/chrome.tsx`, `conversation-layout.tsx`, `steps-layout.tsx` and their tests.

### Interfaces

```ts
type SetupPanelProps = {
  step: 1 | 2 | 3 | 4;                // counted stages
  items: SoFarItemProps[];            // six rows: language, runs on, owner, sign-in, quiet hours, first workspace
};
```

The panel reads its strings from the catalog (`firstRun.chrome.*`); the product mark and name come from the logo parts (DIW-937) or, until then, from what `GuidedWindow` uses today.

### Acceptance cases

- [ ] Conversation and Step-by-step layouts render the same `SetupPanel`; neither builds a panel of its own.
- [ ] The progress line counts 1–4; the Language row is always shown as done and is never counted; stage 2 fills the Owner and Sign-in rows.
- [ ] The language switch in the top bar changes the Language row at once, at any stage.
- [ ] The panel carries the window controls (it stands where the sidebar would be), over `WindowBackdrop`; `BrandAurora` is removed.
- [ ] Snapshots: an early and a late stage × EN-LTR, AR-RTL × Light, Dark. The first-run e2e passes unchanged.

## DIW-937: Logos read the brand

**Depends on:** DIW-918 (`config/brand.json`).

### Files and ownership

`packages/ui` (`logo-wordmark.tsx`, `logo-lockup.tsx`, `platform-logo.tsx`, tests), the brand assets, Welcome, Sign-in and the app's about surfaces.

### Acceptance cases

- [ ] `Wordmark` sets the name from the brand configuration in the current language: Latin lowercase with 15% tracking, Arabic in Readex Pro; tones Auto, Ink, Off-white, White.
- [ ] `PlatformLogo` has `platform` (desktop, web, ios, ipados, android) and `layout` (inline, stacked) with the library's heights; desktop Welcome and Sign-in use stacked.
- [ ] Changing `name` in the brand configuration changes every logo with no other edit; a test proves it with a made-up name.
- [ ] No SVG or component spells the name as outlines.

## DIW-938: `WebShell` in the web client

**Depends on:** DIW-503 (web client build), DIW-882 (how the web client reaches the API), DIW-935.

### Files and ownership

`apps/web` when it exists (the shell, its styles and tests); nothing in `apps/desktop`.

### Acceptance cases

- [ ] One responsive shell: expanded sidebar from 1440, collapsed rail at 1024 and 768, top bar and no sidebar at 390, with the content areas in [app shells](../../platform/app-shells.md#the-shells).
- [ ] No window controls and no drag region at any width; the page title is a prop.
- [ ] Sign-in and pairing do not use the shell: backdrop and `PlatformLogo` (web, inline).
- [ ] The assistant panel docks on the trailing edge at 1440 and the content area narrows to make room; at smaller widths it covers the content.
- [ ] Snapshots at the four widths × EN-LTR, AR-RTL × Light, Dark; Approvals and the Assistant usable at 390 (DIW-503's own criterion).

## DIW-939: Small parts that changed in the library

**Depends on:** each part's own screen task: DIW-112 and DIW-204 for the checklist; the iOS pairing task (DIW-303) for the viewfinder.

### Acceptance cases

- [ ] The checklist row (S14) has an optional third-party mark, off unless the row names a provider; the mark follows the surface (dark version on dark).
- [ ] `AssistantAvatar` replaces `DiwanAvatar` and shows the chosen character; no file or export carries the product name.
- [ ] iOS pairing draws the scan frame from one view (four corner marks, white, sized to the camera area), not from four images.

## DIW-940: Design follow-ups

**Depends on:** DIW-932 for the items it decides.

Design task in Figma; status goes in [docs/design/HANDOFF.md](../../design/HANDOFF.md).

- [ ] Web file: accept the library update of 17 November (assistant header shows the assistant's name; `Window controls` property), then replace the four hidden window-control layers on *Home · Navigation* at 1440 with the property.
- [ ] Web Shell at 768 and 390 per DIW-932.
- [ ] App Shell boards with the project level of the sidebar (shared with DIW-917).
- [ ] Audit the iOS kit page against the iOS & iPadOS file; draw the Android screens when Android leaves hold.
- [ ] Desktop Archive (36 superseded v1 screens): keep as a record or delete.
- [ ] Arabic copy read-through of the reworded strings (owner).
- [ ] Brand-story prose and the files' own names when the name is final (DIW-925).

## DIW-941: A check that pages do not draw shell

**Depends on:** DIW-934; DIW-938 for the web half.

### Acceptance cases

- [ ] An ESLint rule in `packages/eslint-config` (or a governance check, whichever is simpler) fails when a file under a page folder imports the sidebar, the toolbar, the backdrop or the window controls.
- [ ] The rule has tests for a passing and a failing file, and runs in `pnpm verify`.

## Added on 18 November 2026: DIW-942–947

The design work continued for a day after this plan was written: [what changed](../../platform/app-shells.md#rules-the-conversion-settled). Six tasks follow from it. They use the same global constraints; their rows are in [15](../../15-roadmap-and-tasks.md#app-shells-and-shared-names-17-november-2026).

**Corrections to the tasks above.** DIW-936: the panel has **four** rows, one per stage (Runs on, Your account, About you, First workspace); Language is not a row; "Your account" stays current through Touch ID and recovery codes. `SetupPanelProps.items` is four items. DIW-933: each character has a display name in both languages (proposed in [app shells › Names](../../platform/app-shells.md#names-one-source-each)); a character's own surfaces say "Ask" + that character's name.

### DIW-942: Typography decision

**Depends on:** nothing. A decision task. **Done on 18 November 2026.**

- [x] The owner chose Readex Pro for both languages and IBM Plex Mono for code, replacing Geist and Geist Mono.
- [x] Recorded in [12 §3](../../12-design-system-and-brand.md#3-typography) and `AGENTS.md` §7. DIW-943 shipped the new defaults in PR #149.

### DIW-943: Typography in code

**Depends on:** DIW-942, DIW-919.

- [ ] `packages/tokens` (source, generated CSS, TypeScript and Swift) names Readex Pro and IBM Plex Mono; the font files are bundled with their licences (both are SIL Open Font License; check the bundled versions) and listed where third-party notices are kept; Geist and Geist Mono are removed. No font is fetched at run time.
- [ ] Line heights follow the library's text styles (Readex Pro runs taller than Geist; Arabic taller still); a button keeps its height in both languages (DIW-945).
- [ ] Arabic running text never renders in the mono face. Latin identifiers, paths, keys and numerals inside Arabic text are isolated (`<bdi>` or equivalent) and may be mono.
- [ ] Snapshots: an Arabic string with a task key, a path and an amount, in Light and Dark.

### DIW-944: Surface shells

**Depends on:** DIW-934.

**Files:** `packages/ui` (`modal-shell.tsx`, `side-sheet-shell.tsx`, `side-panel-shell.tsx`, tests), the settings window, every dialog, sheet and panel under `apps/desktop/src/renderer`.

- [ ] `ModalShell`: `size` (358, 520, 568, 640, 880, 900, 1040, 1120, full page), title, subtitle, eyebrow, close, footer actions with leading icons, scrim; content hugs (no fixed or minimum height).
- [ ] `SidePanelShell` (assistant, inbox; docked or full page) and `SideSheetShell` (600, 640); the header's actions sit at the trailing edge at any width.
- [ ] The settings window has a content slot, 18 sections including Terminal, and a Back control on sub-pages.
- [ ] No dialog, sheet or panel builds its own surface, header or scrim; focus is trapped and returned; Escape closes; EN-LTR and AR-RTL snapshots in Light and Dark.

### DIW-945: Button heights, close control, focus ring, scrim tokens

**Depends on:** DIW-919.

- [ ] A button is 36, 44 or 24 high in both languages; a test renders the same button with an Arabic label and asserts the height.
- [ ] Every close or dismiss control is the icon button; every primary and secondary action has a leading icon.
- [ ] One focus ring per control, the size of the control; nothing draws a second outline.
- [ ] `overlay/scrim`, `overlay/scrim-subtle` and the always-dark tokens are exported and used; no component dims with opacity or a raw black.

### DIW-946: Charts with real data

**Depends on:** DIW-919.

- [ ] Bar, line, donut and heatmap cards render from data: 5 to 30 points, computed ticks, labels under their points, up to six series, a legend that never leaves the card.
- [ ] States: ready, zero, empty, loading, error, unavailable, focus. Loading skeletons fill the card at any width.
- [ ] Arabic: the card mirrors, numerals stay Western, the time axis runs left to right.

### DIW-947: iPhone and iPad shells

**Depends on:** DIW-303.

- [ ] `IPhoneShell`: navigation bar large, inline or none; bottom tab bar, composer or none; content inside the shell so it scrolls under the bar and the scroll edge; SE has no home indicator.
- [ ] `IPadShell`: landscape, portrait and Split View; sidebar expanded, collapsed or none (first run).
- [ ] Sheets, dialogs and menus sit above the shell; a sheet grows with its content and keeps 16 above its buttons.
- [ ] Snapshot tests in English and Arabic, Light and Dark, on iPhone, iPhone SE and iPad.

## Self-review

- Every task names its files, its dependencies and how each acceptance case is proved (snapshot, test or e2e).
- No task changes a contract another component depends on, except DIW-933, which adds the character ids to `packages/contracts` and says so.
- Nothing here needs a new ADR: the shells are presentation; the two naming rules are ADR-0022 and a setting already specified in docs/22.

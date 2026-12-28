# App shells, the screen pattern, and the names every file shares

Follow the [workspace composition contract](../diwan/workspaces.md). Preserve user intent and accessible actions across layouts. Treat the old frame, component coordinates and technology choices as historical evidence.

<details>
<summary>Earlier design and beta reference · retained for traceability only</summary>

**Status:** Proposed. The design is drawn and published in the Figma library (17–18 November 2026); nothing here is in code. Tasks DIW-932–947 ([plan](../superpowers/plans/2026-11-17-app-shells-and-names.md)).

**Scope diagram:** none of its own. The shells are presentation in the Electron renderer and, later, the web client ([containers](../architecture/containers.md)); they add no component, store or interface.

This is the one place that describes the shells, the screen pattern and the shared names. Other documents link here and do not repeat it: [desktop window](desktop-window.md) keeps the window, backdrop and toolbar rules; [12](../12-design-system-and-brand.md) keeps tokens and brand; [20](../20-component-coverage.md#app-shells-and-shared-names-17-november-2026) keeps the parts table; the [design handoff](../design/HANDOFF.md#app-shells-shared-names-and-the-file-conversion-2026-11-17) keeps what was done in Figma and what was checked.

## Purpose

Before 17 November 2026 every screen in the Figma product files carried its own copy of the window: a hand-built sidebar, toolbar, backdrop glow and window buttons. A change to the shell had to be redrawn on every screen, and the product name was typed in hundreds of places. The owner asked for one design system that every file points to, so that a change in the library reaches every screen, and for the product name and the assistant's name to live in one place each.

## The screen pattern

A screen is **one shell instance plus its own content**, in Figma and in code:

1. The shell is the bottom layer of the screen, at 0, 0, at the screen's full size. It owns the backdrop, the navigation, the toolbar and the window controls.
2. The page's content is placed over the shell's empty **content area**. Nothing of the shell is redrawn on a screen.
3. A screen changes the shell only through its properties (sidebar mode, direction, breakpoint, page title) and the properties of the parts inside it (selected navigation item, breadcrumb, toolbar state).
4. Menus, dialogs and sheets are content. They may cover the shell.

A screen that needs something the shell does not offer gets it added to the shell in the library first ([12 §1](../12-design-system-and-brand.md#1-figma-files): "a new pattern is added to the library first").

## The shells

Three shells carry whole screens on desktop and web; the [phone and tablet shells](#phone-and-tablet-shells) and the [surface shells](#surface-shells) follow the same pattern.

| Shell | For | Properties | Content area |
|---|---|---|---|
| **App Shell** | Every desktop screen (1440 × 900) | `Sidebar` = Expanded, Collapsed, None · `Direction` = LTR, RTL | Right of the sidebar, below the 56 toolbar. With `Sidebar=None` the whole window below the window controls |
| **Web Shell** | Every web screen with navigation | `Breakpoint` = 1440, 1024, 768, 390 · `Direction` = LTR, RTL · text `Page title`, `Page title AR` | 1440: 1160 × 844 at 280, 56 (LTR) or 0, 56 (RTL). 1024: 944 × 712 at 80, 56. 768: 688 × 968 at 80, 56. 390: 390 × 792 at 0, 52 |
| **Setup Panel** | First run and setup (S12, the setup wizard) | `Direction` = LTR, RTL · text `Progress`, `Privacy title`, `Privacy body` and their Arabic · four exposed *So-far Item* steps | The window beside the panel. The panel sits at 8, 8 (LTR) or the mirrored position (RTL) over the library *Window Backdrop* |

### App Shell

Built from the parts of [desktop window](desktop-window.md): *Window Backdrop*, the *Sidebar* (which carries the one set of window controls, [ADR-0020](../adr/0020-one-desktop-window-on-every-os.md)), and the toolbar: breadcrumb, spacer, search, *Pause all*, the Ask-the-assistant button, Notifications and Side workspace ([shell panels](shell-panels.md)). `Sidebar=None` is the backdrop and the window controls only; Welcome, Sign-in and the lock screen use it.

Each direction sets its own Language mode, so an Arabic screen needs only `Direction=RTL`. The shell does not set a colour mode: it follows the screen's Light or Dark.

### Web Shell

The web client runs in a browser tab, so the shell has **no desktop window controls** and no window frame. At 1440 it shows the expanded sidebar; at 1024 and 768 the collapsed rail; at 390 a top bar and no sidebar. The *Sidebar* part has a `Window controls` property for this (on for desktop, off inside the Web Shell).

Sign-in and pairing screens have no navigation and no toolbar: they use *Window Backdrop* and the Web platform logo, not the Web Shell.

### Setup Panel

The panel on the leading side of first run and setup: the product mark and name, the progress line, the answers so far, and the privacy note.

- **Four stages, four rows.** The progress line counts stages (`firstRun.chrome.settingUp`, "Setting up · {step} of 4") and the panel has one row per stage: *Runs on*, *Your account* (owner and sign-in together; it stays current through Touch ID and recovery codes), *About you*, *First workspace* (agent freedom is part of it).
- **Language is not a row.** It is chosen on Welcome and changed from the top bar on every setup screen (owner, 17 November 2026; the first drawing listed six rows beside "of 4", which read as a mistake and was corrected the same day).

### Phone and tablet shells

| Shell | Properties | Notes |
|---|---|---|
| **iPhone Shell** | `Device` = 402, 375 · `Nav` = Large title, Inline, None · `Bottom` = Tab bar, Composer, None · `Direction` | Backdrop, status bar, navigation bar, scroll edge, tab bar or composer, home indicator. The 375 device (iPhone SE) has the SE status bar and no home indicator. The 36-high top bar and the assistant header are `Nav=Inline` with the nested navigation bar's `Title` set |
| **iPad Shell** | `Size` = Landscape (1376 × 1032), Portrait (1032 × 1376), Split View (688 × 1032) · `Sidebar` = Expanded, Collapsed, None · `Direction` · `Show search`, `Show action` | Uses the desktop *Sidebar* with window controls off (the iPad-only sidebar part lacks the workspace switcher, projects, machines and account rows). `Sidebar=None` is for first run |

These two have a **native content slot**: a screen's content goes inside the shell's `Content area`, so it sits under the tab bar and scroll edge. Sheets, dialogs, menus and toasts stay above the shell. Lock screen, camera and home-screen surfaces are not app screens and use no shell.

### Surface shells

Containers whose content differs per screen. Each has a `Content area` slot; the screen supplies only the content.

| Part | Variants | Use |
|---|---|---|
| **Modal Shell** | Size 358, 520, 568, 640, 880, 900, 1040, 1120, Full page × Direction; title, subtitle, eyebrow, close, footer actions, scrim | Every dialog. Content hugs; the scrim is `overlay/scrim` |
| **Settings Modal** | `Content=Slot` beside the older swap-in variants; 18 sections; `Show back`, `Show scrim` | The settings window and its sub-pages |
| **Side Sheet Shell** | Width 600, 640 × Direction | Task detail and other sheets, around *Side Sheet Header* |
| **Side Panel Shell** | Panel Assistant, Inbox × Layout Docked, Full page × Direction | The assistant and inbox panels: tabs, header, content, composer |
| **Auth Card** | Direction; optional *Icon Tile*; title as "Sign in to" + the bound product name | Sign-in and pairing cards |

In the desktop renderer, dialogs and side sheets keep keyboard focus in the active surface. Escape or a click on its backdrop requests dismissal. A gesture that starts inside the surface and ends outside leaves it open. The Command Palette cancels an active action preview before dismissing the palette itself.

## Names: one source each

| Name | Source in the library | Default | Rule |
|---|---|---|---|
| Product name | Variable collection **Brand**: `name/latin`, `name/arabic`, read through the Language variables `brand/name`, `brand/name-latin`, `brand/name-arabic` | the working name | [ADR-0022](../adr/0022-product-name-in-one-place.md). No layer, part, property, variable, description or sample text types it |
| Assistant's name | **Brand**: `assistant/latin`, `assistant/arabic`, read through `assistant/name`, `assistant/name-latin`, `assistant/name-arabic` | Robot / الروبوت | The assistant is named after the **character the owner picks** (`notch.character`, [22](../22-diwan-notch.md)). Designs show the default character |
| Each character's name | Variable collection **Characters** in the Notch file: `<character id>/latin`, `<character id>/arabic` | Robot / الروبوت, Smiling Robot / الروبوت المبتسم, Monkey / القرد, Donkey / الحمار, Omar / عمر, Mariam / مريم, Talin / تالين | A character's own panel says "Ask" + that character's name. Proposed names (owner: "go with your recommendation", 18 November 2026); DIW-932 confirms them |

Rules for copy, because a variable cannot be placed inside a sentence in Figma and should not be repeated in a catalog either:

- **A label that is exactly a name** is bound to the variable.
- **A short label with a name in it** is split into parts: *Ask* + the assistant's name; *Sign in to*, *Unlock*, *Open*, *Quit* + the product name; the product name + *is ready* or *is locked*; "Hi, I'm" + the assistant's name. In code these are catalog strings with `{brand}` or `{assistant}`.
- **A sentence** does not use the name: the product is "the app" / «التطبيق», the assistant is "the assistant" / «المساعد», the owner's own installation is "your server" / «خادمك».
- **Sample data** is neutral: `app.local`, `web-app`, `sample-app`, `~/Projects`, `@work_bot`, `agent-handoff`.

The assistant's panel header shows the assistant's name, not the product name.

## Logos

| Part | Variants | Use |
|---|---|---|
| `Logo/Wordmark` | Language × Tone (Auto, Ink, Off-white, White) | The name as type, bound to the brand name |
| `Logo/Lockup` | Language | Symbol + wordmark; covers and brand pages |
| `Logo/Platform` | Platform (Desktop, Web, iOS, iPadOS, Android) × Layout (Inline, Stacked) × Language | The logo as each platform shows it. Inline heights 36, 40, 44, 44, 48. Desktop Welcome and Sign-in, and iOS Welcome and iPad first run, use Stacked; web sign-in uses Web Inline |

Changing the name is one edit to the Brand variables and a library publish; every logo and bound label follows.

## Other parts changed or added

- **Assistant Character** and **Assistant Avatar**: the avatar shows the default character (Robot v2 · Graphite, from the character library). Changing the default character is one swap in the library.
- **Checklist Item**: `Brand` (a third-party mark) and `Show brand`, **off by default**. A row turns it on only when it names a provider (for example connecting a code host).
- **Scan Viewfinder**: the four corner marks that frame the camera area when scanning a pairing code. 250 × 250 by default, resizable, always white because it sits on a live camera view.
- **Sidebar**: `Window controls` on or off (above).

## Rules the conversion settled

Found while converting about 4,000 screens; each is now how the library works and what the code must match.

- **Buttons have one height per size** (36, 44, 24) in both languages. Arabic line height never makes a button taller.
- **Close and dismiss are the icon button**, never a bare icon. Action buttons carry a leading icon.
- **Arabic never falls into the mono font.** IBM Plex Mono has no Arabic glyphs: Arabic running text is Readex Pro; only Latin identifiers, code, paths and numerals are mono, isolated so they keep their order.
- **A focus ring is one outline that follows its card.**
- **Surfaces are rounded**, including swipe actions; a list row on a phone is a rounded card inset 16.
- **Dimming is a token**: `overlay/scrim` (32%) for dialogs and drawers, `overlay/scrim-subtle` (24%) for side panels. Always-dark system surfaces (lock screen, camera, notch glass) use `bg/system-dark`, `text/on-dark`, `text/on-dark-secondary`, `material/on-dark-fill*`, `border/on-dark`, `material/glass-dark`.
- **Tags pass 4.5 : 1 in all eight colour modes**, and a neutral tag is visible on a dark card.
- **Charts take real data** (5, 7, 10, 12, 14 or 30 points; editable ticks and labels; bars set by value; up to six series). The card mirrors in Arabic; the plot's time axis stays left to right.
- **A user's own theme colours are not tokens.** In the theme editor the swatches are fixed colours, each hex label is its swatch, and each contrast note is the computed ratio.
- **Typography is Readex Pro for both languages and IBM Plex Mono for code** (owner, 18 November 2026, [12 §3](../12-design-system-and-brand.md#3-typography)). The desktop ships them since DIW-943; the owner can choose other bundled fonts per device in Settings.

## State of the Figma files (18 November 2026)

| File | State |
|---|---|
| Design System | Holds every shared part and nothing else. Published 18 November 2026 and 19 November 2026 (nine rounds of fixes after the first publish, the last on 19 November 2026). All 885 parts are published; five that Figma had refused as invalid assets (unused properties, a clashing property name) were repaired on 19 November |
| Desktop App | 1,385 screens on App Shell; 192 first-run and setup screens on Setup Panel with the four rows. Menus, dialogs, the settings window, side sheets, side panels, the command palette, tables, table headers, language-picker rows, charts and rows are library parts; no hand-built piece of a converted kind is left. Board list headers use the widened columns (Priority 72, Size 60, Updated 104). Board list headers are the library Table Row Header; Recovery Codes is right-to-left on the 12 Arabic screens |
| Web | 448 screens on Web Shell; 176 sign-in screens on Auth Card. No hand-built piece of a converted kind is left. The toolbar search is 232 wide at 1024 so its placeholder fits |
| iOS & iPadOS | 508 screens on iPhone Shell, 784 on iPad Shell (96 first-run without a sidebar). 72 lock-screen and camera screens and 8 iPad scanning cards have no shell, by design. iPad board columns are 248 wide so Arabic column titles fit beside the limit chip («قيد العمل n/m»). Glass buttons on Arabic screens are right-to-left. The 8 Live Activity screens use the library Dynamic Island (compact 162 wide, 12 px clear of the indicators); the 488 navigation bars inside shells match the published 8-variant bar |
| Notch | Every page audited. One notch shell and material; characters corrected (eyelids, cheeks, eyes, trims, shadows); every scene in English and Arabic, Light and Dark; each character's panel names its own character |
| Mockups, Android, Editor file icons | Covers and text on the library. The Android file holds only its cover; its screens are not designed yet. Editor file icons stays a separate library (third-party artwork) |

A script walked every screen on the working pages of Desktop (1,577), Web (624) and iOS (1,364) and checked, after each library publish: a shell present and at the bottom, direction matching the language, breakpoint matching the width, no hand-built sidebar, toolbar, glow or window button left, no content under the sidebar except menus and dialogs. Evidence and the limits of what was looked at are in the [design handoff](../design/HANDOFF.md#app-shells-shared-names-and-the-file-conversion-2026-11-17).

## Design source

Figma *Design System* (`JxR18l6GTSHFpcfXbFd2I2`), published on 17 November 2026. Component keys are in [20](../20-component-coverage.md#app-shells-and-shared-names-17-november-2026).

- Page **App Shell**: *App Shell* set `690:28216` (section *App Shell · Window*), *Web Shell* set `696:31481` (section `696:31480`).
- Page **Assistant & Setup**: *Setup Panel* set `696:30178` (section `696:30179`), *Checklist Item* set `87:1319`.
- Page **Brand · Logo** `440:155`: `Logo/Wordmark` `659:1010`, `Logo/Lockup` `28:38`, `Logo/Platform` `660:1493`.
- Page **Flows**: *Assistant Character* `667:4574`, *Assistant Avatar* `48:73`.
- Page **iOS & iPadOS**, section *Components* `463:6204`: *Scan Viewfinder* `704:4746`, *Scroll Edge* `727:4751`, *iPhone Shell* `731:6398`, *iPad Shell* `732:10771`.
- Page **Feedback & Overlays**, section `732:1064`: *Modal Shell* `733:1935`, *Side Sheet Shell* `734:1809`, *Side Panel Shell* `734:2231`. Page **Cards**: *Auth Card* `737:10425`. Page **Parts**: *Settings Modal* `338:42660`.
- Every other new or changed part, with keys and property keys: [part catalogues](../design-evidence/APP-SHELLS/README.md).
- Variables: collection **Brand** `659:983`; Language collection `13:18`.

## Acceptance evidence (for the code tasks)

- A desktop page component renders no sidebar, toolbar, backdrop or window control of its own; the e2e shows one shell element per window.
- EN-LTR and AR-RTL snapshots of each shell in Light and Dark, at every sidebar mode (desktop) and breakpoint (web).
- The web client shows no window controls at any breakpoint.
- Changing the character setting changes the Ask button's label, the assistant header and the greeting, in both languages, with no other string edited.
- The catalogs contain neither the product name nor a character's name outside the character-name entries (`pnpm check:governance`, DIW-924).
- First run shows "of 4" beside six rows, and Language is never counted.

## Decisions

Owner, 17 November 2026:

- One design system; every product file uses its parts; a screen is a shell instance plus content.
- Web has its own responsive shell, not the desktop window.
- The assistant takes the name of the character the owner picks; the default is Robot.
- Setup counts four stages and lists six answers; Language is changed from the top bar and is not a step.
- `Show brand` on Checklist Item is off by default.

## Open

- The verification pass after the fifth library round is complete (18 November 2026): structural audit at zero and clipping check with only intended cases on Desktop (1,577 screens), Web (624) and iOS (1,364). Most screens were checked by script; the screens viewed by screenshot are listed in the [design handoff](../design/HANDOFF.md) (DIW-940).
- After the sixth library round (19 November 2026) the same audits were re-run on Desktop, Web and iOS with no new real defect. "Update all" does not reach instances nested inside outdated copies: each file needed a script that swaps them to the current parts.
- The assistant character is drawn at every size it is used (Notch Character `Size`: Full, LG, Avatar, MD, SM, XS, 2XS); Assistant Character and Assistant Avatar nest the matching size at scale 1. No part shrinks the character by scaling an instance: a swap resets the scale and leaves an empty ring.
- Example data is one story across files: AJR-147 "Refund rules for partial cancellations" runs on Claude; the Claude to Codex hand-off at 14:02 belongs to AJR-149 "Availability calendar API"; AJR-142 runs on Claude with no hand-off; AJR-139 "Booking list pagination" is in review with change request #46. A notification never contradicts the board.
- State on 19 November 2026, late: Desktop is through the tenth pass with both audits clean on 1,577 screens. iOS and Web are current on library parts; their remaining steps (criteria bars, AJR-149 card on iOS, audits, screenshots) stopped at the Figma call limit and resume when it resets.

- Whether the character art moves from the character library into the design system.
- At 768 and 390 the Web Shell's toolbar uses *Glass Icon Button*; whether it should use the toolbar's own button ([shell panels](shell-panels.md)).
- The Arabic name of each character other than Robot (DIW-932).
- Brand-story prose on the brand pages and the Figma files' own names still carry the working name; the owner changes them when the name is final (DIW-925).

## Out of scope

The window, backdrop and toolbar rules ([desktop window](desktop-window.md)); the panels ([shell panels](shell-panels.md)); the project level of the sidebar ([project navigation](project-navigation.md)); the character art and the notch ([22](../22-diwan-notch.md)).

</details>

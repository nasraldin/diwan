# App shells, the screen pattern, and the names every file shares

**Status:** Proposed. The design is drawn and published in the Figma library on 17 November 2026; nothing here is in code. Tasks DIW-932–941 ([plan](../superpowers/plans/2026-11-17-app-shells-and-names.md)).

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

## The three shells

| Shell | For | Properties | Content area |
|---|---|---|---|
| **App Shell** | Every desktop screen (1440 × 900) | `Sidebar` = Expanded, Collapsed, None · `Direction` = LTR, RTL | Right of the sidebar, below the 56 toolbar. With `Sidebar=None` the whole window below the window controls |
| **Web Shell** | Every web screen with navigation | `Breakpoint` = 1440, 1024, 768, 390 · `Direction` = LTR, RTL · text `Page title`, `Page title AR` | 1440: 1160 × 844 at 280, 56 (LTR) or 0, 56 (RTL). 1024: 944 × 712 at 80, 56. 768: 688 × 968 at 80, 56. 390: 390 × 792 at 0, 52 |
| **Setup Panel** | First run and setup (S12, the setup wizard) | `Direction` = LTR, RTL · text `Progress`, `Privacy title`, `Privacy body` and their Arabic · six exposed *So-far Item* steps | The window beside the panel. The panel sits at 8, 8 (LTR) or the mirrored position (RTL) over the library *Window Backdrop* |

### App Shell

Built from the parts of [desktop window](desktop-window.md): *Window Backdrop*, the *Sidebar* (which carries the one set of window controls, [ADR-0020](../adr/0020-one-desktop-window-on-every-os.md)), and the toolbar: breadcrumb, spacer, search, *Pause all*, the Ask-the-assistant button, Notifications and Side workspace ([shell panels](shell-panels.md)). `Sidebar=None` is the backdrop and the window controls only; Welcome, Sign-in and the lock screen use it.

Each direction sets its own Language mode, so an Arabic screen needs only `Direction=RTL`. The shell does not set a colour mode: it follows the screen's Light or Dark.

### Web Shell

The web client runs in a browser tab, so the shell has **no desktop window controls** and no window frame. At 1440 it shows the expanded sidebar; at 1024 and 768 the collapsed rail; at 390 a top bar and no sidebar. The *Sidebar* part has a `Window controls` property for this (on for desktop, off inside the Web Shell).

Sign-in and pairing screens have no navigation and no toolbar: they use *Window Backdrop* and the Web platform logo, not the Web Shell.

### Setup Panel

The panel on the leading side of first run and setup: the product mark and name, the progress line, the answers so far, and the privacy note.

- **Four counted stages.** The progress line counts stages: 1 where the app runs, 2 the owner's account and sign-in, 3 about you, 4 the first workspace (`firstRun.chrome.settingUp`, "Setting up · {step} of 4").
- **Six rows.** The panel lists the answers the stages produce: Language, Runs on, Owner, Sign-in, Quiet hours, First workspace. Stage 2 fills two rows.
- **Language is a record, not a step.** It is chosen on Welcome and can be changed from the top bar on every setup screen, so it is listed and never counted (owner, 17 November 2026).

## Names: one source each

| Name | Source in the library | Default | Rule |
|---|---|---|---|
| Product name | Variable collection **Brand**: `name/latin`, `name/arabic`, read through the Language variables `brand/name`, `brand/name-latin`, `brand/name-arabic` | the working name | [ADR-0022](../adr/0022-product-name-in-one-place.md). No layer, part, property, variable, description or sample text types it |
| Assistant's name | **Brand**: `assistant/latin`, `assistant/arabic`, read through `assistant/name`, `assistant/name-latin`, `assistant/name-arabic` | Robot / الروبوت | The assistant is named after the **character the owner picks** (`notch.character`, [22](../22-diwan-notch.md)). Designs show the default character |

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

## State of the Figma files (17 November 2026)

| File | State |
|---|---|
| Design System | Holds every shared part and nothing else. Published |
| Desktop App | 1,385 screens are App Shell instances; 192 first-run and setup screens use Setup Panel over Window Backdrop. Explorations (4) use the library window controls. Archive (36 superseded v1 screens) is kept as a record |
| Web | 448 screens on Web Shell (Home 128, Board 112, Approvals 112, Assistant 96); 176 sign-in and pairing screens on Window Backdrop + the Web logo |
| iOS & iPadOS | 1,360 screens on the library Window Backdrop; Welcome and iPad first run use the stacked platform logo; 12 scanning screens use Scan Viewfinder |
| Notch, Mockups, Android, Editor file icons | Name-free. No shell applies |

A script walked every screen on the working pages of Desktop (1,577) and Web (624) and checked: a shell present and at the bottom, direction matching the language, breakpoint matching the width, no hand-built sidebar, toolbar, glow or window button left, no content under the sidebar except menus and dialogs. Evidence and the limits of what was looked at are in the [design handoff](../design/HANDOFF.md#app-shells-shared-names-and-the-file-conversion-2026-11-17).

## Design source

Figma *Design System* (`JxR18l6GTSHFpcfXbFd2I2`), published on 17 November 2026. Component keys are in [20](../20-component-coverage.md#app-shells-and-shared-names-17-november-2026).

- Page **App Shell**: *App Shell* set `690:28216` (section *App Shell · Window*), *Web Shell* set `696:31481` (section `696:31480`).
- Page **Assistant & Setup**: *Setup Panel* set `696:30178` (section `696:30179`), *Checklist Item* set `87:1319`.
- Page **Brand · Logo** `440:155`: `Logo/Wordmark` `659:1010`, `Logo/Lockup` `28:38`, `Logo/Platform` `660:1493`.
- Page **Flows**: *Assistant Character* `667:4574`, *Assistant Avatar* `48:73`.
- Page **iOS & iPadOS**, section *Components* `463:6204`: *Scan Viewfinder* `704:4746`.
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

- Whether the character art moves from the character library into the design system.
- At 768 and 390 the Web Shell's toolbar uses *Glass Icon Button*; whether it should use the toolbar's own button ([shell panels](shell-panels.md)).
- The Arabic name of each character other than Robot (DIW-932).
- Brand-story prose on the brand pages and the Figma files' own names still carry the working name; the owner changes them when the name is final (DIW-925).

## Out of scope

The window, backdrop and toolbar rules ([desktop window](desktop-window.md)); the panels ([shell panels](shell-panels.md)); the project level of the sidebar ([project navigation](project-navigation.md)); the character art and the notch ([22](../22-diwan-notch.md)).

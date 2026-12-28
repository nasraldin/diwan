# Desktop window

Follow the [workspace composition contract](../diwan/workspaces.md). Preserve user intent and accessible actions across layouts. Treat the old frame, component coordinates and technology choices as historical evidence.

<details>
<summary>Earlier design and beta reference · retained for traceability only</summary>

**Status:** Proposed — direction stated by the owner on 15–16 November 2026 and drawn in the design system; not approved as a specification and not implemented, except the macOS window buttons and sidebar modes that [12 §5.1](../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop) already describes as built. Community scope. Requirement FR-109. Decision [ADR-0020](../adr/0020-one-desktop-window-on-every-os.md) (proposed). Tasks DIW-892–899, in the [implementation plan](../superpowers/plans/2026-11-16-desktop-window-and-backdrop.md).

**Scope diagram:** none of its own. Where the choices are stored is in [settings](settings.md#where-each-setting-is-stored-and-enforced) (this device); the window itself is the Electron renderer and main process in [containers](../architecture/containers.md).

**Names.** The product name is not final. By the owner's rule of 16 November 2026 ([ADR-0022](../adr/0022-product-name-in-one-place.md), proposed) code and configuration will use neutral names; this page writes the working name in prose and today's `--ds-*` tokens, which become `--ds-*` (DIW-919).

## Purpose

One answer to "what does the Diwan window look like", for every desktop operating system, in both languages and both modes, so the Linux and Windows work (DIW-889, DIW-890) builds the same window macOS has and not a second design.

## The window

One design on macOS, Linux and Windows ([ADR-0020](../adr/0020-one-desktop-window-on-every-os.md)). The app draws all of it; there is no system title bar.

| Part | Value | Source |
|---|---|---|
| Reference size | 1440 × 900 in the design; the built window opens at 1280 × 800 with a 960 × 640 minimum (`main.ts`) and those stay | design, code |
| Corner radius | 26 where the app controls it (Linux, Windows). On macOS the system rounds the window | design |
| Shadow | effect style *Shadow/Window* where the app controls it; the system's own on macOS | design |
| Border | none | design |
| Fill | `bg/canvas`, with the [backdrop](#backdrop) over it | design |
| Sidebar | floating glass panel, 8 from the window edges (`layout/window-inset`), 272 wide expanded and 72 collapsed, on the start side | [12 §5.1](../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop) |
| Content | starts 16 after the sidebar (`layout/content-gutter`): x 296 expanded, x 96 collapsed, mirrored in Arabic | [12 §5.1](../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop) |
| Toolbar | floats at the top of the content with no bar behind it; its end is 8 from the window edge | design |
| Drag area | the empty part of the toolbar row and the top strip of the sidebar that holds no control | this page |

### Window controls

- One set: close, minimise, zoom. They sit at the top of the sidebar on the start side (left in English, right in Arabic, order mirrored), 52 wide, at the positions [12 §5.1](../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop) gives for each sidebar mode.
- macOS shows the system's own buttons at that position (built). Linux and Windows draw the library part *Window Controls* at the same position and size, and the main process closes, minimises or zooms the window.
- Drawn controls are grouped under the accessible name *Window*. Each button has a name for screen readers, a visible focus ring, and the same hover symbols as macOS. The system's own shortcuts for closing, minimising and zooming keep working.
- No other window buttons exist anywhere in the window. A design or a build that shows a second set is wrong.

### Toolbar controls

The trailing toolbar controls (search, *Pause all*, *Ask Diwan*, and in guided flows the layout switch and language menu) follow one setting, **Toolbar labels** ([settings](settings.md#appearance)):

| Display | What shows |
|---|---|
| Icon and text (default) | The icon, the label and, where there is one, the shortcut key |
| Icon only | A round button with the icon; the label moves to the tooltip and stays the accessible name |

Every toolbar control is 36 high in both displays; *Icon only* is 36 × 36. Icons are 16, the gap between icon and label is 8. The breadcrumb is text and does not change.

The toolbar ends with two round buttons, Notifications and Side workspace, and the sidebar's show and hide control is the same button; they are icon only in both displays ([shell panels](shell-panels.md#toolbar-buttons), proposed). When a panel leaves the page under 880 wide, the page's toolbar uses *Icon only* whatever the setting says ([shell panels](shell-panels.md#panel-area-and-resizing)).

### Window states

| State | What changes |
|---|---|
| Normal | As the table above |
| Sidebar collapsed | The sidebar is the 72 rail; content starts at x 96 and takes the freed width ([12 §5.1](../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop)) |
| Maximised and full screen | The window fills the display: corner radius 0 and no window shadow. Sidebar inset, toolbar position and backdrop are unchanged and scale with the window. The window controls stay visible, so the way out is always on screen |
| Narrow (under 1200) | Auto-collapse, as [12 §5.1](../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop) |

## Backdrop

The backdrop is the artwork between the window's `bg/canvas` fill and its content. The owner chooses it in **Settings › Appearance › Background** ([settings](settings.md#appearance)); it is stored on this device.

| Style | What it is | Notes |
|---|---|---|
| **Glow** (default) | Three soft colour glows, one in each of three corners | The look of every window drawn before this page |
| **Waves** | The Diwan wave wallpaper: a soft base, two glows, five thin rings and three layered waves | Vector artwork; colours are tokens, so it has a light and a dark form |
| **Your image** | A picture the owner picks from this machine | Shown to fill the window, under a veil (`backdrop/scrim`) that keeps text and glass readable |
| **Plain** | No artwork | Only `bg/canvas` |

Rules for every style:

- It never changes layout. Sidebar, toolbar and content sit where they sit with *Plain*.
- It mirrors in Arabic: the artwork flips with the sidebar, so the strongest colour stays behind the sidebar.
- It follows the colour mode. No style has a separate light and dark asset; the tokens change.
- Text contrast is measured on `bg/canvas` and on the glass surfaces above the backdrop, which is what the design system guarantees ([12](../12-design-system-and-brand.md)). The built-in styles keep that guarantee. For *Your image* the veil is what keeps it: at 55% (light) and 50% (dark) of the canvas colour, and 90% when a high-contrast theme is on.
- Reduce motion has nothing to stop: no backdrop moves.

### Glow geometry

On the 1440 × 900 reference, scaled with the window. Each is an ellipse with a 200 blur (*Blur/Ambient*), clipped by the window.

| Glow | Token | Position (x, y) | Size |
|---|---|---|---|
| Start, top | `glow/iris` | −260, −300 | 980 × 700 |
| Start, bottom | `glow/teal` | −240, 520 | 820 × 620 |
| End, top | `glow/rose` | 900, −340 | 820 × 560 |

### Your image

- **Picking.** *Browse…* opens the system file picker. PNG, JPEG and WebP are accepted. The app copies the file into its own data folder for this device and shows that copy; it never keeps a path into the owner's folders and never loads a remote address.
- **Limits (confirmed by the owner, 16 November 2026).** A file over 20 MB, a picture over 8192 px on either side, or a file whose content is not one of the three formats is refused with a message that names the reason. The type is read from the file's content, not its name.
- **Privacy.** The image stays on this device. It is not sent to the server, not synchronised to other devices, not included in a shared run, and not in a support bundle.
- **Replacing and removing.** Picking again replaces the copy. *Remove* deletes the copy and returns to *Glow*.
- **Failure.** If the copy is missing or cannot be decoded at start, the window shows *Glow* and Settings says the image could not be loaded; the app still starts.

## Tokens

New variables in the Figma **Color** collection, each with a value per mode. They are not in `packages/tokens` yet (DIW-892). Values are the brand colour named, at the opacity shown.

| Token | Light | Dark | High contrast |
|---|---|---|---|
| `glow/iris` | petal iris #7B6CF6 at 20% | 28% | 5% |
| `glow/teal` | petal teal #2EB8C4 at 14% | 18% | 5% |
| `glow/rose` | petal rose #F2709C at 11% | 16% | 5% |
| `backdrop/scrim` | canvas (ink/50) at 55% | canvas (ink/950) at 50% | 90% |
| `wallpaper/base-start`, `base-end` | iris/50 → iris/100 | ink/950 → brand plum | as light or dark |
| `wallpaper/glow-1`, `glow-2` | iris/400 at 45%, teal/200 at 35% | iris/600 at 55%, teal/300 at 28% | as light or dark |
| `wallpaper/ring` | iris/600 at 6% | white at 5% | as light or dark |
| `wallpaper/wave-1-start`, `-mid`, `-end` | iris/200 90%, iris/100 80%, teal/100 70% | iris/500 55%, iris/300 45%, teal/200 35% | as light or dark |
| `wallpaper/wave-2-start`, `-mid`, `-end` | iris/400 75%, iris/300 70%, teal/200 60% | iris/800 85%, iris/500 75%, teal/300 55% | as light or dark |
| `wallpaper/wave-3-start`, `-mid`, `-end` | iris/600 55%, iris/400 50%, teal/300 45% | iris/950 90%, iris/600 80%, teal/400 60% | as light or dark |
| `wallpaper/edge-1`, `edge-2` | white at 85%, 60% | white at 35%, 25% | as light or dark |

New effect styles: *Blur/Ambient* (layer blur 200), *Blur/Soft* (layer blur 160, inside the wallpaper), *Glass/Bar* (background blur 30), *Shadow/Accent* and *Shadow/Pressed* (buttons; recorded in [20](../20-component-coverage.md#desktop-window-and-appearance-parts-1516-november-2026)).

The colour names above (iris, teal, rose, plum) are the palette the Figma library uses today. `packages/tokens` still carries the earlier palette ([12 §2](../12-design-system-and-brand.md#2-tokens)); DIW-899 decides the export.

## Design source

Figma *Diwan — Design System* (`JxR18l6GTSHFpcfXbFd2I2`), published on 17 November 2026. The assembled window is the *App Shell* part, and every desktop screen is an instance of it: [app shells](app-shells.md). Node ids and variant counts are in [20](../20-component-coverage.md#desktop-window-and-appearance-parts-1516-november-2026).

- Page **App Shell**: section *Desktop window* `563:2919` (Window Controls, Tray Menu, the shortcut map, the window rule and 20 example windows: icon and text, icon only, wallpaper backdrop, sidebar collapsed, full screen, each in English and Arabic, light and dark; the same section holds 60 more for [shell panels](shell-panels.md#design-source)) and section *Window Backdrop* `606:7092`.
- Page **Foundations · Themes & accents**: section *Appearance controls* `610:2036` (Theme Card, Accent Swatch, Backdrop Card and four assembled Appearance panels).

## Proposed strings

Not in the [glossary](../glossary.md) or the catalogs yet: each enters the glossary in the same commit as its catalog keys (DIW-896, DIW-897), after the check in [19 §6](../19-voice-and-copy.md). They are the strings drawn in the design.

| Where | English | Arabic |
|---|---|---|
| Setting | Background | الخلفية |
| Options | Glow · Waves · Your image · Plain | توهّج · أمواج · صورتك · سادة |
| Action | Browse… | استعراض… |
| Helper | Pick a built-in background or browse for an image on this machine. PNG, JPG or WebP. The image stays on your machine. | اختر خلفية جاهزة أو استعرض صورة من جهازك. PNG أو JPG أو WebP. تبقى الصورة على جهازك. |
| Setting | Toolbar labels: Icon and text · Icon only | to be written with DIW-896 |
| Toolbar search | Search or ask… | ابحث أو اسأل… |

## Security

- The picked image is untrusted input. It is decoded by the renderer's image decoder only, displayed as a CSS background or an `<img>`, and never parsed by app code. SVG is not accepted, so no script or external reference can arrive in it.
- The main process validates the path it is handed by the file picker, copies the bytes into the app's data folder under a name the app generates, and gives the renderer only that copy, through a channel the main process controls. The renderer never receives an arbitrary file path or general `file:` access ([14](../14-security-and-privacy.md)).
- Size and dimension limits are enforced before the copy is shown, and a refusal fails closed to *Glow*.

## Acceptance evidence

What a delivery must show; each task in the [plan](../superpowers/plans/2026-11-16-desktop-window-and-backdrop.md) names its own.

- The same end-to-end screenshots of the window on macOS, Linux and Windows, in English and Arabic, light and dark: one set of window controls, in the sidebar, at the documented positions in expanded and collapsed modes.
- Closing, minimising and zooming work from the drawn controls, from the keyboard and from the system's shortcuts on Linux and Windows; the window drags from the documented areas and resizes from its edges.
- Toolbar labels: both displays, every control 36 high, the label present as the accessible name in *Icon only*.
- Each backdrop style in both modes and both directions; contrast of text on glass over the wallpaper and over a bright and a dark test image, with the veil.
- An oversized file, a wrong-type file renamed to `.png`, and a deleted copy each give the documented message and leave *Glow*.
- Maximised and full screen: no radius, no shadow, controls visible.

## Decisions

Stated by the owner on 15–16 November 2026:

1. One window design on every desktop system; no system title bar; one set of window controls, in the sidebar.
2. Toolbar controls have two displays, *Icon and text* and *Icon only*, at one height.
3. The window glow comes from colour tokens, with light and dark values.
4. The wave wallpaper from the Mockups file is a built-in backdrop, and the owner can browse for an image on their machine.
5. Collapsed-sidebar and full-screen windows are part of the design set.

## Open

- **Names** in code: decided by the owner on 16 November 2026 — neutral names, the product name in one place ([ADR-0022](../adr/0022-product-name-in-one-place.md)). The **palette** export follows the library as published (DIW-919).
- **Dim and blur for *Your image*.** The library has no slider part, so the veil is fixed. A control is a later design task (DIW-898).
- **States of a picked image** (replace, remove, refused file) are specified here and not yet drawn (DIW-898).
- **A neutral control style** for Linux and Windows in place of the macOS-style dots: not asked for; one library part if it is.

## Out of scope

Backdrops for the web client, iPhone, iPad and Android; animated or video backdrops; a backdrop per workspace or per project; synchronising the image between devices; the theme editor ([settings](settings.md#appearance), DIW-814).

</details>

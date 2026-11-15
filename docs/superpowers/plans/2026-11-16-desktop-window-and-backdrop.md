# Desktop window and backdrop Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** the desktop window looks and behaves the same on macOS, Linux and Windows: one set of window controls in the sidebar, toolbar controls with two displays at one height, and a backdrop the owner can choose (Glow, Waves, Plain or their own image), in English and Arabic, light and dark.

**Spec:** [desktop window](../../platform/desktop-window.md) (FR-109). Decision: [ADR-0020](../../adr/0020-one-desktop-window-on-every-os.md). The Background and Toolbar labels settings are in [settings › Appearance](../../platform/settings.md#appearance).

**Plan status:** proposed on 16 November 2026 from the owner's stated direction (15–16 November). The design is drawn in the design system and not published ([design handoff](../../design/HANDOFF.md#desktop-window-backdrop-and-appearance-controls-2026-11-16)). No task is approved and nothing is built. DIW-899 is a decision and goes first.

**Architecture:** no new container, store or service. The window is the existing Electron main process and renderer ([containers](../../architecture/containers.md)). The choices are per-device preferences, stored where theme and language already are (`preferences.json` in the data folder, [03](../../03-architecture.md)); the picked image is a file beside them. Nothing reaches the server.

## What exists today

Checked on 16 November 2026 against `main` (17254bb).

| Area | Today | Source |
|---|---|---|
| macOS window | Hidden system title bar; the system's window buttons are placed inside the sidebar and moved on sidebar mode, resize and language | `apps/desktop/src/main/main.ts` (`titleBarStyle: "hiddenInset"`, `windowButtonPosition`), [12 §5.1](../../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop) |
| Sidebar modes | Expanded 272, collapsed 72, auto-collapse under 1200 | [12 §5.1](../../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop), DIW-016 |
| Linux and Windows | No build runs yet; builds and runtime are approved | DIW-888–890 |
| Theme mode | System, light, dark per device | [13](../../13-tech-stack.md), S09 |
| Themes and accents | Figma variables only; code tokens and pickers owed | DIW-779, DIW-781 |
| Backdrop, Toolbar labels, drawn window controls | Do not exist in code or in any earlier document | — |

## Global constraints

- **One design.** A platform difference is a tested branch in the product ([desktop platforms plan](2026-11-14-desktop-platforms-and-e2e-vms.md#global-constraints)). No task adds a system title bar or a second set of window controls.
- **Per device, never to the server.** Backdrop, the picked image and Toolbar labels are per-device preferences ([settings](../../platform/settings.md#where-each-setting-is-stored-and-enforced)). A test asserts no request carries them.
- **Tokens only.** Every colour comes from a token; no hex value in `packages/ui` or `apps/desktop`. Names come from Figma code syntax ([13](../../13-tech-stack.md)).
- **Both languages, both modes.** Every UI change ships EN-LTR and AR-RTL snapshots in light and dark; logical CSS properties only; strings by [19](../../19-voice-and-copy.md), with new terms in the [glossary](../../glossary.md) in the same commit as their catalog keys.
- **The contrast guarantee holds** over every built-in backdrop, asserted by tests, as it is for themes ([settings plan](2026-11-11-settings.md#global-constraints)).
- **No dependency is added.** If a task finds it needs one, it stops and says why.
- **The picked image is untrusted input** ([spec › Security](../../platform/desktop-window.md#security)).

## Order

```mermaid
flowchart LR
  T899["DIW-899<br/>decide names and palette"]
  T892["DIW-892<br/>glow, wallpaper and scrim tokens"]
  T893["DIW-893<br/>Window Backdrop in the app shell"]
  T896["DIW-896<br/>Toolbar labels,<br/>36 high controls"]
  T897["DIW-897<br/>Background setting<br/>and image picking"]
  T894["DIW-894<br/>window chrome on Linux"]
  T895["DIW-895<br/>window chrome on Windows"]
  T898["DIW-898<br/>design follow-ups"]
  T889["DIW-889<br/>runtime on Linux"]
  T890["DIW-890<br/>runtime on Windows"]
  T781["DIW-781<br/>Appearance settings"]
  T780["DIW-780<br/>Settings shell"]

  T899 --> T892 --> T893 --> T897
  T781 --> T897
  T780 --> T896
  T898 --> T897
  T889 --> T894
  T890 --> T895
  T893 --> T894
  T893 --> T895

  classDef other stroke-dasharray: 5 5
  class T889,T890,T781,T780 other
```

Dashed tasks belong to other plans. DIW-896 and DIW-898 can start as soon as they are approved; DIW-894 and DIW-895 can run in parallel.

## DIW-899: Decide the names and palette the code uses

> **Decided by the owner on 16 November 2026:** neither name. Code and configuration use neutral names, and the product name lives in one brand configuration ([ADR-0022](../../adr/0022-product-name-in-one-place.md), [neutral names plan](2026-11-16-neutral-names.md)). The token export this task gates is DIW-919, with the `--ds-*` prefix. The text below is kept as the record of the question.

**Why first:** the Figma library now carries the new brand name, a new palette (iris, teal, leaf, sun, rose, plum) and `--eg-*` code syntax. The repository, `packages/tokens` and every document say Diwan, `--dw-*` and the earlier palette ([12 §2](../../12-design-system-and-brand.md#2-tokens), [13](../../13-tech-stack.md)). The token generator takes every name from Figma, so the next export would rename every token in the code.

- [ ] **1.** The owner decides: the repository adopts the Figma names and palette (a rebrand task of its own: README, [12](../../12-design-system-and-brand.md), [13](../../13-tech-stack.md), glossary, `packages/tokens`, `packages/ui`, i18n keys, fonts), or the Figma code syntax returns to `--dw-*` until then.
- [ ] **2.** Record the decision in [12](../../12-design-system-and-brand.md) and, if the product name changes, as an ADR; open the tasks it creates.
- **Evidence:** the decision recorded; Figma code syntax and `packages/tokens` agree on one prefix.
- **Out of scope:** doing the rebrand.

## DIW-892: Glow, wallpaper and scrim tokens

**Depends on:** DIW-899. High-contrast values also need the theme modes from DIW-779.

### Files and ownership

`packages/tokens` (the Figma export, the generators and their tests). No other package.

### Interfaces

Adds, with a light and a dark value each: `glow/iris`, `glow/teal`, `glow/rose`, `backdrop/scrim`, and the sixteen `wallpaper/*` tokens in the [spec](../../platform/desktop-window.md#tokens). All are colours with alpha. No existing token changes.

### Acceptance cases

- [ ] The export contains the twenty tokens with WEB and iOS code syntax; the generator's existing checks pass (no missing syntax, no duplicate name, no broken alias).
- [ ] CSS, TypeScript and Swift outputs carry the alpha of each value in both modes; a test reads back `glow/iris` light as 20% and dark as 28%.
- [ ] `wallpaper/base-start` and `wallpaper/base-end` resolve through their primitives, not as raw values.

### Implementation steps

- [ ] **1.** Export the variables from the design system file after the library is published (DIW-898 step 6).
- [ ] **2.** Confirm the generators emit colours with alpha per mode; add the case to the generator tests before changing anything.
- [ ] **3.** Regenerate; commit the generated outputs with the export.

### Failure and recovery boundary

A token without code syntax or with a broken alias fails the build, as today. Nothing ships half-exported.

## DIW-893: Window Backdrop in the app shell

**Depends on:** DIW-892.

### Files and ownership

`packages/ui` (a `WindowBackdrop` component and its styles), `apps/desktop/src/renderer` (the shell places it once), their tests and e2e screenshots.

### Interfaces

`WindowBackdrop` takes `style: "glow" | "waves" | "image" | "plain"` and, for `image`, a source the main process provides. It renders behind all content, takes no pointer events, and is hidden from assistive technology.

### Acceptance cases

- [ ] With no preference the window shows *Glow*: three glows at the [documented geometry](../../platform/desktop-window.md#glow-geometry), scaled with the window, clipped by it.
- [ ] *Plain* shows only `bg/canvas`. *Waves* shows the wave artwork coloured only by `wallpaper/*` tokens.
- [ ] In Arabic the artwork is mirrored. In dark mode every style uses its dark values with no second asset.
- [ ] Sidebar, toolbar and content positions are identical across the four styles (a layout snapshot test).
- [ ] Text on glass over *Glow* and *Waves* meets the contrast guarantee in both modes (the same check the themes use).
- [ ] Maximised and full screen: the backdrop fills the window; nothing else moves.

### Implementation steps

- [ ] **1.** Build *Glow* and *Plain* from CSS on the tokens (blurred ellipses, or one layered radial gradient if it matches the design within the snapshot tolerance).
- [ ] **2.** Add the wave artwork as one SVG exported from the library part *Window Backdrop* (Style=Wallpaper), with every fill and stroke a CSS variable.
- [ ] **3.** Place it in the shell; add the four-variant snapshots (EN and AR, light and dark) for each style.

### Failure and recovery boundary

An unknown or unreadable preference falls back to *Glow*. The backdrop can never block the window from rendering.

## DIW-894: Window chrome on Linux

**Depends on:** DIW-889, DIW-893, and ADR-0020 accepted.

### Files and ownership

`apps/desktop/src/main` (window creation, the window-action handlers and the preload script's narrow window API), `packages/ui` (`WindowControls`), the Linux e2e.

### Interfaces

Preload exposes exactly: `window.close()`, `window.minimise()`, `window.toggleZoom()`, and an event with the window state (normal, maximised, full screen). The main process accepts these only from the app's own window and partition, as the existing IPC does.

### Acceptance cases

- [ ] The window has no system title bar and one set of controls, in the sidebar, at the positions in [12 §5.1](../../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop) for expanded and collapsed, mirrored in Arabic.
- [ ] Each control works by pointer and by keyboard, has an accessible name in both languages, and shows a focus ring.
- [ ] The window drags from the documented areas, resizes from every edge and corner, and the system's close, minimise, maximise and tiling shortcuts work in the tested session (GNOME on Wayland first, as the [platforms plan](2026-11-14-desktop-platforms-and-e2e-vms.md#risks) names).
- [ ] Normal: 26 radius and the window shadow where the compositor allows; maximised and full screen: no radius, no shadow. What the tested compositor does not allow is recorded as a platform limit with its screenshot, not hidden.
- [ ] `pnpm e2e --os linux` passes with the same window tests macOS runs.

### Implementation steps

- [ ] **1.** Write the window tests first from the spec, against macOS, so the same tests define the behaviour.
- [ ] **2.** Create the frameless window on Linux; mark drag regions and controls in CSS (`app-region`), keeping every control outside a drag region.
- [ ] **3.** Add the preload API and handlers, validated like the existing IPC ([14](../../14-security-and-privacy.md)).
- [ ] **4.** Render `WindowControls` where macOS has the system buttons; reuse `windowButtonPosition`.

### Failure and recovery boundary

If the window state event is missed, the controls still act on the real window state read at click time. A refused IPC call does nothing and is logged; it never closes or resizes the wrong window.

## DIW-895: Window chrome on Windows

**Depends on:** DIW-890, DIW-893, and ADR-0020 accepted.

Same files, interfaces and tests as DIW-894, with these additions:

- [ ] Snap layouts and Aero Snap work (dragging to an edge, Win + arrow keys), and the maximise control shows the snap flyout if Windows 11 offers it to a frameless window; if it cannot, that is recorded as a platform limit with the reason.
- [ ] The system menu (Alt + Space) opens and its commands work.
- [ ] `pnpm e2e --os windows` passes with the same window tests.

### Failure and recovery boundary

As DIW-894.

## DIW-896: Toolbar labels and one control height

**Depends on:** DIW-780 for the place in Settings; the control behaviour can land first behind the preference's default.

### Files and ownership

`packages/ui` (toolbar search, *Pause all*, *Ask Diwan*, layout switch, language trigger), `packages/i18n` (the setting's strings), the renderer's preference store.

### Interfaces

Per-device preference `toolbarLabels: "iconAndText" | "iconOnly"`, default `iconAndText`. Each toolbar control takes a `display` prop from it.

### Acceptance cases

- [ ] Every toolbar control is 36 high in both displays; *Icon only* is 36 × 36; icons are 16; the gap is 8.
- [ ] In *Icon only* each control keeps its label as the accessible name and shows it in a tooltip with the shortcut.
- [ ] The preference survives a restart and never appears in a request to the server.
- [ ] Snapshots: both displays in EN and AR, light and dark, sidebar expanded and collapsed.

### Implementation steps

- [ ] **1.** Bring the three main controls to 36 high (today the design had 40, 36 and 34; the library is corrected).
- [ ] **2.** Add the `display` prop and the preference; add the setting to Appearance when DIW-781 lands, with glossary terms.

### Failure and recovery boundary

An unknown value reads as `iconAndText`.

## DIW-897: Background setting and image picking

**Depends on:** DIW-893, DIW-781 (Appearance settings), DIW-898 steps 1–3 (the picked-image states drawn).

### Files and ownership

`apps/desktop/src/main` (file picking, validation, the copy in the data folder, and the preload API), the Appearance section in the renderer, `packages/ui` (`BackdropCard`), `packages/i18n`.

### Interfaces

Per-device preference `backdrop: "glow" | "waves" | "plain" | "image"`, default `glow`. Preload exposes `backdrop.pickImage()` (opens the system picker, returns accepted or a refusal reason) and `backdrop.removeImage()`. The renderer never receives a path.

### Acceptance cases

- [ ] The four choices and *Browse…* appear as cards with one selected; the choice applies at once and survives a restart.
- [ ] PNG, JPEG and WebP are accepted; a file over the size limit, a picture over the dimension limit, and a file of another type renamed to `.png` are each refused with a message naming the reason, in both languages. The type is read from content.
- [ ] The app shows its own copy; deleting or moving the original changes nothing. *Remove* deletes the copy and selects *Glow*.
- [ ] The veil (`backdrop/scrim`) is applied over the image; text on glass meets the contrast guarantee over a white and a black test image in both modes.
- [ ] A missing or undecodable copy at start shows *Glow* and a message in Settings; the app starts.
- [ ] No request to the server carries the preference or the image; the image is absent from export archives, shared runs and support bundles.

### Implementation steps

- [ ] **1.** Tests first for the refusals and the fall-back.
- [ ] **2.** Main process: picker, content sniffing, limits, copy under a generated name, removal.
- [ ] **3.** Renderer: the cards, the states, the strings (glossary first).

### Failure and recovery boundary

Every failure leaves the previous choice in place or falls back to *Glow*; a half-written copy is written to a temporary name and renamed, so a crash never leaves a broken image selected.

## DIW-898: Design follow-ups in the design system

A design task: status in [`docs/design/HANDOFF.md`](../../design/HANDOFF.md), not here.

- [ ] **1.** Draw the picked-image states in *Backdrop Card* and the Appearance panel: image chosen, replace, remove, and the three refusals.
- [ ] **2.** Add a picture icon to the icon set and use it on *Your image*.
- [ ] **3.** Decide whether *Your image* gets dim and blur controls; if so, add a Slider part first.
- [ ] **4.** Dark boards for Foundations · Icons, Tokens and Bilingual & RTL.
- [ ] **5.** Primitives for the colour-vision and high-contrast values that are raw in the Color collection (about 60); make *Shadow/Accent* follow the accent.
- [ ] **6.** Review the overlapping parts listed in the [handoff](../../design/HANDOFF.md#desktop-window-backdrop-and-appearance-controls-2026-11-16), then publish the library.
- [ ] **7.** Bring the eight guided-flow windows on the Flows page and the Desktop App file's frames in line with the 16 content gutter and the Window Backdrop part.

## Risks

| Risk | Mitigation |
|---|---|
| A frameless window loses system behaviour (snap, tiling, the system menu, rounded corners, shadow) on some compositors | Each is an acceptance case with a screenshot; what a platform cannot do is recorded as a limit, not worked around silently |
| The next token export renames every token | DIW-899 goes first |
| A large blurred backdrop costs frame time on low-power GPUs | Measure in the Linux and Windows VMs in DIW-893; a single pre-blurred gradient is the fallback if it matches the snapshots |
| The owner's image makes text unreadable | The veil, tested against a white and a black image; high-contrast themes raise it to 90% |

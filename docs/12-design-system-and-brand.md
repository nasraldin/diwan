# 12 · Design system & brand

[Session architecture](diwan/session-chat.md) · Provide safe accessible block fallbacks.

[Workspace architecture](diwan/ui-design.md) · Use typed token resolution, accessible variants and bounded layout primitives.

## Visual contract

Keep the Diwan name, bilingual identity and [brand assets](../brand/README.md). The [style contract](diwan/workspaces.md) lets the user choose layout, density, typography, motion, theme and visual variants independently. Preserve readable Arabic shaping, LTR technical spans, accessible focus and trusted action semantics. A renderer may implement tokens differently. No historical design file is required to create a new style.

<details>
<summary>Earlier design and beta reference · retained for traceability only</summary>

## 1. Figma files

| File | Role |
|---|---|
| [Diwan — Design System](https://www.figma.com/design/JxR18l6GTSHFpcfXbFd2I2) | **Published library**: tokens, styles, components, brand, bilingual rules |
| [Diwan — Notch](https://www.figma.com/design/95jc4vO80BbLmGU7KTux93) | Sole notch feature file: activity cases, startup and settings; consumes the shared library |
| [Diwan — Desktop App](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU) | Desktop screens (1440 × 900) |
| [Diwan — iOS & iPadOS](https://www.figma.com/design/QdwuJKU1XuAwM1mKcXFUMS) | iPhone (402 × 874) and iPad (1032 × 1376 / 820 × 1180) side by side per screen + system surfaces |
| [Diwan — Android (Phone & Tablet)](https://www.figma.com/design/djJVhNVMkKRFw7wMwjyLU6) | On hold (Phase 6) — phone 412 × 917, tablet 1280 × 800 |
| [Diwan — Web](https://www.figma.com/design/ZFszKuWVvrpmZtWZzb3Pf7) | Responsive web + pairing |
| [Diwan — Mockups](https://www.figma.com/design/dlphG7gLp1ALTUU8nTCTpu) | **Separate presentation library**: device frames (MacBook 1440×920 with `Language=English/Arabic` and `Screen` / `Screen AR` swaps, iPhone 402×874, iPad 820×1180 portrait/landscape, Browser window Light/Dark × LTR/RTL), each with a `Screen` instance-swap property; macOS Desktop screen in English and Arabic (mirrored menu bar, Readex Pro); bilingual placeholders; EN and AR scenes; cover. Uses the Design System; the Design System never uses it |

Product files **only** use library components and variables. A new pattern is added to the library first.

Since 17 November 2026 a screen in a product file is one shell instance from the library (App Shell, Web Shell or Setup Panel) with only its own content on top, and the product name and the assistant's name are each one variable in the library: [app shells](platform/app-shells.md).

Mockups and device chrome never go into the Design System. Put a screen into a device by making the screen a component of the device's display size and swapping the device's `Screen` property; do not stretch devices. The MacBook matches the Notch file geometry (display 1336×836 at 52, 36; camera housing 184×20); hide the camera housing when a Notch surface is drawn on top.

## 2. Tokens

| Collection | Modes | Contents |
|---|---|---|
| Primitives | Value | `white`, `ink/*`, `lapis/*`, `saffron/*`, `emerald/*`, `rose/*`, `violet/*`, `indigo/*` (66) — hidden from pickers |
| Color | Light · Dark | `bg/*`, `status/*`, `text/*`, `icon/*`, `border/*`, `material/*`, `chat/*`, `tile/*`, `chart/*` (70 semantic tokens) |
| Dimension | Default | `space/0…64` (2-pt grid), `radius/xs…full`, `layout/*` (27) |
| Language | English · العربية | `font/sans` and per-style `type/<style>/line-height` and `letter-spacing` (51). Direction is not a variable: it is the `Direction` variant (§4) and `dir` in code. |

Code syntax is set on every variable, and `packages/tokens` takes every name from it ([13 §3](13-tech-stack.md)):

| Collection | WEB | iOS |
|---|---|---|
| Primitives | `var(--ds-ink-50)` | none (Swift exposes semantic colours only) |
| Color | `var(--ds-bg-canvas)` | `Color.dw.bgCanvas` |
| Dimension | `var(--ds-space-16)` | `CGFloat.dw.space16` |
| Language | `var(--ds-display-lh)`, `var(--ds-display-ls)`, `var(--ds-font-sans)` | `dwLanguage.displayLineHeight`, `dwLanguage.fontSans` |

A new variable needs both names before the export; the generator fails without them.

### Status colours (never invent new ones)

| Status | Token |
|---|---|
| Running | `status/running` (lapis) |
| Needs you | `status/needs-you` (saffron) |
| In review | `status/review` (violet) |
| Done | `status/done` (emerald) |
| Failed | `status/failed` (rose) |
| Queued, Paused | `status/idle` (ink) |

## 3. Typography

| Use | Font | Notes |
|---|---|---|
| English UI | **Readex Pro** | Regular, Medium, SemiBold, Bold |
| Arabic UI | **Readex Pro** | Same weight names; taller line heights; letter-spacing 0 |
| Code, IDs, costs, logs | **IBM Plex Mono** | Always LTR. Latin and numerals only: it has no Arabic glyphs, so Arabic running text is never set in it; identifiers and amounts inside Arabic text are isolated and may be mono |

**Decided by the owner on 18 November 2026** (DIW-942): one sans family for both languages, Readex Pro, and IBM Plex Mono for code. This replaces Geist and Geist Mono, which the library used until the redesign. Since DIW-943 the code ships them too. Older sections of this document and earlier design evidence name Geist because that was true when they were written.

**Font options.** The defaults above can be changed per device in Settings. The choices are the Figma *Font options* collection; `packages/tokens` emits each as `--ds-font-<role>-<name>`, and `data-font-ui-en`, `data-font-ui-ar`, `data-font-code` and `data-font-terminal` on the root element pick one per role (`--ds-font-default-<role>`). `--ds-font-sans` and `--ds-font-mono` start with the chosen font, so every text style follows the choice.

| Role | Default | Choices | Where the files come from |
|---|---|---|---|
| English interface | Readex Pro | Google Sans, Google Sans Flex, Roboto, Open Sans, Inter, Arimo, Noto Sans, Raleway, Rubik | Bundled (`@fontsource`, SIL OFL 1.1) |
| Arabic interface | Readex Pro | Google Sans, Rubik, Tajawal, Noto Sans Arabic, Zain | Bundled (`@fontsource`, SIL OFL 1.1) |
| Code | IBM Plex Mono | JetBrains Mono, Source Code Pro | Bundled (`@fontsource`, SIL OFL 1.1) |
| Terminal | CaskaydiaCove Nerd Font | Ten more Nerd Font Mono families ([terminal](platform/terminal.md#font)) | Installed on the Mac; not bundled. A missing one falls back to a bundled face with the same letterforms (Cascadia Mono, Fira Code, Source Code Pro) or to IBM Plex Mono |

Figma also lists Ubuntu (Ubuntu Font Licence, not on the [licence allowlist](../config/license-allowlist.txt)) and the expressive faces Momo Signature and Agrave Pro. Ubuntu is not offered. Momo Signature is bundled for `.dw-type-expressive` only; Agrave Pro is not bundled. Choosing a font never changes the Arabic-never-in-mono rule: the code and terminal choices are all Latin monospace faces.

Text styles: Display, Title/L/M/S, Body/M(+Strong), Body/S(+Strong), Caption(+Strong), Overline, Mono/M, Mono/S, and iOS sizes (Large Title … Caption). Switching the Language mode re-types every style.

## 4. Bilingual & RTL rules

1. **Direction is a variant, language is a mode.** Set `Direction=RTL` on components and the frame's Language mode to العربية.
2. **Mirror layout, not meaning.** Flip arrows, chevrons, back/forward, send and progress direction. Never flip checkmarks, clocks, play/pause, logos, charts' time axis labels or code.
3. **Code stays LTR** — branch names, task keys, file paths, commands, costs, inside bidi isolation.
4. **Western digits** (0–9) in both languages.
5. **No fixed-width labels.** Hug or Fill; Arabic strings may be 20–30% longer/shorter.
6. **Boards read right-to-left** in Arabic; sidebar on the right; notification panel on the left.
7. No uppercase/tracking for Arabic emphasis — use weight.

## 5. Components (library v0.2 — macOS 27 language)

Design language: **macOS 27 / iOS 27 Liquid Glass** — floating glass sidebar and inspector panes, toolbar controls on glass capsules (titles have no backing), capsule buttons and segmented controls, System Settings-style grouped lists with colour icon tiles, Messages-style conversation, diffused shadows. Glass is only for the functional top layer, never for content. Tokens: `material/glass`, `material/glass-thick`, `material/glass-edge`, `material/hairline`, `material/group`, `chat/*`, `tile/*`; effects `Glass/Pane`, `Glass/Control`, `Shadow/Window`; text styles Hero, Title/XL, Body/L.

**v0.3 review changes:** accent moved from lapis to **Diwan Indigo** (`indigo/600` #4B47E6 light, `indigo/500` #5F5CE8 dark — white text 6.3:1 / 5.0:1); `text/tertiary` raised to #5E6573 / #9AA1AE so every text tier passes 4.5:1; status badges carry an icon + word, never colour alone; primary buttons get a soft indigo shadow; the brand gradient is reserved for Diwan itself (avatar ring, setup progress, welcome glow).

Every directional component has `Direction=LTR|RTL`; colours follow the Color mode (Light/Dark). Code, keys, paths, diffs, terminal and money stay LTR. The Terminal part follows the theme like every other part (since 11 November 2026; before that it was always dark); Arabic text inside its left-to-right frame is specified in [terminal](platform/terminal.md).

| Page | Components |
|---|---|
| Icons | 94 functional icons, Hugeicons Stroke Rounded, 1.25 px stroke at 20 px (incl. Mic, Message, List, Ban, Hand, Paperclip, Package, Merge, Rocket, Commit, Flask, Arrow Up, Sliders and the 30 development glyphs in §5.2); 99 `Brand/*` marks with `Appearance=Light/Dark` (§5.2) |
| Buttons | Button (Primary · Secondary · Ghost · Danger × MD/SM × Default/Hover/Focus/Pressed/Disabled/Loading) |
| Badges & Chips | Status Badge (task, account and runner states), Avatar, Avatar Stack, Agent Chip, Tag, Kbd |
| Inputs & Controls | Autonomy Control, Input, Toggle, Checkbox, Progress, Progress Ring, Criteria Progress |
| Forms | Text Field (+ Validating/Success), Option Card, Segmented Control 2/3, Step Indicator, Password Strength, Select, Textarea, Radio, Chip, Chip Input, Colour Swatch, Icon Cell, Time Range, Date Range, Field Status, Code Block, Recovery Codes, Token Countdown, QR Block, Path Field, Tree Row |
| Navigation | Count Badge, Nav Item, Project Item, Tab (+ count) |
| Cards | Task Card (+ Blocked, Not ready, Handoff, Dragging), Task Card Compact, Approval Card (Pending, Deny with note, Decided, Expired), Approval Card Compact |
| Notifications | Notification Item (+ Selected, Reply), Channel Chip, Thread Count |
| Feedback & Overlays | Banner, Inline Alert, Toast, Empty State, Error State, Skeleton, Dialog (Confirm/Destructive), Side Sheet Header, Menu Item, Menu, Tooltip, Popover |
| App Shell | Sidebar (Mode=Expanded/Collapsed), Sidebar Flyout, Workspace Switcher, Sidebar Group Header, Runner Item, Breadcrumb, Toolbar Search, Pause Button, Ask Diwan Button, Panel Tabs, Command Result, Command Preview, Command Palette (the deprecated Icon Rail was removed on 2026-11-08) |
| Work | Column Header, Dispatcher Strip, Table Header Cell, Table Row, Run Row, Timeline Event, Diff File Row, Diff Line, Review Comment, Terminal, Acceptance Criterion, Evidence Row, Policy Line, Graph Node, Proposed Task Row, Chain Row |
| Assistant & Setup | Assistant Header, Confirmation Card, Source Chip, Answered By, Suggestion Chip, Setup Progress, Checklist Item, Provisioning Step, Project Card, Health Pill, Help Card, Repo Row, Template Tile |
| Usage & Settings | Account Meter, Scope Switcher, Override Indicator, Rule Row, Menu Bar Extra; KPI Tile and Bar Chart masters now live on Analytics & Appearance |
| Flows (ADR-0011) | Diwan Avatar, Capsule Button, Glass Icon Button, Layout Switch, Language Switch, Locale Trigger and Locale Menu, Mode Menu, Toolbar Controls, Chat Bubble, Composer, Step Item, Section Header, Settings Row, Panel Header, Preset Tile, Choice Card, So-far Item |
| iOS & iPadOS | Tab Bar, Large Title Nav, Bottom Sheet, Swipe Row, Push Notification (4 categories), Live Activity, Dynamic Island, Widget (Small/Medium/Lock Screen) |
| Product Patterns (unpublished) | Disclosure Row, Question Card, Attachment Chip, Device Session Row, Delivery Row, Registry Item, Budget Meter, Policy Resolution Row, Secret Field, Panel Shell |
| Analytics & Appearance (unpublished) | Theme Option Card, Period Filter, Key Value Row, Resource Meter, Metric Group, Branded Loading Surface, KPI Tile, Legend Item, Chart Tooltip, Chart Frame, Bar Chart, Line Chart, Donut Chart, Activity Heatmap |

The documentation-derived coverage audit is in [19 · Component coverage](20-component-coverage.md). The unpublished library now contains 153 public component families (icons/brand/archive excluded); Account Meter covers Active, Cooling, Exhausted, Disabled and Error. **Coverage · Review** shows the new patterns in both languages and themes. Full screens remain in the product design files.

Chart plots keep chronological order. Trend charts fit the full series within the plot when the date labels are sparse.

Desktop multiline form fields use the same label, typography, surface and focus states as a Text Field. A Textarea fits its form column and resizes vertically. The Assistant composer has its own glass surface for the message and its actions.

### 5.1 Sidebar modes and page layout (desktop)

The sidebar has two modes, both glass, on the start side (the end side in Arabic):

| Mode | Width | What shows |
|---|---|---|
| **Expanded** | 272 (`layout/sidebar-expanded`) | Workspace switcher, navigation with labels, projects, machines |
| **Collapsed** | 72 (`layout/sidebar-collapsed`) | Workspace tile, navigation icons (the active one on a raised tile), project colour tiles with a running dot, machine icons with a status dot; groups are separated by a short divider |

- **Toggle.** A sidebar button sits in the sidebar's top corner opposite the window controls (`Icon/Sidebar`, `Icon/Sidebar RTL` in Arabic). The shortcut is ⌘\. The choice is remembered per window.
- **Window controls.** The macOS window controls (52 px wide) sit inside the sidebar, 24 px from the top of the window, on the start side: left in English, right in Arabic. Expanded, they are 24 px from the window's start edge. Collapsed, they are centred over the rail, 18 px from the edge (8 + (72 − 52) / 2), which leaves 10 px on each side. In a narrow window the open overlay is the expanded sidebar, so they take the 24 px inset while it is open. The app moves them when the sidebar mode, the window size or the language changes.
- **Auto-collapse.** When the window is narrower than 1200 px (`layout/auto-collapse`), the sidebar collapses on its own and the toggle opens it as an overlay instead of pushing content.
- **Collapsed hover.** Hovering an icon shows a Tooltip with the label and shortcut. The Projects group opens a **Sidebar Flyout** with every project, running counts and *New project*. The flyout also opens with Enter and closes with Esc. Anchored menus stay within the window as it resizes, in both text directions.
- **Every part has `Mode=Expanded/Collapsed`:** Nav Item (40 × 40; a count turns into a dot), Workspace Switcher (tile only), Project Item (tile and dot), Runner Item (icon and status dot), Sidebar Group Header (divider).

- **Other desktop systems, toolbar and backdrop** *(proposed 16 November 2026)*. The window is the same on Linux and Windows, where the app draws these controls itself; the toolbar's two displays, the maximised and full-screen states and the window backdrop are in [desktop window](platform/desktop-window.md) ([ADR-0020](adr/0020-one-desktop-window-on-every-os.md)).

**Page content.** Content starts 16 px after the sidebar (`layout/content-gutter`): x 296 expanded, x 96 collapsed (mirrored in Arabic). When the sidebar collapses, the extra 200 px goes to the content:
- **Pages** fill the width available beside the sidebar, including reading pages, app-level views and design previews. A side-docked workspace reserves its own space. Side rails keep their width (Home rail 320, Run rail 320).
- **Overlays** (dialogs, the command palette, the wizard, the Assistant panel) don't move. Sheets keep their width and dock to the end edge.

### 5.2 Development glyphs and brand marks (unpublished · 2026-11-08)

The Icons page (`1:5`) has two kinds of icon. Keep them apart.

- **Functional glyphs** (`Icon/*`) say what something *is or does*: Code, Code Review, Merge Request, Merge Conflict, Compare, Fork, Tag, Release, Pipeline, Job, Issue, Bug, Security Check, Integration, File Code, Team, Handoff, API, MCP, Plugin, Skill, Workspace, Worktree, Database, Cloud, Offline, CPU, Memory, Disk, Activity were added to the existing grid (`4:7`). All 94 functional icons use **Hugeicons Stroke Rounded** (MIT) since 2026-11-08, chosen by the owner from a 12-family comparison (board removed after the decision; render kept in `design-evidence/NOTCH/icons/style-comparison.png`): 20 px grid, 1.25 px rounded stroke (Hugeicons' 1.5 at 24), bound to `icon/default`. The artwork was swapped inside the existing components, so names, keys and instance colour overrides are unchanged. RTL variants (Chevron Left, Arrow Left, Send RTL, Sidebar RTL) mirror their LTR icon. The Hugeicons name for each icon is in `design-evidence/NOTCH/icons/hugeicons-map.json`. Small icons may thicken the stroke for legibility: the 12 px icons in Status Badge use 1.5 px. Keyboard hints keep the ↵ and ⌘ characters as text; they are key labels, not icons.
- **Brand marks** (`Brand/<Product>`) say *whose* product it is. 99 marks in six groups (AI providers & agents, code hosts, editors/terminals/shells, platform/CI/quality, languages & frameworks, collaboration) live in the **Brand marks** frame (`256:14`). Every mark is a component set with `Appearance=Light` (light surfaces) and `Appearance=Dark` (dark surfaces and the notch, which is black in both themes).
- Brand artwork keeps its original geometry and colours. Monochrome brands use their black or white version. Dark-ink parts of colour marks use the brand's white reverse (AWS, Cypress, Sentry, Ansible, Bash, pnpm). Never tint a brand mark with a Diwan token, never mirror it in Arabic, never overprint a status dot or terminal badge on it.
- Semantics stay separate: GitHub ≠ Pull Request, GitLab ≠ Merge Request, Claude (provider) ≠ Claude Code (tool), OpenAI ≠ ChatGPT ≠ Codex. A CLI without its own emblem (Antigravity CLI, GitHub Copilot CLI) is a separate component that nests the product mark. ChatGPT uses the OpenAI Blossom, black or white only.
- Show a brand mark only where the product is actually known (the agent or provider on a run, the code host of a change request). Actions and content types use functional glyphs. A logo does not mean an integration exists.
- Review sheet with instances in both appearances: **Development icons · Review** (`259:74`). Sources, licences, checksums, component IDs and keys: [`design-evidence/NOTCH/icons/manifest.json`](design-evidence/NOTCH/icons/manifest.json).

### 5.3 Icon states (Icon Slot)

Use **Icon Slot** (Icons page) when an icon carries meaning or interaction colour. `Tone` = Neutral, Brand, Success, Warning, Danger, On accent; `State` = Default, Hover, Active, Disabled; `Icon` swaps the glyph. Colours come only from `icon/*` tokens: `icon/default`, `icon/hover`, `icon/accent`, `icon/accent-hover`, `icon/disabled`, `icon/success`, `icon/warning`, `icon/danger`, `icon/on-accent`. Neutral Active uses the brand accent; Disabled uses `icon/disabled` for every tone except On accent, which fades to 50 %. Brand marks never go in an Icon Slot.

### 5.4 Bilingual and Dark contract for every component

- Every component set with `Direction` has Arabic copy in its RTL variants. RTL variants set the Language collection to Arabic, so text bound to `font/sans` renders in Readex Pro. Text properties come in pairs (`Label` / `Label AR`): LTR reads the English one, RTL the Arabic one. When you override a label on an RTL instance, override the `… AR` property.
- Only identifiers stay Latin on an Arabic surface (docs/19 §4): task keys, project and product names, code, file names and the `EN` language toggle.
- Colours are tokens, so Dark follows the Color mode. Each component page has a `<Page> · Dark preview` frame built from instances; rebuild it after adding a component.
- Arabic letters in initial tiles are centred on their ink, not the text box: Readex Pro letters such as «ع» and «م» sit low, so RTL tiles add 10 px bottom padding.
- Each project has its own colour from `tile/*`, never a status colour: Ajrly `tile/teal`, Auvra `tile/orange`, Diwan `tile/indigo`, Homelab `tile/green`. Project Item and Project Card tiles use it in every view (sidebar, collapsed rail, flyout, cards).
- Collapsed rails: count and status dots sit outside the glyph or tile with at least a 1 px gap, mirrored in RTL; they never overlap the icon.

## 6. Brand

Diwan uses the five-petal **Bloom** in English and Arabic. The English wordmark is **Diwan** and the Arabic wordmark is **ديوان**. Use the language-specific lockup to preserve the spacing and reading order of the name and symbol.

The full-color symbol uses violet, pink, amber, green and teal petals with distinct overlap colors. Use the exported artwork at its original aspect ratio. The Design System provides monochrome alternatives, optically sized symbols and platform-specific app icons. Sizes, file locations and implementation guidance are in the [brand asset guide](../brand/README.md).

## 7. Unpublished foundation refinement · 2026-10-29

Task `DESIGN-REFINE` is a local tracking key for the owner's design-review request, not an assigned roadmap ticket. These edits are saved in the Figma library and remain unpublished. The focused foundation/component pass is ready for owner review on the **Refinement · Review** page; broader visual redesign follows that review.

| Change | Verified design evidence |
|---|---|
| Restore activity semantics | `status/running` aliases `lapis/500` (#4461D6) in Light and `lapis/300` (#8FA2EA) in Dark. Both Running badge masters use this foreground. |
| Separate status and action surfaces | New `bg/running-subtle` aliases `lapis/50` (#EEF1FC) / `lapis/900` (#1B2457); applied to both Running badge directions. Light foreground/background contrast is 4.74:1. |
| Readable dark hover | Dark `bg/accent-hover` now aliases `indigo/600` (#4B47E6), giving white text 6.28:1 rather than 2.97:1. The base brand accents are unchanged. |
| Visible control boundaries | `border/strong` aliases `ink/500` (#747C8A) in both themes; Light contrast on white is 4.21:1. This does not establish that every control uses the correct border token. |
| Neutral paused indicators | Menu Bar Extra Running LTR/RTL use `status/running`; Paused LTR/RTL use `status/idle`. Idle now aliases `ink/500` in Light and `ink/400` in Dark. |
| Equal button dimensions | All eight Secondary MD variants exclude inside strokes from auto-layout sizing: 36 px high, matching Primary MD. All eight Secondary SM variants use the same rule: 24 px high. Labels continue to hug their contents. These are desktop visual sizes, not mobile hit-area specifications. |
| Truthful account specimens | Cooling says “Cooling down” / “في فترة التبريد”; Exhausted says “Exhausted” / “نفد الرصيد”. Their footers wait for reset. Exhausted usage is 100%, consistent with its full meter. State-specific labels are detached from the misleading shared Active defaults. |
| Numeric typography | New `Mono/L` style uses Geist Mono SemiBold at 24/32 and is applied to all four KPI value layers. Both Estimate specimen values carry `≈` and bind to a dedicated `Estimated value` text property. Estimate notes explicitly identify uncertainty. |
| Button state contract | Button has 96 variants and Capsule Button has 72. Both expose Default, Hover, Focus, Pressed, Disabled and Loading. Existing variant IDs are preserved. Button defaults to Primary/MD/Default/LTR. Its documentation grid now matches rows and columns, including Loading headings. |
| Visible keyboard focus | Focus uses a separate, theme-bound `border/focus` outline with a gap around the control. Pressed has an inset depth cue. New state variants retain editable label/icon controls; loading Button labels now bind to the shared label property. |
| Capsule sizing | Glass variants exclude strokes from layout sizing, matching the other styles at 36 px MD / 44 px LG in English. Arabic specimens accommodate the Language collection's larger line heights. |
| Dimension bindings | Matched existing spacing and radius values to Dimension variables on 68 Work and 82 Flow component roots. Button/Capsule roots also use existing spacing/radius variables. Intentionally unmatched geometry was not rounded to another token. |
| Standalone controls | Input radius is bound to `radius/md` (8); Checkbox to `radius/xs` (4). Checkbox roots are 24 × 24 px; Toggle roots are 44 × 24 px. These are desktop targets; mobile sheets retain their larger action targets. |
| Bilingual usage specimens | Arabic labels and state-specific usage/reset properties are separate from English defaults. Active/Cooling/Exhausted bars and copy agree at 42% / 97% / 100%; full bars stop at the track boundary. |
| Approval typography and copy | Four RTL Approval Card variants use Arabic copy, with separate Arabic Title/Context/Policy properties so English defaults remain intact. Cost amounts use Geist Mono; Arabic cost ranges use LTR isolation. Nested buttons remain component instances. |
| Mobile RTL | Bottom Sheet now includes Medium/Large × LTR/RTL (four variants). Arabic sheets mirror the header, use Readex Pro, retain project identifiers in Geist Mono, and expose translated content/action properties. |
| Four-mode review | Four editable specimen boards cover EN/AR × Light/Dark using live library instances: buttons, capsule buttons, usage, controls, desktop approval and medium mobile approval. Each board contains 99 instances including nested instances and no image fills. |

Initial verification used the desktop variable editor and rendered canvas. Subsequent changes used the official Figma MCP directly, without Figma Agent or Figma AI generation. Structural checks returned the expected component counts and four review boards with no errors. All four final review renders were visually inspected, including a repair for clipped focus outlines and mixed language defaults. Font inspection returned Geist/Geist Mono for English and Readex Pro/Geist Mono for Arabic. Saved screenshots and scope are in [DESIGN-REFINE evidence](design-evidence/DESIGN-REFINE/README.md).

Contrast numbers above use the WCAG relative-luminance formula for the stated opaque colours. This is design evidence, not a runtime accessibility certification. At the time of this 2026-10-29 design pass, the checkout had no app code/package manifest, so runtime tests, lint, type-check and CI were not run. This is historical evidence; current source status is in the [roadmap snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot). The review specimens are not a replacement for full application screen/state snapshots.

Owner review is required before publication or the broader redesign. Full application compositions, the conversation action hierarchy, informational Toast material, and a library-wide interaction/accessibility audit remain separate follow-up work. No library was published.


## 8. Unpublished analytics and appearance · 2026-10-29

The owner approved the screenshot-derived additions. Twelve public families and extensions to Help Card, Disclosure Row, KPI Tile and Bar Chart now use the existing identity, bilingual modes, semantic surfaces, native logo/icons and linked controls. [Coverage and boundaries](20-component-coverage.md#screenshot-inventory-implementation--2026-10-29) and [the detailed asset/state contract](design-evidence/DESIGN-ANALYTICS/README.md) are the source of truth.

Use categorical `chart/*` colors for data series, not task status colors. Charts distinguish measured zero, no activity and unavailable data; the type's outer State selects the matching labels and units. Dates/time geometry remain LTR in Arabic, while non-time progress mirrors. Number styles remain Geist Mono; Comfortable KPI values use the new 32/40 style and Compact values keep 24/32. Estimates keep an approximation sign and uncertainty note without a misleading trend arrow.

Theme Option Card exposes selection independently of focus and disabled appearance. Period Filter composes Date Range and existing controls. Description List and Metric Group are linked compositions, not full product pages. Branded Loading Surface uses the current Diwan symbol and provides static startup/connection/progress/error states with implementation guidance for reduced motion and truthful progress.

Twenty **Analytics · Review** sheets cover both languages and themes, all chart data states, optional controls, long labels and 360px meter/compact-chart checks. Nothing is published. Runtime data binding, interaction/accessibility verification and broader screen redesign remain separate work.

The analytics and product-pattern additions follow the existing card hierarchy: radius/xl (16px) for card surfaces, radius/lg (12px) for clipped theme previews, radius/md (8px) for chart tooltips, and radius/xs (4px) on exposed bar tops only. Stacked joins stay flat. Neutral cards use material/group and material/hairline; grouped rows join inside a rounded parent. Focus outlines follow their container geometry, with inset header focus for grouped disclosures.

## 9. Audit & refinement v0.4 (2026-10-30)

Evidence came from scripted inspection of every component set in *Diwan — Design System* (154 sets, 19 text styles, 4 variable collections), contrast computed from resolved variable values in both modes, and rendered checks of Cards, App Shell, Flows and the S12 screens.

### What already works
- Token architecture: Primitives → semantic Color (Light/Dark) → Language (font family, line height, tracking per locale). Text contrast is AA or better everywhere: text/secondary 6.2 (light) and 8.2 (dark), text/tertiary 5.5 and 7.4, on-accent 6.3 and 5.0.
- Fonts are bound to the Language collection, so Readex Pro switches in automatically. Mono styles are deliberately unbound and stay Geist Mono in Arabic.
- Of 154 sets, 131 have Direction=LTR|RTL. Cards, charts and setup items have full state coverage: empty, loading, error and unavailable.
- Status semantics stay distinct across both modes: Running lapis, Needs you saffron, In review violet, Done emerald, Failed rose, Queued/Paused ink. The accent stays indigo #4B47E6 (light) and #5F5CE8 (dark).

### Findings → fixes (by impact)
| # | Impact | Finding (evidence) | Fix |
|---|---|---|---|
| 1 | P0 a11y | Text inputs used `border/default`, which is 1.18:1 against canvas, so the field boundary fails WCAG 1.4.11 (Input 8:96, Text Field 42:104, Select 81:924, Textarea 81:949, Chip Input, Time/Date Range, Path Field). | New `border/input` (ink/420 light 3.1:1, ink/520 dark 3.1:1 on group), applied to 26 resting field borders. |
| 2 | P0 a11y | Only Input, Text Field and Textarea had a focus state with a ring. 25 interactive sets had no Focus variant (Toggle, Checkbox, Radio, segmented controls, Choice Card, Preset Tile, Mode Menu, switches, Nav/Menu/Table rows, Composer…). The Focus/Ring style itself was lapis at 35% alpha. | Focus/Ring rebound to `border/focus` (5.9 and 6.5:1, 2 px). Added Focus variants to 33 sets and Disabled variants to 12 form controls. Rings follow the component radius. |
| 3 | P0 a11y | Status graphics on light canvas were below 3:1: Needs you 2.22, Done 2.81. | New primitives saffron/600 #C07C0C (3.2:1) and emerald/600 #1A9564 (3.5:1) for light. Dark is unchanged. |
| 4 | P0 RTL | 23 RTL variants still pointed right (Menu Item submenu chevron, Command Result, Dispatcher Strip, Checklist Item, Provisioning Step, Step Item, Status Badge "Skipped"). | Swapped to Chevron Left / Arrow Left in RTL. Brand glyphs (Telegram) are intentionally not mirrored. |
| 5 | P1 a11y | Interactive targets under 24 px: Radio 20, Breadcrumb 20, Override Indicator 16. | Minimum 24 px height (WCAG 2.2 target size). |
| 6 | P1 consistency | Glass on content: Recovery Codes, Empty State, Command Preview, Approval Card Compact, and the S12 inspector panel. | Opaque `material/group` + hairline (and Shadow/MD for the panel). Glass now stays on navigation and controls only: sidebar, toolbar controls, capsules, composer, menus, popovers, toasts and sheets. |
| 7 | P1 consistency | 192 text layers had no text style (Registry Item, Budget Meter, KPI Tile, charts, Secret Field, Question Card…). | Bound to the nearest style by size, weight and family. Mono stays Mono. |
| 8 | P1 consistency | Off-scale values: radii 1/3/5/7/9/11/13 and fractional (8.46…), 1,170 odd or fractional paddings and gaps, icons at 10/11/13/15/22/26 px. | Radii and spacing moved to the 2-px grid (230 radii, 1,170 spacings). Icons moved to the 12/14/16/18/20/24/28 scale (286 instances). |
| 9 | P1 consistency | Legacy duplicates used next to the Flows language: Button / Capsule Button, Input / Text Field, Option Card / Choice Card, Step Indicator / Step Item. | Legacy sets marked in their descriptions with the replacement to use. New screens use only the Flows components. (Tab was first listed here too; see #17.) |
| 10 | P2 tokens | 503 raw colours in QR Block, Terminal and iOS system surfaces (Live Activity, Dynamic Island, Widget). | Bound to the nearest primitive. 13 ANSI terminal colours stay raw on purpose. |
| 11 | P1 dark | The selected segment was darker than its track in dark mode (layout and language switches, segmented controls). | `material/selected` (white 22% in dark) plus a hairline edge. |
| 12 | P1 bindings | Text Field Success/Validating didn't bind Label/Value/Helper. Recovery Codes labels were fixed text. | Bound. Recovery Codes exposes `Download label` / `Copy label`. |
| 13 | P1 RTL | Run Row progress filled from the left in RTL (found on S01). | The fill starts on the right and is pinned to the end. |
| 14 | P1 tables | Table Row cells hugged their content, so Status, Agent and Cost didn't line up from row to row, and the row had no Priority, Size or Updated cells (S02 list view spec). | Fixed-width cells (Key 72 · Status 120 · Agent 180 · Priority 64 · Size 40 · Cost 64 · Updated 64), Title fills. New `Priority`, `Size` and `Updated` text properties. |
| 15 | P2 overflow | Task Card meta lines (activity, flag, change request, question) were single lines that ran past the card at board widths. | They fill the card width, wrap to 2 lines, then truncate. |
| 16 | P2 RTL | Skeleton had fixed bar widths and no Direction. | Bars are fluid; `Direction=LTR/RTL` variants added. |
| 17 | P1 semantics | Tab counts used the saffron *Needs you* fill, so “Runs 4” read as an alert. Tab was also marked legacy, though no other component offers 4+ section tabs. | Counts are neutral (`bg/muted` + `text/secondary`). Tab is current again: use it for section tabs inside one surface; Segmented Control is for 2–3 option toggles. |
| 18 | P2 hierarchy | Registry Item stacked five same-weight lines (name, kind, description, scope, version), so a skill took 166 px and the kind looked like body text. | Name and a neutral kind pill share the top line; scope and version share the meta line (version in `text/tertiary`). Height is now 100 px (LTR). |
| 19 | P1 data honesty | Budget Meter drew a fixed 70% bar, whatever the amounts said ($25.00 / $25.00 and $1.10 / $10.00 looked the same), and in RTL it filled from the left. | The bar is now a Progress instance, so the value and RTL come from Progress. Until the library is published, S08 uses a token-bound bar computed from the amounts. |
| 20 | P1 data honesty | KPI Tile always showed an up arrow, even next to “12% less than last week”. | New `Show trend icon` boolean, off by default; the delta text says the direction in words. |
| 21 | P2 RTL | Period Filter RTL kept its presets and navigation aligned to the left. | RTL variants align to the right. |
| 22 | P1 contrast | Toggle Off used `bg/muted`, so the track was 1.26:1 (light) and 1.04:1 (dark) against its card. It was practically invisible in dark mode (WCAG 1.4.11 needs 3:1). | Off track is `border/strong`: 4.21:1 in light, 3.55:1 in dark. Checkbox and Radio already used `border/strong`. |
| 23 | P2 copy | Preset Tile default said “PRs alone, ask to merge”. Scope Switcher RTL showed English labels (Global, Home). | “Opens change requests alone, asks to merge”. RTL labels are in Arabic (عام · العمل), and the example workspace is “Work”. |
| 24 | P2 icons | Every Command Result kind used the same pause icon. | Action ⚡ by default (screens swap it to match the verb), Task ▦, Navigate → (← in RTL), Ask ✦. |
| 25 | P1 friction | The Destructive Dialog always asked you to type a word (fixed English text: “Type ajrly to confirm”), even for reversible actions. | New `Show confirm field`, `Confirm field label` and `Confirm word` properties. Turn the field on only for data that can't be recovered. |
| 26 | P1 layout | The sidebar had one 272 px mode. On smaller windows content got squeezed, and Icon Rail (100 × 188) was an unused stub. | Sidebar set with Expanded and Collapsed modes, a `Mode` property on every sidebar part, the toggle icons, Sidebar Flyout and `layout/*` tokens (§5.1). Icon Rail was deprecated and was removed on 2026-11-08. |
| 27 | P2 docs | The *Bar Chart* board on Usage & Settings was empty: the Bar Chart and KPI Tile sets had moved to Analytics & Appearance and left a 4,808 px empty frame behind. | Empty board removed; the KPI board is now titled *Account Meter* and points to Analytics & Appearance; the Bar Chart description moved into the component. The *Analytics & Appearance* page moved up from below Archive to sit after Usage & Settings, and it now has a header and a titled, described section for each chart (Bar, Line, Donut, Heatmap, KPI and Metric, Resource Meter and Key Value Row, Period Filter, chart building blocks, Theme and Loading). |
| 28 | P1 RTL | 495 RTL variants had no Arabic Language mode, so their Arabic text fell back from Geist (Account Meter Disabled and Error rendered blank). Language-switch labels (عربي, العربية), mixed doc text and Arabic in Mono policy lines were also in Geist. | Every `Direction=RTL` variant sets Language = العربية, so `font/sans` resolves to Readex Pro. Fixed-language labels and Arabic runs in mixed text use Readex Pro directly. Re-scan: 0 Arabic glyphs outside Readex Pro in the library, and in the S12 and S10 desktop pages. |
| 29 | P1 publish | The publish dialog rejected Chart Frame and Account Meter as *Unused properties*. Account Meter defined a `Status` text property that no layer used (its status labels are fixed per state and language), and Chart Frame defined `Value` text properties on its Empty, Loading, Error and Unavailable variants, which show no value. | The five unused properties were deleted. A scan of every component and set in the library now finds no unused properties. |

Re-check after the fixes: 0 unstyled text, 0 odd spacing, 0 unmirrored RTL arrows, 0 interactive sets without Focus. The only raw colours left are the 13 ANSI terminal swatches.

### Rules that come out of the audit
- **Glass** only on navigation and control layers. Content (cards, panels, forms, code, lists) is opaque `material/group` or `bg/surface`.
- **Focus:** every interactive component has `State=Focus`, a 2 px `border/focus` ring outside the shape.
- **Scales:** radius 2·4·6·8·10·12·14·16·18·20·22·24·26·999; spacing on the 2-px grid; icons 12·14·16·18·20·24·28.
- **Field borders** use `border/input`, never `border/default`.

### Capsule Button alignment invariant

Capsule Button centres the visible content group on both axes, including fixed-width and parent-fill instances. This holds across all 72 existing variants, icon/key visibility and short/long labels. HUG-only specimens are insufficient: verify stretched instances as well. Product-specific materials consume this same family; never rescale text-bearing instances to obtain a control size. Notch-specific icon/type dimensions are defined in docs/22.

</details>

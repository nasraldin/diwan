# 12 · Design system & brand

## 1. Figma files

| File | Role |
|---|---|
| [Diwan — Design System](https://www.figma.com/design/JxR18l6GTSHFpcfXbFd2I2) | **Published library**: tokens, styles, components, brand, bilingual rules |
| [Diwan — Desktop App](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU) | Desktop screens (1440 × 900) |
| [Diwan — iOS & iPadOS](https://www.figma.com/design/QdwuJKU1XuAwM1mKcXFUMS) | iPhone (402 × 874) and iPad (1032 × 1376 / 820 × 1180) side by side per screen + system surfaces |
| [Diwan — Android (Phone & Tablet)](https://www.figma.com/design/djJVhNVMkKRFw7wMwjyLU6) | On hold (Phase 6) — phone 412 × 917, tablet 1280 × 800 |
| [Diwan — Web](https://www.figma.com/design/ZFszKuWVvrpmZtWZzb3Pf7) | Responsive web + pairing |

Product files **only** use library components and variables. A new pattern is added to the library first.

## 2. Tokens

| Collection | Modes | Contents |
|---|---|---|
| Primitives | Value | `ink/*`, `lapis/*`, `saffron/*`, `emerald/*`, `rose/*`, `violet/*` — hidden from pickers |
| Color | Light · Dark | `bg/*`, `status/*`, `text/*`, `icon/*`, `border/*` (40 semantic tokens) |
| Dimension | Default | `space/0…64` (4-pt), `radius/xs…full` |
| Language | English · العربية | `font/sans`, `direction`, per-style `line-height/*` and `letter-spacing/*` |

Code syntax is set on every variable (`var(--dw-…)`, `Color.dw.…`) so Dev Mode and the token export use the same names.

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
| English UI | **Geist** | Regular, Medium, SemiBold, Bold |
| Arabic UI | **Readex Pro** | Same weight names; taller line heights; letter-spacing 0 |
| Code, IDs, costs, logs | **Geist Mono** | Always LTR |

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

Every directional component has `Direction=LTR|RTL`; colours follow the Color mode (Light/Dark). Code, keys, paths, diffs, terminal and money stay LTR.

| Page | Components |
|---|---|
| Icons | 62 icons, 1.75 px stroke (incl. Mic, Message, List, Ban, Hand, Paperclip, Package, Merge, Rocket, Commit, Flask, Arrow Up, Sliders) |
| Buttons | Button (Primary · Secondary · Ghost · Danger × MD/SM × Default/Hover/Disabled/Loading) |
| Badges & Chips | Status Badge (task, account and runner states), Avatar, Avatar Stack, Agent Chip, Tag, Kbd |
| Inputs & Controls | Autonomy Control, Input, Toggle, Checkbox, Progress, Progress Ring, Criteria Progress |
| Forms | Text Field (+ Validating/Success), Option Card, Segmented Control 2/3, Step Indicator, Password Strength, Select, Textarea, Radio, Chip, Chip Input, Colour Swatch, Icon Cell, Time Range, Date Range, Field Status, Code Block, Recovery Codes, Token Countdown, QR Block, Path Field, Tree Row |
| Navigation | Count Badge, Nav Item, Project Item, Tab (+ count) |
| Cards | Task Card (+ Blocked, Not ready, Handoff, Dragging), Task Card Compact, Approval Card (Pending, Deny with note, Decided, Expired), Approval Card Compact |
| Notifications | Notification Item (+ Selected, Reply), Channel Chip, Thread Count |
| Feedback & Overlays | Banner, Inline Alert, Toast, Empty State, Error State, Skeleton, Dialog (Confirm/Destructive), Side Sheet Header, Menu Item, Menu, Tooltip, Popover |
| App Shell | Sidebar (Mode=Expanded/Collapsed), Sidebar Flyout, Workspace Switcher, Sidebar Group Header, Runner Item, Breadcrumb, Toolbar Search, Pause Button, Ask Diwan Button, Panel Tabs, Command Result, Command Preview, Command Palette (Icon Rail is deprecated) |
| Work | Column Header, Dispatcher Strip, Table Header Cell, Table Row, Run Row, Timeline Event, Diff File Row, Diff Line, Review Comment, Terminal, Acceptance Criterion, Evidence Row, Policy Line, Graph Node, Proposed Task Row, Chain Row |
| Assistant & Setup | Assistant Header, Confirmation Card, Source Chip, Answered By, Suggestion Chip, Setup Progress, Checklist Item, Provisioning Step, Project Card, Health Pill, Help Card, Repo Row, Template Tile |
| Usage & Settings | KPI Tile, Account Meter, Bar Chart, Scope Switcher, Override Indicator, Rule Row, Menu Bar Extra |
| Flows (ADR-0011) | Diwan Avatar, Capsule Button, Glass Icon Button, Layout Switch, Language Switch, Mode Menu, Toolbar Controls, Chat Bubble, Composer, Step Item, Section Header, Settings Row, Panel Header, Preset Tile, Choice Card, So-far Item |
| iOS & iPadOS | Tab Bar, Large Title Nav, Bottom Sheet, Swipe Row, Push Notification (4 categories), Live Activity, Dynamic Island, Widget (Small/Medium/Lock Screen) |

### 5.1 Sidebar modes and page layout (desktop)

The sidebar has two modes, both glass, on the start side (the end side in Arabic):

| Mode | Width | What shows |
|---|---|---|
| **Expanded** | 272 (`layout/sidebar-expanded`) | Workspace switcher, navigation with labels, projects, machines |
| **Collapsed** | 72 (`layout/sidebar-collapsed`) | Workspace tile, navigation icons (the active one on a raised tile), project colour tiles with a running dot, machine icons with a status dot; groups are separated by a short divider |

- **Toggle.** A sidebar button sits in the sidebar's top corner opposite the window controls (`Icon/Sidebar`, `Icon/Sidebar RTL` in Arabic). The shortcut is ⌘\. The choice is remembered per window.
- **Auto-collapse.** When the window is narrower than 1200 px (`layout/auto-collapse`), the sidebar collapses on its own and the toggle opens it as an overlay instead of pushing content.
- **Collapsed hover.** Hovering an icon shows a Tooltip with the label and shortcut. The Projects group opens a **Sidebar Flyout** with every project, running counts and *New project*. The flyout also opens with Enter and closes with Esc.
- **Every part has `Mode=Expanded/Collapsed`:** Nav Item (40 × 40; a count turns into a dot), Workspace Switcher (tile only), Project Item (tile and dot), Runner Item (icon and status dot), Sidebar Group Header (divider).

**Page content.** Content starts 16 px after the sidebar (`layout/content-gutter`): x 296 expanded, x 96 collapsed (mirrored in Arabic). When the sidebar collapses, the extra 200 px goes to the content:
- **Fill:** boards, tables, charts and grids stretch to the window edge (Board columns, Agents tables, Usage charts).
- **Reading pages** (Home, Task, Run, Settings, Plan, Workspace overview) grow up to a 1280 px content width (`layout/content-max`) and stay start-aligned. Side rails keep their width (Home rail 320, Run rail 320).
- **Overlays** (dialogs, the command palette, the wizard, the Assistant panel) don't move. Sheets keep their width and dock to the end edge.

## 6. Brand

The mark is a **D folded like a ribbon**, opening into a speech bubble whose open window shows an agent's two glowing eyes — *your council of agents, talking to you.*

| Asset | File |
|---|---|
| Symbol (color, ≥ 48 px) | `brand/svg/diwan-symbol-color.svg` |
| Symbol (small, 16–32 px) | `brand/svg/diwan-symbol-small.svg` |
| Mono ink / white | `brand/svg/diwan-symbol-mono-ink.svg`, `…-mono-white.svg` |
| App icon | `brand/svg/diwan-app-icon.svg`, PNG 16–1024 |
| Lockups EN/AR on light/dark | `brand/svg/diwan-lockup-{en,ar}-on-{light,dark}.svg` |

| Brand colour | Hex |
|---|---|
| Violet | `#B36BF5` |
| Blue | `#4B47E6` |
| Cyan | `#22D3EE` |
| Eye (Ocean) | `#007EC7` — 4.4:1 on white and on night |
| Night (app icon) | `#0B0F1A` |

Rules: the face is a transparent cut-out (never filled); don't recolour gradients, rotate, stretch, outline or add glow; on busy or colourful backgrounds use Mono White; minimum 16 px (Small) / 96 px lockup.

## 7. Audit & refinement v0.4 (2026-10-30)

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
| 26 | P1 layout | The sidebar had one 272 px mode. On smaller windows content got squeezed, and Icon Rail (100 × 188) was an unused stub. | Sidebar set with Expanded and Collapsed modes, a `Mode` property on every sidebar part, the toggle icons, Sidebar Flyout and `layout/*` tokens (§5.1). Icon Rail is deprecated. |
| 27 | P2 docs | The *Bar Chart* board on Usage & Settings was empty: the Bar Chart and KPI Tile sets had moved to Analytics & Appearance and left a 4,808 px empty frame behind. | Empty board removed; the KPI board is now titled *Account Meter* and points to Analytics & Appearance; the Bar Chart description moved into the component. The *Analytics & Appearance* page moved up from below Archive to sit after Usage & Settings, and it now has a header and a titled, described section for each chart (Bar, Line, Donut, Heatmap, KPI and Metric, Resource Meter and Key Value Row, Period Filter, chart building blocks, Theme and Loading). |
| 28 | P1 RTL | 495 RTL variants had no Arabic Language mode, so their Arabic text fell back from Geist (Account Meter Disabled and Error rendered blank). Language-switch labels (عربي, العربية), mixed doc text and Arabic in Mono policy lines were also in Geist. | Every `Direction=RTL` variant sets Language = العربية, so `font/sans` resolves to Readex Pro. Fixed-language labels and Arabic runs in mixed text use Readex Pro directly. Re-scan: 0 Arabic glyphs outside Readex Pro in the library, and in the S12 and S10 desktop pages. |

Re-check after the fixes: 0 unstyled text, 0 odd spacing, 0 unmirrored RTL arrows, 0 interactive sets without Focus. The only raw colours left are the 13 ANSI terminal swatches.

### Rules that come out of the audit
- **Glass** only on navigation and control layers. Content (cards, panels, forms, code, lists) is opaque `material/group` or `bg/surface`.
- **Focus:** every interactive component has `State=Focus`, a 2 px `border/focus` ring outside the shape.
- **Scales:** radius 2·4·6·8·10·12·14·16·18·20·22·24·26·999; spacing on the 2-px grid; icons 12·14·16·18·20·24·28.
- **Field borders** use `border/input`, never `border/default`.

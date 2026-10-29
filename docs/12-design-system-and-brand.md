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
| Buttons | Button (Primary · Secondary · Ghost · Danger × MD/SM × Default/Hover/Focus/Pressed/Disabled/Loading) |
| Badges & Chips | Status Badge (task, account and runner states), Avatar, Avatar Stack, Agent Chip, Tag, Kbd |
| Inputs & Controls | Autonomy Control, Input, Toggle, Checkbox, Progress, Progress Ring, Criteria Progress |
| Forms | Text Field (+ Validating/Success), Option Card, Segmented Control 2/3, Step Indicator, Password Strength, Select, Textarea, Radio, Chip, Chip Input, Colour Swatch, Icon Cell, Time Range, Date Range, Field Status, Code Block, Recovery Codes, Token Countdown, QR Block, Path Field, Tree Row |
| Navigation | Count Badge, Nav Item, Project Item, Tab (+ count) |
| Cards | Task Card (+ Blocked, Not ready, Handoff, Dragging), Task Card Compact, Approval Card (Pending, Deny with note, Decided, Expired), Approval Card Compact |
| Notifications | Notification Item (+ Selected, Reply), Channel Chip, Thread Count |
| Feedback & Overlays | Banner, Inline Alert, Toast, Empty State, Error State, Skeleton, Dialog (Confirm/Destructive), Side Sheet Header, Menu Item, Menu, Tooltip, Popover |
| App Shell | Workspace Switcher, Sidebar Group Header, Runner Item, Breadcrumb, Toolbar Search, Pause Button, Ask Diwan Button, Panel Tabs, Icon Rail, Command Result, Command Preview, Command Palette |
| Work | Column Header, Dispatcher Strip, Table Header Cell, Table Row, Run Row, Timeline Event, Diff File Row, Diff Line, Review Comment, Terminal, Acceptance Criterion, Evidence Row, Policy Line, Graph Node, Proposed Task Row, Chain Row |
| Assistant & Setup | Assistant Header, Confirmation Card, Source Chip, Answered By, Suggestion Chip, Setup Progress, Checklist Item, Provisioning Step, Project Card, Health Pill, Help Card, Repo Row, Template Tile |
| Usage & Settings | Account Meter, Scope Switcher, Override Indicator, Rule Row, Menu Bar Extra; KPI Tile and Bar Chart masters now live on Analytics & Appearance |
| Flows (ADR-0011) | Diwan Avatar, Capsule Button, Glass Icon Button, Layout Switch, Language Switch, Mode Menu, Toolbar Controls, Chat Bubble, Composer, Step Item, Section Header, Settings Row, Panel Header, Preset Tile, Choice Card, So-far Item |
| iOS & iPadOS | Tab Bar, Large Title Nav, Bottom Sheet, Swipe Row, Push Notification (4 categories), Live Activity, Dynamic Island, Widget (Small/Medium/Lock Screen) |
| Product Patterns (unpublished) | Disclosure Row, Question Card, Attachment Chip, Device Session Row, Delivery Row, Registry Item, Budget Meter, Policy Resolution Row, Secret Field, Panel Shell |
| Analytics & Appearance (unpublished) | Theme Option Card, Period Filter, Key Value Row, Resource Meter, Metric Group, Branded Loading Surface, KPI Tile, Legend Item, Chart Tooltip, Chart Frame, Bar Chart, Line Chart, Donut Chart, Activity Heatmap |

The documentation-derived coverage audit is in [19 · Component coverage](19-component-coverage.md). The unpublished library now contains 153 public component families (icons/brand/archive excluded); Account Meter covers Active, Cooling, Exhausted, Disabled and Error. **Coverage · Review** shows the new patterns in both languages and themes. Full screens remain in the product design files.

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

Contrast numbers above use the WCAG relative-luminance formula for the stated opaque colours. This is design evidence, not a runtime accessibility certification. No app code/package manifest exists in this checkout, so runtime tests, lint, type-check and CI were not run. The review specimens are not a replacement for full application screen/state snapshots.

Owner review is required before publication or the broader redesign. Full application compositions, the conversation action hierarchy, informational Toast material, and a library-wide interaction/accessibility audit remain separate follow-up work. No library was published.


## 8. Unpublished analytics and appearance · 2026-10-29

The owner approved the screenshot-derived additions. Twelve public families and extensions to Help Card, Disclosure Row, KPI Tile and Bar Chart now use the existing identity, bilingual modes, semantic surfaces, native logo/icons and linked controls. [Coverage and boundaries](19-component-coverage.md#screenshot-inventory-implementation--2026-10-29) and [the detailed asset/state contract](design-evidence/DESIGN-ANALYTICS/README.md) are the source of truth.

Use categorical `chart/*` colors for data series, not task status colors. Charts distinguish measured zero, no activity and unavailable data; the type's outer State selects the matching labels and units. Dates/time geometry remain LTR in Arabic, while non-time progress mirrors. Number styles remain Geist Mono; Comfortable KPI values use the new 32/40 style and Compact values keep 24/32. Estimates keep an approximation sign and uncertainty note without a misleading trend arrow.

Theme Option Card exposes selection independently of focus and disabled appearance. Period Filter composes Date Range and existing controls. Description List and Metric Group are linked compositions, not full product pages. Branded Loading Surface uses the current Diwan symbol and provides static startup/connection/progress/error states with implementation guidance for reduced motion and truthful progress.

Twenty **Analytics · Review** sheets cover both languages and themes, all chart data states, optional controls, long labels and 360px meter/compact-chart checks. Nothing is published. Runtime data binding, interaction/accessibility verification and broader screen redesign remain separate work.

The analytics and product-pattern additions follow the existing card hierarchy: radius/xl (16px) for card surfaces, radius/lg (12px) for clipped theme previews, radius/md (8px) for chart tooltips, and radius/xs (4px) on exposed bar tops only. Stacked joins stay flat. Neutral cards use material/group and material/hairline; grouped rows join inside a rounded parent. Focus outlines follow their container geometry, with inset header focus for grouped disclosures.

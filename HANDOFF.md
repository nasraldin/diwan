# HANDOFF — Diwan desktop screens (DIW-001 … DIW-015)

Branch: `design/DIW-001-s12-first-run`. Figma: *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`) and *Diwan — Design System* (`JxR18l6GTSHFpcfXbFd2I2`).

## Done
- **Audit v0.4** of the design system: findings and fixes are in [12 §7](docs/12-design-system-and-brand.md), rows 1–28. The rules that came out of it are in the same section.
- **Voice and copy rules** in [19](docs/19-voice-and-copy.md), linked from CLAUDE.md, AGENTS.md, README, glossary and conventions.
- **Screens** (every row in EN·Light · EN·Dark · AR·Light · AR·Dark; frame maps are in each spec):

  | Screen | Page | Section | Rows |
  |---|---|---|---|
  | S12 First run & sign-in | 00a | see S12 spec | 14 sections |
  | S14 Workspace overview | 00b | `66:2718`, `67:1882`, `69:9127` | 12 |
  | S15 New project | 00c | `73:2`, `74:3240`, `75:6163` | 13 |
  | S16 Assistant | 09 | `77:2` | 10 |
  | S01 Home | 01 | `79:2` | 6 |
  | S02 Board | 02 | `100:798` | 7 |
  | S03 Task detail | 03 | `100:20681` | 9 |
  | S05 Approval | 03b (new page) | `100:93046` | 6 |
  | S04 Run | 04 | `101:53202` | 8 |
  | S06 Notifications | 07 | `103:93010` | 9 |
  | S07 Agents | 04 | `105:8191` | 6 |
  | S08 Usage | 05 | `109:3873` | 6 |
  | S09 Settings | 06 | `113:188` | 14 |
  | S10 Command palette | 08 | `119:2` | 6 |
  | S11 Plan proposal | 02b (new page) | `120:2089` | 7 |

- **Arabic spelling sweep:** tanwīn al-fatḥ goes on the letter before the alif. Applied to every default string in the design system and to the desktop file.
- **RTL fix:** `row()` in the stored builder lib already mirrors children in RTL. Screen scripts no longer flip rows a second time. S02, S03, S04 and S05 were rebuilt after this fix.

- **Sidebar modes (DIW-016):** every desktop frame with an app sidebar now has the sidebar toggle. Each screen (S01–S11, S14–S16) has a *Sidebar collapsed* row in all four variants, showing how its content reflows. S01 also has a row with the hover tooltip and the projects flyout. The rule is in [12 §5.1](docs/12-design-system-and-brand.md). Builders read the shared `mode` flag (`collapsed`); `runC` builds a collapsed row from any screen script.

## Waiting on the owner
- **Publish the design system library.** Until then, the desktop file can't use these fixes:
  - Title/XL (frames carry a `wantStyle` marker and fall back to Display)
  - `material/selected` (dark switches)
  - Focus and Disabled variants
  - RTL Run Row progress
  - Account Meter
  - Table Row with aligned cells plus Priority, Size and Updated
  - Task Card meta wrapping
  - Fluid and RTL Skeleton
  - Neutral Tab counts
  - Registry Item hierarchy
  - Budget Meter on Progress
  - KPI trend icon off
  - Period Filter RTL
  - Toggle off-track contrast
  - Preset Tile and Scope Switcher copy
  - Command Result icons
  - Dialog confirm field
  - Sidebar set (Expanded/Collapsed), `Mode` on Nav Item, Workspace Switcher, Project Item, Runner Item and Group Header, Sidebar Flyout, `Icon/Sidebar` and `Icon/Sidebar RTL`, `layout/*` tokens
- After the publish:
  - Update library instances in the desktop file.
  - Swap the Title/XL fallbacks.
  - Build the S02 **List view** row.
  - Remove the local overrides that only existed to stand in for the fixes (Tab count fills, skeleton bar widths, Key Value row fills, budget bars, Toggle off fills, hidden KPI arrows, Dialog confirm fields). Swap the hand-built collapsed rails and flyouts for the Sidebar and Sidebar Flyout components, and delete the *Local stand-ins* page.

## Next
- Every desktop screen (S01–S12, S14–S16) is designed. Next is the iOS and iPadOS file (`QdwuJKU1XuAwM1mKcXFUMS`): S13 system surfaces, then the iPhone and iPad versions of each screen. Android is on hold.

## Decisions
- Board: any column collapses to a rail. Backlog and Done start collapsed, so five working columns fit beside the sidebar.
- Tab is the section-tab component again. Segmented Control is for 2–3 option toggles.
- Copy says “change request”, not “PR”. In Arabic, signed diff numbers are written as words.
- A locked policy hides *Always allow here*.
- Arabic prefixes never join a Latin word or a tatweel. Signed numbers and mixed amounts are written as words or bidi-isolated.
- Every chart, bar and ring is drawn to its real values, and totals add up across a screen.

## Open questions
- None.

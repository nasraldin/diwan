# HANDOFF — Diwan desktop screens (DIW-001 … DIW-009)

Branch: `design/DIW-001-s12-first-run`. Figma: *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`) and *Diwan — Design System* (`JxR18l6GTSHFpcfXbFd2I2`).

## Done
- **Audit v0.4** of the design system: findings and fixes are in [12 §7](docs/12-design-system-and-brand.md), rows 1–17. The rules that came out of it are in the same section.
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

- **Arabic spelling sweep:** tanwīn al-fatḥ goes on the letter before the alif. Applied to every default string in the design system and to the desktop file.
- **RTL fix:** `row()` in the stored builder lib already mirrors children in RTL. Screen scripts no longer flip rows a second time. S02, S03, S04 and S05 were rebuilt after this fix.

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
- After the publish:
  - Update library instances in the desktop file.
  - Swap the Title/XL fallbacks.
  - Build the S02 **List view** row.
  - Remove the local overrides that only existed to stand in for the fixes (Tab count fills, skeleton bar widths, Key Value row fills).

## Next
- S06 Notifications, then S07 Agents, S08 Usage, S09 Settings, S10 Command palette, S11 Plan proposal (and S13 iOS where relevant). Android is on hold.

## Decisions
- Board: any column collapses to a rail. Backlog and Done start collapsed, so five working columns fit beside the sidebar.
- Tab is the section-tab component again. Segmented Control is for 2–3 option toggles.
- Copy says “change request”, not “PR”. In Arabic, signed diff numbers are written as words.
- A locked policy hides *Always allow here*.

## Open questions
- None.

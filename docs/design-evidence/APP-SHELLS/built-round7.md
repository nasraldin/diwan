# Design System — round 7 defect fixes (19 Nov 2026)

File `JxR18l6GTSHFpcfXbFd2I2`. I did not publish. Session `2b561aca-53f4-402c-b9a3-c471c655fb04`, scripts in `/home/claude/work/ds8/`, log `/home/claude/work/ds/round7-log.md`.

- No set was renamed or deleted, and no variant key changed. All test frames were removed.
- The Desktop file `hSP2B27tqrvRslqODuVMeU` was only read.
- **The library was published during this run** by someone else. Table Cell, Table Header Cell, Key Value Row, Table Header Row, Table Row Header and Icon/Arrow Down were CURRENT when I checked, so that publish already carries items 1 and 2. See §5 for what the next publish must carry.

## 1. Sort arrow position (Table Cell, Table Header Cell)

**The rule:** the edge the label is aligned to stays on the column's value edge. The arrow sits 4 px from the label, on the side away from that edge:

- Align=Start: after the label (right of it in LTR, left of it in RTL).
- Align=End: before the label (left of it in LTR, right of it in RTL).

**Table Cell `738:10742`** (key `1b7231db67487268c4091e7e103544e3aba23f28`):
- I reordered the 24 sorted End variants of `Content=Header` (`825:196` to `825:368`, every Width × Asc/Desc × LTR/RTL with Align=End).
  - LTR is now [arrow, label]. Before, the arrow sat on the value edge.
  - RTL is now [label, arrow].
- Start variants and Sort=None were already correct.

**Table Header Cell `85:1024`** (key `4a812bf81887c38ceb8e24df94713c9eea71dd0f`):
- In the 8 sorted variants (`85:1007/1013/1018/1023`, `844:1522/1526/1530/1534`) the arrow was pinned to the far side of the cell, because the label filled the cell. In the board header that put the Title arrow 12 px from "Status", and the Cost arrow right after "Size".
- The label now hugs its text: one line, max width 152, then an ellipsis. The arrow is next to it.
- The row is aligned MIN when the aligned edge is on the left and MAX when it is on the right.
- Sort=None is unchanged: the label still fills the cell and wraps to 2 lines.

**New icon: Icon/Arrow Down `865:90122`** (key `f2cd82d1078dd983e3b087a93eeb07e1b1c1d094`):
- It sits on Foundations · Icons, cell `865:90121`, next to Arrow Up.
- It is the Arrow Up glyph mirrored vertically, with a 1.25 stroke, round caps and the stroke bound to icon/default.
- Descending used Icon/Chevron Down while Ascending used Arrow Up. All 28 Descending sort icons (24 in Table Cell, 4 in Table Header Cell) are now Arrow Down: 12 px, stroke 0.75 bound to `2:83`, the same as Ascending.

**Descriptions** of Table Cell and Table Header Cell now state the rule. I removed the escaped-entity garbage (`&amp;amp;quot;`) from Table Header Row `815:526`. Figma escapes `'` and `"` in descriptions, so leave them out.

**Verified:**
- I measured all 84 header variants of both sets (every Align × Sort × Direction × Width). The label edge equals the content edge in all 84, the arrow is on the away side and 4 px from the label. 0 failures.
- Test instances of Table Row Header (Title Asc, Cost Desc) and Table Header Row (Columns=4; cell 1 Asc, cell 4 End Desc), in LTR and RTL, Light and Dark: the label edges equal the cell edges. I looked at the screenshot.

**Consumers after update:** nothing to do. A sorted Table Header Cell needs at least label + 16 px (+12 px padding); a longer label is ellipsized at 152 px.

## 2. Key Value Row `137:2146`, Layout=Inline (key `8a3800e8b8b471498456db310f864d97ce296b19`)

**What I measured in Desktop** (Body/S label, Body/M Strong value):
- The 310 px rows are Run Details (page 04: 488 instances) and Settings (24).
- Longest values at 310: «يحتاج إلى تسجيل الدخول» 157 px and "Codex · ChatGPT Pro" 142 px.
- Longest labels at 310: "Tools and instructions" 136 px and «الأدوات والتعليمات» 102 px.
- Other row widths: Task detail 592, Usage 386, Languages 858.

**Why a fixed pixel label width doesn't work:**
- To keep the 157 px value on one line at 310, the label must be ≤ 117 px.
- At 440, that would wrap labels that fit today.

**Change:**
- The `Key and value` frame of all 6 Inline variants (`137:2098/2102/2114/2118/2130/2134`) is now a **grid**: 1 row × 2 columns, label 2fr : value 3fr (40 / 60 of the width after the gap).
- The column gap is bound to `2:98` (12). The row hugs its content. The children fill their cells and are vertically centred.
- RTL has the columns reversed (value, label), matching its child order.
- Label column / value column:

| Row width | Before | After |
|---|---|---|
| 310 | 137 / 137 | 110 / 164 |
| 440 | 202 / 202 | 162 / 242 |

- Heights at 440 are unchanged (44/46). Property links are intact. The description is updated.

**Verified** with 22 EN and 18 AR rows of real Desktop text at 310, 386 and 440, in Light and Dark (I looked at the screenshots):
- 310: every Run Details value stays on one line. No label is cut. "Tools and instructions" now wraps to 2 lines (row 44→60). "apps/server/AGENTS.md" wrapped before and still does.
- 440: nothing wraps.
- The library's only Inline uses are 6 loose instances on Analytics & Appearance at 440; none of them wraps.

**Consumers after update:**
- Nothing to set.
- Known change at 386 (Usage & Credits): "Waited for your answers" and "Handed off after a limit" now wrap to 2 lines (label column 140, was 175). Arabic labels at 386 fit. If that is not acceptable, widen that panel to ≥ 404 px.

## 3. Provider avatar (Avatar `7:61`, key `f78ed73b3812eb149f3dc3298faffc87473ec9e9`): library already correct

**The library:**
- The tile is bg/surface and follows the theme.
- Each Mark's `Appearance` is bound to the STRING variable **brand/appearance** `637:67578` (Color collection: "Light" in every Light mode, "Dark" in every Dark mode). Every Brand/* instance in library components is bound to it: the sweep found 0 static ones.
- In Light, Dark and High contrast · Dark, every provider shows the matching appearance. Switching Provider gives one mark. I looked at the screenshots.

**The Codex mark:**
- Its white rounded plate appears in both appearances.
- The source file, lobe-icons `codex-color.svg` @ea434b9, starts with a `fill="#fff"` rounded square. So the plate is Codex's own brand tile.
- I left it, because the brand rule says to keep original colours.

**The Desktop symptom is in the consumer file (page 04, read-only):**
- Avatar tile fills are overridden there:
  - Codex → bg/inverse ×56. This gives the dark tile in Light and the light tile in Dark.
  - Claude → bg/warning-subtle ×64
  - Gemini → bg/accent-subtle ×44
  - OpenCode → bg/success-subtle ×8
- On dark screens, marks were swapped by hand to a fixed Appearance=Dark, which overrides the binding.

**Library change:** Avatar description only (documents brand/appearance; entity garbage removed).

**My mistake, fully reverted:**
- Before I found brand/appearance, I added "Mark (dark)" layers bound to new booleans `theme/is-dark` / `theme/is-light` (`870:310/311`). In Dark mode, switching provider then showed two marks.
- I removed both layers and both variables and restored the Mark visibility. I checked the screenshot again afterwards.
- I cannot tell whether the publish that happened during this run included that state.

**Consumers after update:**
- On every Avatar instance, reset the tile fill override and the Mark `Appearance` override, or the swapped `Brand/*` override. All other pages need the same check.

## 4. Sweep

Property-link sweep of Table Cell (168 variants), Table Header Cell (12), Key Value Row (12), Avatar (14), Table Header Row (14) and Table Row Header (2): 0 gaps and 0 unreferenced properties.

## 5. Publish status (886 components: 852 CURRENT, 33 CHANGED, 1 UNPUBLISHED)

**My test changed some statuses.** I edited the Icon/Arrow Down description and restored it exactly, to see whether a description edit marks dependents. It does, and the status stays CHANGED after an exact restore. So these show CHANGED with content identical to the published version: Icon/Arrow Down, Table Cell, Table Header Cell, Table Row, Table Row Header, Table Row Generic, Table Header Row, Run Row, Review Comment, Chain Row.

**Changed by the Avatar description edit** (Avatar plus every part that contains it): Avatar, Agent Chip, Avatar Stack, Task Card, Task Card Compact, Digest Card, Approval Card, Notification Item, Notifications Panel, Machine Details, Sidebar, Account Row, App Shell, Web Shell, Account Meter, iPad Shell, Mobile/Run Card.

**CHANGED from earlier rounds:** Theme Card, Inline Alert, Period Filter, Branded Loading Surface, iOS/Dynamic Island, iOS/Nav Bar.

**UNPUBLISHED:** `.Chart/Plot` `135:1106`, which is private.

**Publish next:** at least Avatar and all its dependents, so that consumers get the reverted Avatar whatever the mid-run publish carried.

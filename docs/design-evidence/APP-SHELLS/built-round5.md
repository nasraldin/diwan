# Design System — round 5 defect fixes (18 Nov 2026)

File `JxR18l6GTSHFpcfXbFd2I2`. Not published. Session `d3de63f4-4df1-4831-9445-a47e7079538b`, scripts in `/home/claude/work/ds6/`. No set renamed or deleted, no existing variant key changed (Table Cell variants renamed `…, Sort=None` only — same keys). New properties default to the old look.

Root cause found for the Code Block / Locale Row class: variants made by `clone()` lose every `componentPropertyReferences` on their layers (confirmed again this round on the 48 new Table Cell Sort variants, rebound in the same round). Any future clone-built variant must be rebound.

## 1. Code Block `82:1021` (key `e4a3e4e26a2d985e5bded5dc22d3dcbc264af5a6`)
- `State=Default, Direction=RTL` `813:28017` and `State=Copied, Direction=RTL` `813:28023`: code text now bound to `Code#82:18` (same as LTR). LTR exposes no other property (language label: none exists; Copied is the `State` variant). Description updated.
- Desktop: the 6 text overrides set on AR Code Blocks in round 4 can stay (same value) or be cleared.

## 2. Locale Row `477:33200` (key `ebe30e8bdf6067eec9eb121c156c2b41f6f8844c`)
- All 8 `Selection=Radio` variants (`813:28416, 813:28439, 813:28462, 813:28484, 813:28506, 813:28529, 813:28552, 813:28574`): bound as in the matching `Selection=None` variant — Native name `#477:0`, Name `#477:9`, Code `#477:18`, Info `#787:9` (LTR) / Info AR `#787:18` (RTL), Show info `#787:0`, Show progress `#787:27`, Percent → Progress label `#787:36` / Progress label AR `#787:45`, Show actions `#787:54`, Show delete `#813:7`, Show separator `#477:27` (80 bindings).
- New BOOLEAN `Show tag#824:0` (default true) → `Tags` visibility, and `Show menu#824:17` (default true) → `More` (⋯) visibility, bound in all 16 variants (existing instances unchanged).
- Selected state: nested `Radio` is exposed; `Selected=true` on it (tested). Picker recipe: Selection=Radio, Show tag off, Show menu off, Show info on for the direction line. Description updated.

## 3. Table sort
- **Table Cell** `738:10742` (key `1b7231db…3f28`): new variant axis `Sort` = `None` (all 120 existing variants, names appended `, Sort=None`, keys unchanged) | `Ascending` | `Descending`, only for `Content=Header`: 48 new variants `825:180…825:368` (every Align × Direction × Width). Arrow = clone of Table Header Cell's sort icon (Ascending Icon/Arrow Up `46:128`, Descending Icon/Chevron Down `4:60`, 12 px, same colour), 4 px after the label on its trailing side (right in LTR, left in RTL). In the Sort variants the label hugs up to the cell width − 16 (Fill/240: 224, 160: 144, 120: 104, 80: 64; Hug: none), then ellipsis; the arrow stays next to the label (first version put it at the cell's far end, where it read as belonging to the next column — screenshot — changed). Header label bound to `Header label#815:97` / `Header label AR#815:194` (rebound after clone). Set grew 814 → 902; section items below shifted, no overlap.
- **Table Header Row** `815:526` (key `6e931208354fb96f605c7342c7a59d1c32f18694`): cells `Cell 1…N` were already exposed nested instances; consumers set `Sort` on the sorted cell. Description updated. Tested Columns=4 EN/AR: Profile ↑, Last updated ⌄.
- Not changed: **Table Header Cell** `85:1024` keeps its arrow at the cell's far end (round 4 decision); Desktop Profiles/Usage headers can move to Table Header Row + Sort.

## 4. Board list row = **Table Row** `85:1115` (key `038bf50b1c8b73feea0c7eeada6700968caeaaf7`, 8 variants)
- Measured with the header style (Caption Strong, 12 px padding each side) and the row value styles, EN and AR: labels Key 23/40, Status 37/31, Agent 36/33, Priority 45/38, Size 25/33, Cost 27/37, Last updated 77 / «آخر تحديث» 58; values Priority «متوسطة»/Medium 51, Updated «قبل ساعتين» 68.
- Fixed cell widths now: Key 72, Status 120, Agent 180, Priority 64→72, Size 40→60, Cost 64, Updated 64→104; Title (fill) 298→230 at 1040. No sort-arrow allowance (board headers have no sort); a sorted header label would ellipsize.
- Consumers: Desktop Board List header cells must be set to the same widths (Priority 72, Size 60, Updated 104) — they are local frames in Desktop.
- Other rows with fixed columns (sweep of all 260 sets: hug text wider than its fixed container): only **Android/Dialog** `557:465` RTL «إيقاف مؤقت» 79 in an 80 button → both variants' `Button` frames now hug with min width 80 (RTL Pause 103, others unchanged).

## 5. Agent Chip `15:173` (key `92c6b888e3d1479a067f71e004bb8b51c330b2e0`, 4 variants)
- `name` hugs (no truncation), `role` fills (1 line, ellipsis); chip hugs. At rest: LTR Builder 43 + Implementer 76 (chip 167), RTL «المنفّذ» 34 + «المطوِّر» 37 (was 36, truncated). Constrained (instance 110 LTR / 90 RTL): role ellipsizes («الـ…», "I…"). Description updated.
- Desktop's per-instance HUG overrides (agentFix 901) are equivalent and can stay.

## 6. Assistant Header `87:1003` (key `2aa646d8…dae0d`, 6)
- No defect in the main: Name FILL, auto height, 1 line, line height bound to the Language variable (EN 20 / AR 22), box height = line height in all 6. Tested in all 6 variants EN/AR Light/Dark plus «الروبوت المبتسم» / "Smiling Robot" (override): full, not clipped (291×22 RTL). The Desktop clipping was stale instance layout (fixed in Desktop round 4). No change.

## 7. Sweep (all 260 component sets, 18 pages)
- Property-reference gaps fixed (value unchanged at default, so instances unchanged): Code Block RTL (2), Locale Row Radio (80), **Person Avatar** `465:47249` Shape=Rounded 30 variants: `Show presence#465:0` (30) and Initials → `Initial XS#474:0` (XS) / `Initials#465:31` (SM–XL) (10); **So-far Item** `50:275` State=Focus: Label/Value/AR and Show line (6); **Step Item** `70:1317` Failed/Skipped/Focus: Label, Value, Show value, Number (+AR) (24); **Layout Switch** `68:1289` Display=Icon only: hidden labels bound (16).
- Gaps left on purpose (variant-specific content): Nav Item / Sidebar Group Header Collapsed (count/add hidden), Command Palette State=Task key / No results (own groups and message), Account Meter Disabled/Error ("Usage unavailable"), KPI Tile Kind=Estimate (different second row), Answered By Switched=true (shows the switched-to provider, not the default).
- Text box smaller than line height in RTL: 0. Arabic default clipped: 0. Truncated at rest: Agent Chip RTL role (fixed); Input RTL placeholder «ابحث في المهام والوكلاء ومرات التشغيل…» (249 in 231), Task Card RTL review/question lines, iOS/Swipe Row RTL title — left: FILL text designed to ellipsize at the default width; EN equivalents also ellipsize or end in "…"; changing the copy would change every instance.
- Unstyled text found in a changed set: Person Avatar Initials (20, raw Readex 8/10/13/16/26). New text styles `Avatar/Initials XS` (Medium 8/10) `S:8337ebbb…61d3`, `SM` (Medium 10/12) `S:c1d90ae5…dc94`, `MD` (Medium 13/16) `S:68fc9e6a…28d6`, `LG` (SemiBold 16/20) `S:9f81172f…1521`, `XL` (SemiBold 26/32) `S:386175a4…c146`, applied to all 20 (same look). Table Cell Mono RTL 12 have mixed range styles by design (round 4).

## Verified
- Temporary frames (EN/AR × Light/Dark, removed): Code Block ×2 with custom code, Locale Row Radio (selected, tag/menu off, info) + default Radio row, Agent Chip rest + constrained, Person Avatar Rounded with presence, Assistant Header Quick/Basic/Deep + longest name, Step Item Failed, So-far Focus, Table Header Row 4 columns with sort + Table Row, Table Cell Sort widths 80/120/Hug/160 with a long label, Android Dialog.
- Structural check of changed sets: 0 raw fills/strokes; 0 unstyled texts except Person Avatar (fixed after the check) and Table Cell Mono RTL (mixed by design); 0 overlaps in the sections of the changed sets.
- Reference sweep re-run after all changes (all component pages): only the intentional gaps listed in 7 remain (Nav Item, Command Palette, Sidebar Group Header, Answered By, Account Meter, KPI Tile). Sort label rebinding checked directly (72/72 header variants bound).

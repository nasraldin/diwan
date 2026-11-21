# Design System — round 3 defect fixes (18 Nov 2026)

File `JxR18l6GTSHFpcfXbFd2I2`. Not published. Light/Dark by tokens, LTR/RTL variants keep their explicit Language modes, library text styles. No variant renamed, no key changed, no set deleted. New properties default to the old look.

## 1. Arabic text in a Mono style (IBM Plex Mono has no Arabic)
Scanned every page with components (texts with Arabic characters whose Arabic run used IBM Plex Mono). Rule applied: Arabic runs → Readex counterpart (Mono/S → Caption, iOS parts → iOS/Caption; Mono/M → Body/S); Latin identifiers, paths, keys, amounts, numerals → Mono, by character range in the same layer. The node's base style is the Readex style, so text typed into an instance property lands in Readex (Arabic readable); Latin ranges keep Mono.
Note: range styles of a text bound to a TEXT property are shared by every variant bound to that property (setting ranges in one variant restyles the others) — check siblings when editing.
Fixed (45 layers in 15 sets):
- Approval Card `15:874` policy line (8: `90:1986`, `90:2083`, `90:2034`, `15:824`, `782:1820`, `782:1912`, `782:2004`, `782:2097`)
- Column Header `85:940` WIP label (3: `85:892`, `85:914`, `85:936`)
- Confirmation Card policy (`87:1033`, `87:1069`); Project Card cost (`87:1445`, `172:8330`)
- Rule Row `88:1430` conditions (8: `88:1370/1372/1413/1415`, `423:813/815/841/843`); Arabic defaults now wrap the Latin part in LRI…PDI (`Condition 1 AR#420:27` = «الإجراء ⁦git.push⁩», `Condition 2 AR#420:32` = «الفرع يطابق ⁦release/*⁩») so `release/*` no longer renders as `*/release`.
- KPI Tile unit (4: `137:2678/2700/2683/2705`); Question Card context (`116:67`, `116:90`); Budget Meter policy (`116:224`, `743:21091`)
- iOS/Live Activity meta (4: `391:1259/1287/1315/1343`, iOS/Caption); iOS/Dynamic Island Expanded meta (`391:1378`)
- Command Preview policy (`83:1353`); Chip Type=Context label (3: `81:999`, `172:7423`, `172:7427`)
- Secret Field Revealed RTL (`116:281`): base stays Mono (keys are Latin); default `Value Revealed AR#280:1030` = FSI+«الصق المفتاح هنا»+PDI, Arabic range in Caption. A typed key stays Mono (tested).
- NOT changed: Table Cell `Content=Mono` RTL (12 variants). `Text AR#738:34` is shared with Primary/Secondary; per-variant ranges leak into them and restyling the whole layer would set every Arabic Mono value (numbers, costs) in Readex. Decision recorded in the description: put the Latin value in Text AR.

## 2. Cover `744:207`
- RTL `Title block` `744:191` counter-axis alignment MAX: status chip at the right (leading) edge (x 1656–1780 of 1920, tested with Show status on).

## 3. Tag / Badge / Chip contrast (WCAG, text on fill composited over canvas, surface, raised, group)
New tokens: `ink/825` (Primitives `VariableID:804:168`, #2E2C36), `bg/neutral-subtle` (`VariableID:804:169`; Light ink/100, Dark ink/825; same per colour-vision/HC mode; FRAME_FILL/SHAPE_FILL; `var(--ds-bg-neutral-subtle)`), `text/running` (`VariableID:804:170`; Light teal/600, Dark teal/300, HC teal/700 / teal/200, RG/BY Light #2F49C4, RG Dark #829BF2, BY Dark #869CF6; TEXT_FILL; `var(--ds-text-running)`).
Rebinding (25 fills + 2 texts): Tag Neutral, Status Badge Queued/Paused/Offline/Disabled/Locked/Skipped (both directions), Agent Chip (4), Chip Context (6) → bg/neutral-subtle; Status Badge Running text (2) → text/running.
Token values raised (colour-vision modes): text/danger RG Light #C9430A→#BF400A, BY Dark #FF5C7A→#FF6E89; text/success RG Light #0976B5→#0972B0; text/review RG Dark #CD6BB9→#D177BF, BY Dark #A27FCB→#A989CF.
Before → after (Light / Dark):
- Neutral (text/secondary): 6.25 / 7.48 text, fill-vs-card 1.14 / **1.00** → 6.25 / 6.63, fill-vs-card 1.08 / 1.13 (tag now visible on dark cards)
- Disabled/Locked/Skipped (text/tertiary): 4.61 / 5.53 → 4.61 / 4.90
- Running: **4.22** / 6.56 → 5.44 / 6.56 (RG Dark 3.92→4.64, BY Dark 4.26→4.61)
- Accent 7.23 / 7.77, Warning 7.22 / 6.51, Danger 5.45 / 6.53, Success 7.22 / 6.54, In review 5.42 / 6.46 (unchanged). Colour-vision fixes: Danger RG Light 4.29→4.66, BY Dark 4.17→4.63; Success RG Light 4.39→4.63; Review RG Dark 4.18→4.63, BY Dark 4.14→4.61. Every tone ≥ 4.5 in all 8 Colour modes. Agent Chip 15.14 / 13.06; Chip Added 7.23 / 7.77; Suggested 6.75 / 7.48.

## 4. Account Meter `88:1011` (10 variants)
Account name FILL + wrap; bottom row: Used and Remaining FILL + wrap (start / end aligned per direction), spacer hidden, gap 12, top-aligned. Root already hugs. Default sizes unchanged (340 × 114 / 124 / 96 / 106). Tested at 200 wide: RTL 166 high, LTR 150, nothing overflows.

## 5. Task Card `10:186` and Column Header `85:940`
- Agent Chip `15:173` (4 variants): name and role FILL + ellipsis (1 line); chip still hugs by default.
- Task Card (20 variants): nested `agent` max width 96 → long names truncate, cost stays inside (tested 197 wide with «Implementation lead» + $12.40, Arabic long name). Default widths unchanged (74–95). Consumers can raise the nested max width.
- Column Header: new `Show count#805:0` (BOOLEAN, true) on the count badge; `Name` FILL + ellipsis; spacer hidden. Tested 197: ⋯ menu stays at x 13 (RTL). Trade-off: the count badge now sits next to the WIP chip instead of right after the title. In Arabic at 197 with count and WIP both on, the title gets ~3 px — turn Show count off there (title then 32 px).

## 6. Rule Row Stacked (4 variants)
When/and/then labels: one column sized to the longest label: 34 (EN), 30 (AR); no wrapping (heights 16 / 20).

## 7. Logo wordmark text styles
New: `Wordmark/Latin` (Readex Pro SemiBold wght 600 HEXP 0, 53.33, +15 %, LH 100 %, lower case) and `Wordmark/Arabic` (SemiBold wght 600 **HEXP 40**, 56.45, 0 %, LH 100 %) applied to all 8 Logo/Wordmark variants (Lockup inherits). Logo/Platform used scaled Wordmark instances (scale 0.30–0.64), which cannot keep a text style; the 20 instances were un-scaled, given per-size styles (`Wordmark/Latin 16, 17, 20, 21, 22, 24, 26, 28, 34`; `Wordmark/Arabic 16.94, 17.99, 21.17, 22.23, 23.29, 25.4, 27.52, 29.64, 35.99`) and their top padding/height restored: text position and width identical (dx/dy/dw 0) and styles linked.

## 8. iOS/Bottom Sheet `92:1239`
Bottom-sheet variants (4): actions frame top padding 16 → content never closer than 16 to the main button (tested: long text → sheet 681 high, gap 16). Default heights and button positions unchanged. Form sheets already MIN + gap 12.

## 9. Error State `79:1045`
Inline: title/body FILL + wrap, action at the trailing end, centred vertically; RTL padding 8→12 (matches LTR). Full: text column fills and wraps, centred. Tested 360 wide, long EN/AR body.

## 10. iOS/Swipe Row `92:1284` (4 variants)
Title and Meta FILL + ellipsis, 1 line, both directions and states.

## 11. Hardware black
New primitive `black` (`VariableID:805:23719`, #000) and `material/hardware` (`VariableID:805:23720`, alias black in every mode). Bound: iOS/Status Bar Dynamic Island (4) and iOS/Dynamic Island Island frames (4). No other hardware shapes in the iOS/Android kits here (Android has none; device frames are in the Mockups file). Documentation `Camera backing` `704:4745` #121217 → bg/system-dark (#131218, nearest).

## 12. Sweep (all component pages)
- Fixed: Registry Item LTR Kind labels (4) were fixed-size text → hug.
- No nested button-family instance differs from its main; no RTL row with a wrong-side chip/badge/action (only charts, intentionally LTR).
- False positives checked: Account/Machines/Workspace/Runner rows Mode=Collapsed (text frame hidden); Column Rail (rotated title).
- Left: Window Controls traffic-light fills raw (OS colours, 3); Logo/Symbol petal fills raw (brand art); section background fills raw; Error State's action is a hand-built frame (38/40 high), not a Button instance; Rule Row Arabic dry-run line bidi around the parentheses; Table Cell Mono RTL placeholder (item 1).

## Verified
Screenshots (temporary frames, all removed): Light + Dark columns with Approval/Confirmation/Project/Question Card RTL, Task Card RTL+LTR 197, Column Header RTL+LTR 197, all Tag tones, Status Badges, Agent Chip, Chip Context RTL, Account Meter RTL 200, Rule Row Stacked RTL, Error State RTL, KPI Tile RTL; iOS: Swipe Row Revealed RTL+LTR, Live Activity RTL, Dynamic Island, Status Bar RTL, Logo/Platform EN/AR, Bottom Sheet RTL. Overlap check on all 26 changed sets: none.

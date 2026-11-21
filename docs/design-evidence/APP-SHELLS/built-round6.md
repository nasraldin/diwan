# Design System — round 6 defect fixes (19 Nov 2026)

File `JxR18l6GTSHFpcfXbFd2I2`. Not published (the user publishes). Session `2b561aca-53f4-402c-b9a3-c471c655fb04`, scripts in `/home/claude/work/ds7/`, running log `/home/claude/work/ds/round6-log.md`. No set renamed or deleted; no existing variant key changed (variants that only gained an axis value in their name keep their keys). All temporary test frames were removed.

## 1. Table Cell `738:10742` (key `1b7231db67487268c4091e7e103544e3aba23f28`): RTL mono cells
- The 12 `Content=Mono, Direction=RTL` variants (`738:10728, 738:10732, 788:3047, 788:3049, 788:3051, 788:3053, 788:3055, 788:3067, 788:3069, 788:3071, 788:3073, 788:3075`): the text is now bound to **`Text#738:17`**, the same property as the LTR mono cells. It uses one style, Mono/M (`S:06118bd9…`), and fill `VariableID:2:72`, like LTR. The default is "Value", Latin, IBM Plex Mono. Alignment is unchanged (Start = right, End = left).
- **Removed** `Text AR mono#815:0`. Nothing else used it.
- Numbers, keys and amounts use Western digits in both languages. A value typed with Arabic-Indic digits (٣٤) would fall back from Plex Mono, so don't use them.
- **Consumers, after update:** an RTL mono cell shows its `Text` value. Tested on local instances in the library: an instance that had only `Text AR mono` = "A-123" showed "Value"; one with Text "B-en" and Text AR mono "B-ar" showed "B-en". So **a `Text AR mono` value is lost**. Fix this *before* accepting the update: run `/home/claude/work/ds7/consumer_mono_pre_update.js`, which copies Text AR mono into Text and strips the U+2066–2069 isolate marks. If the update has already been accepted, set `Text` by hand on each RTL mono cell. Desktop's 138 hand-fixed cells are affected unless their Text already holds the same value.

## 2. Board list header (Table Row `85:1115`, key `038bf50b…a7caeaaf7`)
- **Table Header Cell** `85:1024` (key `4a812bf81887c38ceb8e24df94713c9eea71dd0f`):
  - New variant axis **`Align` = Start | End**. The 6 existing variants were renamed `…, Align=Start` and keep their keys.
  - 6 new End variants: `844:1518` (None LTR), `844:1520` (None RTL), `844:1522` (Asc LTR), `844:1526` (Asc RTL), `844:1530` (Desc LTR), `844:1534` (Desc RTL). In these the label is end-aligned and the sort arrow is on the leading side of the cell. Labels are rebound to `Label#85:38` / `Label AR#280:542`.
  - Padding: the **alignment edge is now 0**. The other side keeps 12, bound to `VariableID:2:98`. Start: LTR padding 0/12, RTL 12/0. End: LTR 12/0, RTL 0/12.
  - Set resized to 435×342.
- **NEW Table Row Header** `844:1576` (key `45d8afb243b56713aa246df9b5e6021bb7f1e4f6`):
  - Placement: Work page, frame "Table" `85:992`, under the Table Header Cell / Table Row frame.
  - Variants: `Direction=LTR` `844:1538` and `Direction=RTL` `844:1557`, with the same Language modes as Table Row.
  - Props: `Show select#844:12` (BOOLEAN, true; an 18 px spacer for the checkbox column) and `Show separator#844:15` (BOOLEAN, true; 1 px rule bound to `VariableID:58:879`).
  - Layout: padding 12 and gap 12, both bound to 2:98, matching Table Row.
  - Columns are exposed nested Table Header Cells: Key 72, Title fill, Status 120, Agent 180, Priority 72, Size 60 (all Start), then Cost 64 and Updated 104 (End).
  - Default labels: Key / المفتاح, Title / العنوان, Status / الحالة, Agent / الوكيل, Priority / الأولوية, Size / الحجم, Cost / التكلفة, Last updated / آخر تحديث.
  - Height 32.
- **Measured (x within a 1040 row, label edge vs value edge):**
  - LTR start edges are equal: Key 42/42, Title 126/126, Status 368/368, Agent 500/500, Priority 692/692, Size 776/776. LTR end edges are equal: Cost 912/912, Updated 1028/1028.
  - RTL start (right) edges are equal: Key 998/998, Title 914/914, Status 672/672, Agent 540/540, Priority 348/348, Size 264/264. RTL end (left) edges are equal: Cost 128/128, Updated 12/12.
- **Consumers:**
  - Desktop/Web board lists: replace the local header frames with **Table Row Header**, matching Direction and Show select to the rows, and set labels or Sort on the exposed cells.
  - Any other Table Header Cell instance moves its label 12 px towards its alignment edge. This is the fix. Check the headers of tables whose row cells *do* have their own inner padding (none in the library).
  - For numeric columns, set `Align=End`.

## 3. Language name «العربية»
- In the library every text already reads «العربية». A scan of 24,015 text layers on all pages found no «عربي». Language Switch `68:1314` (8 variants, CURRENT, i.e. already published), Locale Menu, Locale Row, Language Settings, Toolbar Controls, iOS/List Row/Group and Android/List Item were checked.
- Language Switch texts are not bound to properties, so a consumer «عربي» is a local text override. **Consumers:** reset the overrides on those Language Switch instances (or set «العربية»).

## 4. Locale Row `477:33200` (key `ebe30e8bdf6067eec9eb121c156c2b41f6f8844c`)
- `Selection=Radio` (8 variants `813:28416 … 813:28574`): `Code` now sits after the grow spacer, at the row's end. Measured in a 592 row: LTR x 561–576 (right edge), RTL x 16–31 (left edge). `Selection=None` is unchanged.
- New **`Show status#848:0`** (BOOLEAN, **false**), in all 16 variants. It controls an exposed nested **Tag `Tone=Warning`** named `Status`, placed after the names/tags in reading order. Labels: "Pack disabled" in LTR, «الحزمة معطّلة» in RTL.
- Separate parent text properties for this text cannot be made: Figma refuses to bind a parent property to a text inside a nested instance ("Cannot set component property references on instance sublayer"). The text is set through the exposed Status tag's `Label#7:3`, English in LTR and Arabic in RTL.
- Description updated.
- **Consumers:** nothing changes until Show status is turned on. Picker rows get the code at the end automatically.

## 5. Button sets: Arabic label property
- **Button** `6:100` (key `b66703f515f7c25cbfa4a536e03f43e850622470`):
  - New **`Label AR#849:0`** (TEXT, «زر»), bound in all 48 RTL variants. LTR keeps `Label#6:0`.
  - Height locks are intact (MD 36/36, SM 24/24).
  - Library migration: 326 RTL Button instances scanned. 157 had their Label copied into Label AR, so they look the same. 17 hidden English labels in RTL variants were set to Arabic: Approval Card RTL Decided/Expired/Deny-with-note (`782:*`, `90:2005…90:2104`) and Notification Item RTL Reply (`90:2194–2196`). The 48 instances in the "Buttons · Dark" preview now read «زر» (they read "Button").
- **iOS/Glass Button** `534:3004` (key `f81aef3b…37da`):
  - New axis `Direction` = LTR (existing `534:2997/3000/3002`, keys unchanged, Language mode still inherited) | RTL (`852:183` Icon, `852:186` Label, `852:188` Prominent; Arabic mode).
  - **`Label AR#852:0`** «تم». 44/44 height lock kept.
- **Android/Button** `557:340` (key `854e87ce…9ed9`): `Direction` axis, RTL `852:208/210/212/214`, **`Label AR#852:13`** «موافقة». 48/48 height lock kept.
- **Android/FAB** `557:329` (key `523c1824…941d2`): `Direction` axis, RTL `852:240` (Icon) and `852:243` (Extended, icon on the right, padding 20/16), **`Label AR#852:26`** «مهمة جديدة».
- Already correct: Capsule Button `68:1215` (Label AR `#101:0`).
- Not label-property buttons, left as they are:
  - Icon-only sets: Glass Icon Button and Toolbar Icon Button.
  - Sets whose texts are fixed per variant: Pause Button, Ask Assistant Button, Language Switch, Scope Switcher, iOS/Segmented Control and Android/Segmented Buttons. Their RTL variants already carry the Arabic.
- **Consumers, after update:**
  - Every RTL Button instance with a custom label would show «زر». Run `/home/claude/work/ds7/consumer_button_label_ar.js` after "update all". Replace `__BUTTON_SET_KEY__` with `b66703f515f7c25cbfa4a536e03f43e850622470` and `__PAGES__` with page indexes. It copies Label into Label AR on RTL instances and is idempotent.
  - Desktop "Delete": set `Label AR` = «حذف»; the script does this automatically.
  - Glass Button, Android/Button and FAB instances are unchanged (still LTR). Switch Arabic ones to Direction=RTL and set Label AR.

## 6. Recovery Codes `82:1065` (key `c9da1f5f719b9138161bb79843cb9d51dff514bf`)
- New `Direction=RTL` `852:3825` with the Arabic Language mode. The codes and numbers stay IBM Plex Mono, left-to-right, 01 at the top left, unchanged.
- The actions are mirrored: Download first, on the right; icons on the leading side.
- New props **`Download label AR#852:31`** «تنزيل كملف نصي» and **`Copy label AR#852:33`** «نسخ», in Readex Pro.
- The component has no title or help text (only the codes and actions), so nothing else needed Arabic. The description is updated; it said "Always LTR".
- **Consumers:** set `Direction=RTL` on Arabic screens.

## 7. Assistant Avatar / nested parts
- **Assistant Avatar** `48:73`: all 6 variants hold the current local **Assistant Character** `667:4574` at scale 0.083 / 0.117 / 0.283 (SM 20 / MD 28 / LG 68 px inside 26/38/94 frames). That character holds Notch **Robot v2, Graphite** `777:1617`; importing it by key returns the same node, so it is the current published Notch version.
- Both Avatar and Character are **CURRENT**, i.e. already published. A screenshot of the set at 2× shows the face in all 6 variants. **No library change was needed.** An "empty ring" in a consumer file comes from that file's instance, for example an old local copy or an overridden or hidden character. Consumers: reset or swap that instance to the library Avatar.
- Nested-part sweep of all 885 components:
  - 0 instances of remote components other than the Notch Character in Assistant Character.
  - 0 duplicate-named local parts (no old copies).
  - 0 instances with a missing main component.
  - Tab Bar, Nav Item, Sidebar, App/Web/iPhone/iPad Shells and iPad/Sidebar hold only current local parts (iOS/Nav Bar ×24 in iPhone Shell).
- Found and fixed: **Option Card** `42:157` (key `8d9a39ae…c89ee`) had 12 hand-built `radio` frames (20×20 ring). They are now **Radio** `81:968` instances `854:62926…854:62965`, with Show label off, Selected and Direction matched, State=Default (the Disabled fade comes from the card). The dot is 18 px instead of 20. Before and after screenshots compared.

## 8. Column Header `85:940` (key `ff882b1f40794513f57ce7fab3174d585462e9fa`)
- `Name` has **minWidth 84** in all 6 variants (FILL, 1 line, ellipsis above 84). Natural widths: «ضمان الجودة» 83, "In progress" 80, «قيد التنفيذ» 67.
- The rest of the header takes 170 px in LTR and 196 px in RTL (dot, count, «قيد العمل 3/4» chip, menu, gaps, padding).
- **Minimum column width with the chip: LTR 254, RTL 280.** At the default 296 the title is never shortened in any state, even with a two-digit count and «قيد العمل 12/15» (measured: name 84, menu inside the padding).
- Below the minimum the row overflows: at 248 RTL the menu moves 32 px past the left edge. The description documents this. The WIP wording is not changed.
- **Consumers:** iOS board columns at 248 must become ≥ 280 (≥ 254 if LTR-only).

## 9. Sweep and publish status
- **Property-link sweep** of all 762 component sets: no new gaps. Only the known, intentional ones remain: Nav Item and Sidebar Group Header (Collapsed), Command Palette (Task key / No results), Answered By (Switched), Account Meter (Disabled/Error), KPI Tile (Estimate).
- Structural check of the changed sets: 0 raw paints and 0 unstyled texts. Column Header has 3 mixed-style texts, the WIP AR label, by design.
- **Not CURRENT** (885 components: 840 CURRENT, 42 CHANGED, 3 UNPUBLISHED). The publish will carry:
  - Changed this round: Button, Option Card, Recovery Codes, Approval Card, Notification Item, Task Card (nested RTL Button Label AR), Column Header, Table Header Cell, Table Cell, Locale Row, iOS/Glass Button, Android/Button, Android/FAB. New: Table Row Header (UNPUBLISHED).
  - Also CHANGED: Approval Card Compact, Notifications Panel, Machine Details, Question Card, Attachment Chip, Device Session Row, Secret Field, Setup Wizard, Checklist Item, Language Settings, Table Row Generic, Table Header Row. Most of these contain RTL Buttons (Label AR change) or Table/Locale parts. The first status read came after the Button change, so a change from this round cannot be told apart from one made in round 4/5.
  - CHANGED from earlier rounds (not touched now): Theme Card, Inline Alert, Bar/Line/Donut Chart, Activity Heatmap, Resource Meter, Key Value Row, Period Filter, Chart Frame, Branded Loading Surface, iPhone Shell, iOS/Large Title Nav, iOS/Dynamic Island, iOS/Nav Bar, iOS/Toolbar, Android/Navigation Rail.
  - UNPUBLISHED: Brand/.NET `510:377` and `.Chart/Plot` `135:1106`, which is private by name.
  - Web Shell `696:31481` is CURRENT.

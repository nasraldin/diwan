# Design System — round 4 defect fixes (18 Nov 2026)

File `JxR18l6GTSHFpcfXbFd2I2`. Not published. Light/Dark by tokens; LTR/RTL variants carry explicit Language modes (English `13:2`, Arabic `13:3`); library text styles. No set renamed or deleted, no existing variant key changed. New properties default to the old look (exception: Error State, see 3). Session `f1ea4d5b-5179-4a3b-8298-cb8dd3b17837`, scripts in `(session working folder) `.

## 1. Value text width (Select / Toolbar Search family)
- **Select** `81:924` (key `c2176360…bb623`, 8 variants), **Toolbar Search** `83:1026` (`29287a84…12`, Icon and text LTR/RTL), **iOS/Push Notification** `92:1582` (`96d74f31…6b`, 16; same defect: title + grow spacer): the `spacer` frame is hidden, layoutGrow 0, 1×1. The value/placeholder/title text is FILL (grow 1), auto-height, `maxLines 1`, ellipsis at the end. Value room: Select 90 → 188 at 260; Toolbar Search 102 → 211 at 300; Push title 130 → 266 (LTR) / 272 (RTL). Push RTL title used to wrap to 2 lines; now 1 line + ellipsis like LTR.
- **iOS/Search Field** `534:3054`, **Path Field** `82:1576`: no spacer; text already filled; now 1 line + ellipsis.
- Consumers: nothing to do. Desktop instances where the spacer was hidden by hand stay hidden (same result).

## 2. Code Block `82:1021` (key `e4a3e4e2…f5a6`)
- New variants `State=Default, Direction=RTL` `813:28017`, `State=Copied, Direction=RTL` `813:28023` (Arabic Language mode; LTR variants now set English explicitly). Code stays LTR, left-aligned, same `Code#82:18` property. The Copy pill moves to the left (trailing) edge; label «نسخ» / «تم النسخ», icon after the label in reading order (right of it).
- Use: `Direction=RTL` on Arabic screens.

## 3. Error State `79:1045` (key `675dca62…d3ec`, 4 variants)
- The hand-built `Action button` frame (72×38) is replaced by a **Capsule Button** instance `Variant=Glass, Size=MD` (36 high), name `Action`, exposed nested instance: `Label#68:0` "Retry", `Label AR#101:0` «إعادة المحاولة», `Show icon#68:39` on, `Icon#68:52` = Icon/Retry `4:76`, `Show key` off. Instances `813:28039` (Inline LTR), `813:28046` (Inline RTL), `813:28055` (Full LTR), `813:28062` (Full RTL).
- Removed text properties `Action#79:31`, `Action AR#280:356` (their text layer no longer exists). Consumer impact: an instance that had overridden the action text shows "Retry"/«إعادة المحاولة» after publish; set the nested Action's Label / Label AR instead. Inline height 64/70 unchanged; Full 194/202 → 192/198.

## 4. Locale Row `477:33200` (key `ebe30e8b…844c`)
- `Show delete#813:7` (BOOLEAN, false): exposed nested `Delete` = Button `Variant=Danger, Size=MD`, leading Icon/Trash `637:259`, "Delete" / «حذف»; after the actions (LTR), mirrored in RTL.
- New axis `Selection` = `None` (the 8 existing variants, renamed `…, Selection=None`, keys unchanged) | `Radio` (8 new: `813:28416, 813:28439, 813:28462, 813:28484, 813:28506, 813:28529, 813:28552, 813:28574`). Radio variants add a leading exposed nested `Radio` (label hidden); selected state = set the nested Radio `Selected=true` (tested: label stays hidden after the swap).
- **Radio** `81:968` (key `932e03a5…abc3`): new `Show label#816:13` (BOOLEAN, true) on the label of all 12 variants.
- Set area grown to 1256×608 inside section "Language & region"; no overlap.

## 5. Tables
- **Table Cell** `738:10742` (key `1b7231db…3f28`): new `Content=Header` (24 variants, every Align/Direction/Width: `815:310…815:356`), Caption Strong, text/secondary, own properties `Header label#815:97` ("Name") / `Header label AR#815:194` («الاسم»); wraps to 2 lines then ellipsis (Hug width: one line).
- Table Cell `Content=Mono` RTL (12): new `Text AR mono#815:0` (TEXT, default FSI+«القيمة»+PDI) bound only to these cells (Text AR stays on Primary/Secondary). Base style Mono/M (a typed id/hash/number stays IBM Plex Mono — tested "a3f9c21" → Mono/M), Arabic range Body/S (Readex). A shared property cannot do this: range styles on a text bound to a shared property leak into every bound variant (tested and reverted). Desktop has 0 instances of these 12 variants (scan), so no override is lost.
- **Table Header Row** `815:526` (key `6e931208354fb96f605c7342c7a59d1c32f18694`, NEW, Work page, section "Work · Table & diff parts", grown to 2968 high): `Columns=2…8 × Direction=LTR|RTL` (14: `815:358…815:508`), built from Table Row Generic (same padding 16/10, gap 12, cell order, Language modes) with `Content=Header` cells (nested `Cell 1…N`), min height 36 (renders 40), `Show separator#815:435` (true). Use: give each header cell the same Width/Align as the cells below; tested 4 columns over Table Row Generic Columns=4 in EN/AR — columns line up.
- **Table Header Cell** `85:1024` (key `4a812bf8…dd0f`): Label FILL, wraps to 2 lines then ellipsis; cell hugs height (min 32, padding 6/6); sort arrow at the trailing end of the cell (was next to the label).

## 6. Settings Modal `338:42660` (key `e304fbc4…adaa`, all 4 variants)
- `Show back#813:2` (BOOLEAN, false): exposed nested `Back` = Glass Icon Button SM, Icon/Chevron Left (LTR) / Chevron Right (RTL), at the leading end of the close row; grow spacer between; Close stays at the trailing end (row align MIN). Desktop's 68 hand-placed back buttons can switch to it.

## 7. Rule Row `88:1430` (key `8c251bac…a7c3`)
- Arabic dry-run line (Matches, Wide `88:1387` and Stacked `423:806`): each Latin task id is wrapped in LRI…PDI: «تجربة: تطابق 3 من آخر 20 إجراءً (⁦AJR-139⁩، ⁦AJR-133⁩، ⁦AJR-128⁩)». Read right to left the bracket opens after «إجراءً» and closes at the left end; ids keep their order (screenshot 2×).

## 8. Labels clipped in Arabic (Desktop reports)
- «آخر تحديث» 64-wide column → Table Header Cell (see 5). At 64 with the sort arrow the label has 24 px: it now wraps/ellipsizes («آخر / تحد…») instead of clipping; the Desktop column needs ≥ 96 to show it whole.
- Basic mode line → **Assistant Header** `87:1003` (key `2aa646d8…dae0d`, 6): Name FILL 1 line + ellipsis; Provider FILL, wraps to 2 lines then ellipsis (tested 320 RTL: 70 high, full text).
- "Reset to built-in" (Desktop `367:14587`) is a library Button that already hugs; it is cut by the Desktop-local `Actions` row (319) in `Inspector` (330, clips). Not a library defect.
- Arabic code-host label (Desktop `I246:3822;70:1324`, Section Header Overline RTL «من مستضيف الشيفرة»): false positive — the text box is wider than the glyphs (stale measure); rendered glyphs are inside the header (screenshot).

## 9. Raw colours
- New Primitives (Value, scopes none, WEB code syntax `var(--ds-…)`): `os/close` #FF5F57 `VariableID:813:1724`, `os/minimise` #FEBC2E `813:1725`, `os/zoom` #28C840 `813:1726`, `brand/overlap-rose-sun` #D08168 `813:1727`, `brand/overlap-rose-iris` #9A5EAD `813:1728`, `brand/overlap-sun-leaf` #8DA360 `813:1729`, `brand/overlap-leaf-teal` #37A092 `813:1730`, `brand/overlap-teal-iris` #4A7CBE `813:1731`.
- Bound: Window Controls `563:2954` (6 fills), Logo/Symbol `27:28` Color/Small/Micro (15 overlap fills; the petals were already brand/petal-*). Look identical (same hex, opacity 1).
- App Shell `690:28216` and Web Shell `696:31481` set backgrounds #F3F0EC → `bg/subtle`.
- Left: `Brand/*` third-party marks on Foundations · Icons: 1,940 raw paints, 624 distinct owner colours (not tokenised: they are other companies' fixed logo colours); documentation frames/sections ~1,100 raw paints (not components).

## Verified
Temporary frames (Light/Dark columns × EN/AR, all deleted): Select (long/short), Toolbar Search, Code Block ×4, Error State ×4, Push Notification, Window Controls, Logo/Symbol, Locale Row (delete, radio selected/unselected), Table Header Row over Table Row Generic, Mono cell (Arabic default + Latin), Table Header Cell 64, Assistant Header 320, Rule Row Wide, Settings Modal with Back (close row zoom RTL). Structural check of the 17 changed sets: 0 raw fills/strokes, 0 unstyled texts, 0 token-opacity mismatches, 0 overlaps.

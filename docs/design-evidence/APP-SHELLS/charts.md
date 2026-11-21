# Design System (`JxR18l6GTSHFpcfXbFd2I2`) — charts, 17–18 Nov 2026

Page **Analytics & Appearance** (`135:14`). Nothing is published; the owner publishes. All keys below are exact; pass them to `setProperties`.

## Direction rule (recorded decision)
The page header and the set descriptions already documented "time axes keep chronological order left to right, even in Arabic", so that rule was kept and applied to every chart: **the card mirrors in Arabic (title, value, legend, tooltip, messages, Retry button, loading skeletons are right-aligned); the plot does not** — time runs left to right, the value axis and its ticks stay on the left, heatmap weeks run left to right. Only the label language changes. Bar, line and heatmap agree.

## Sets

| Set | Node | Key | Variants |
|---|---|---|---|
| Bar Chart | `88:1073` | `874a7db3611c574578b7225362c4db7dc745c66c` | Series Single · Stacked × Direction × State (28) |
| Line Chart | `136:1374` | `5596396d89650fbd00e9a0bd6cab2b22b590be53` | Series Single · Multiple × Direction × State (28) |
| Donut Chart | `136:1487` | `660cb83b5fe1c92347b6531845702a7c337e792c` | Direction × State (14) |
| Activity Heatmap | `136:2376` | `0d8a9e2d91f7f3969caa6b454fc56dbf459af560` | Direction × State (14) |
| Chart Frame | `136:728` | `62cfeb8794ccf7fdb7e59d0a94ae3098abde918a` | State × Layout Wide · Compact × Direction (28) |
| .Chart/Plot (hidden) | `135:1106` | `38c2e7c262c6bdb4d660a8bfab97c73e7844a958` | Kind × Data × Direction × **Points** (104) |
| Legend Item | `135:100` | `49dd6795c6bfaa4c5e037aa8b518c86eb79de5fa` | Series 1–6 × Direction (12) |
| Chart Tooltip | `135:131` | `42e6ea631fa150573224f2713eb6b1ce50d616e5` | Direction (2) |
| Chart Axis Label (new) | `757:11930` | `39c751c5b71bf56eddc30da100a3eb882643e060` | Axis X · Y, Align Center · Left, Direction (6) |
| Chart Bar Segment (new) | `760:11926` | `04c981ace549a122acf767a4608648940df30cf4` | Series 1–6 × Cap Round · Flat (12) |
| Chart Bar (new) | `760:11939` | `17fb6113bd2f9a95909ddd9ea4a637316ece4f81` | Segments 1 · 2 · 3 |
| Chart Point (new) | `757:11981` | `6f18fc300ed885b08ad32e93c5e4b8a5d9335873` | Shape Circle · Square × Series 1–6 (12) |
| Chart Line (new) | `757:12006` | `5d1e474aec131efa8b0bb051fb7c9a93b05292fb` | Style Solid · Dashed × Series 1–6 (12) |

States everywhere: Ready, Focus, Zero, Empty, Loading, Error, Unavailable. The new parts sit in the group "Chart data parts" (`757:11914`) under "Chart building blocks". The Dark preview has one instance of every variant.

## Properties

**Chart Frame** — existing: `Title#136:0`, `Title AR#136:203`, `Value Ready#136:29`, `Value Focus#136:232`, `Value Zero#136:261`, `Show value#136:58`, `Show legend#136:116`, `Show second series#136:145`, `Show tooltip#136:174`, `Plot#136:87`, `Plot AR#139:0`, `Zero plot#136:290`, `Zero plot AR#139:29`, state messages. New (default false, so existing instances are unchanged): `Show third series#771:0`, `Show fourth series#771:29`, `Show fifth series#771:58`, `Show sixth series#771:87`. The legend has six exposed `Legend Item` rows that stack; the card hugs its height.

**Chart Tooltip** — existing `Date#135:247`, `Date AR#135:256`, `Total#135:253`, `Show second series#135:250`; new `Show third series#771:116`, `Show fourth series#771:119`, `Show fifth series#771:122`, `Show sixth series#771:125`.

**.Chart/Plot** — variant axes `Kind` (BarSingle, BarStacked, LineSingle, LineMultiple, Donut, Heatmap), `Data` (Populated, Zero), `Direction`, `Points` (5, 7, 10, 12, 14, 30; bars and lines only — Donut and Heatmap exist only as Points=7). The 24 original variants keep their keys and are the Points=7 ones (their names gained `, Points=7`). New properties: `Show tick 2#765:0` (false), `Show tick 3#765:25` (true), `Show tick 4#765:50` (false), `Plot#767:1` (slot, line kinds), `Less label#769:0`, `More label#769:105`, `Less label AR#769:210`, `More label AR#769:315` (heatmap).

**Chart Axis Label** — `Label#757:0` (text), `Show label#757:7` (true; hides the text, keeps the cell).

**Legend Item** — unchanged: `Label n#…`, `Label n AR#…`, `Value n#…`, `Show value#135:26`.

## How a consumer sets data (no detaching)

Path inside any chart instance: `Bar Chart` → `Chart Frame` (exposed) → `.Chart/Plot` (exposed) → labels and bars (exposed). In the UI, select the nested layer; in the API, `findOne` by layer name.

1. **Number of points**: on the nested `.Chart/Plot`, set `Points`. Re-find children after a variant change.
2. **Value axis**: layers `Tick 1` (base) … `Tick 5` (top) → `Label#757:0`. Default shows 1, 3, 5. Two ticks: `Show tick 3` off. Four ticks: `Show tick 2` and `Show tick 4` on, `Show tick 3` off. Five: all on. Ticks and grid lines space evenly.
3. **X labels**: layers `X label 1…n` → `Label#757:0`, `Show label#757:7`. One cell per point, centred under it. In Arabic variants the defaults are Arabic.
4. **Bars**: layers `Bar 1…n` (`Chart Bar`). **Height = the bar's top padding** (auto layout): `value ÷ axis maximum × 144`. Stacked: the bar's top padding is the total; `Segment 1` top padding is the first series (also `Segment 2` with `Segments=3`); the top segment fills the rest. Colour: `Series` on each segment. A value of 0 is top padding 0.
5. **Lines**: the `Plot` slot inside `.Chart/Plot` (554 × 144 at Wide, 280 × 144 at Compact; top = axis maximum, bottom = 0). Default content is editable in place: vector `Line 1` (`Line 2`) and row `Points 1` (`Points 2`). Point i: `x = (i − 0.5) × width ÷ points`, `y = 144 − value ÷ maximum × 144`; each cell in the Points row: bottom padding = `value ÷ maximum × 144`. Or delete the default content and draw your own: stroke 2.5, round join and cap, `chart/series/n`, second series dashed 6–4 (copy from `Chart Line`), markers `Chart Point` (circle first series, square second).
6. **Donut**: ellipses `Track`, `Segment 1…6` in the plot. Set each arc: start = previous end (first −90°), sweep = share × 360°, inner ratio 0.72; show a segment with its visibility; turn on the matching legend row.
7. **Heatmap**: `Month 1…12` → `Label`, `Show label`; `Less label`, `More label`. Cells stay drawn geometry.
8. **Legend**: `Show … series` on Chart Frame, then `Label n` / `Value n` on each `Legend Item`.

Tested in a temporary consumer instance (deleted): padding, label, tick, arc and slot overrides survive `State` changes. Resizing a nested instance does **not** work in Figma (the call is ignored), which is why heights use padding.

## Replacing the two hand-drawn Desktop charts

Both: `Bar Chart` / `Line Chart`, `Series=Single`, `State=Ready`; Chart Frame `Title` = the chart title, `Value Ready` = "253", `Show legend` off; `.Chart/Plot` `Points=10`; X labels 1, 5, 10 = Sep, Oct, Nov with `Show label` on, the other seven off.

- **Runs per week** (`340:25441`): ticks 0 / 20 / 40 (Tick 1, 3, 5). Bar top paddings for 12, 18, 22, 25, 31, 28, 35, 30, 27, 25: 43.2, 64.8, 79.2, 90, 111.6, 100.8, 126, 108, 97.2, 90.
- **Runs so far** (`340:25533`): ticks 0 / 150 / 300. Running totals 12, 30, 52, 77, 108, 136, 171, 201, 228, 253 → point bottom paddings 5.76, 14.4, 24.96, 36.96, 51.84, 65.28, 82.08, 96.48, 109.44, 121.44; line vertices at `x = (i − 0.5) × 55.4`, `y = 144 − padding`.

Differences from the hand-drawn cards the owner should accept or ask for: the card value uses the chart value style (Mono/XL) rather than the 20 px sentence "253 runs since 2 Sep"; the plot is 180 high (hand-drawn 224).

## Bugs fixed
- Focus state: Chart Frame had three stacked focus rectangles and each chart set added a fourth on top (the ring is 50% opaque, so stacks drew darker and uneven). Now one ring per card, on Chart Frame, centred (−3.5 on every side), constraints STRETCH/STRETCH.
- X labels were spread over the full width and did not sit under their bars or points; now one cell per point.
- Heatmap grid stopped 30 px short of the card edge and the month labels did not match the columns (the last one read "Oct" one step after "Sep"); the grid now fills the width, months are 12 equal cells, and narrow cards clip the oldest weeks instead of overflowing.
- Arabic cards: Retry button, loading skeletons and tooltip were left-aligned; now right-aligned.
- First loading skeleton was 2 px wider than the content; it now fills the width.
- Short bars could not go below 40 px after the rebuild (found and fixed during the work); zero plots draw no bars.
- Hidden raw white fills removed from heatmap and line layers; layer names with provider names replaced by "Series n".
- Legend supported two series only; now six.
- Chart sets re-laid as English | Arabic by state; the Light section, Dark section and Popovers section were moved so nothing overlaps.

## Open
- Legend and tooltip sample labels still read "Claude" / "Codex" (existing provider fixture text in Bar/Line Chart overrides); left as found.
- `Theme Option Card` Focus variants (same page, not a chart) still have three stacked focus rectangles.
- A line cannot be driven by properties in Figma; it is edited in the slot.
- Not checked: behaviour after publishing in the consumer files.

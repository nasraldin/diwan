# DESIGN-REFINE · Analytics and appearance additions

Owner-approved screenshot inventory, built with official Figma MCP on 2026-10-29. All assets remain **unpublished**. Figma Agent and Figma AI generation were not used.

[Open Analytics · Review](https://www.figma.com/design/JxR18l6GTSHFpcfXbFd2I2/Diwan?node-id=139-2364). Masters: **Analytics & Appearance** (`135:14`); Disclosure Row remains on Product Patterns. Existing Help Card, Disclosure Row, KPI Tile and Bar Chart master IDs are preserved. KPI and Bar Chart sets moved to the new master page so their expanded matrices do not overlap the old Usage board.

## Delivered assets

| Family | Set ID | Variants |
|---|---|---:|
| Legend Item | `135:100` | 12 |
| Chart Tooltip | `135:131` | 2 |
| Chart Frame | `136:728` | 28 |
| Line Chart | `136:1374` | 28 |
| Donut Chart | `136:1487` | 14 |
| Activity Heatmap | `136:2376` | 14 |
| Theme Option Card | `137:1680` | 24 |
| Period Filter | `137:2097` | 12 |
| Key Value Row | `137:2146` | 12 |
| Resource Meter | `137:2197` | 10 |
| Metric Group | `137:2318` | 4 |
| Branded Loading Surface | `137:2411` | 8 |
| Bar Chart · extended | `88:1073` | 1 → 28 |
| KPI Tile · extended | `88:914` | 4 → 8 |
| Disclosure Row · extended | `116:47` | 4 → 24 |
| Help Card · optional properties | `87:1503` | 2, retained |

Twelve new public families / 168 variants, plus 51 added variants in three existing families. Internal `.Chart/Plot` has 24 editable geometry/direction/data variants, excluded from the public family total. The prior comparable total was 141 families / 916 variants; this pass adds 12 families / 219 public variants. Geometry consists of native vectors, rectangles, ellipses and editable text. No complete UI raster is present.

Twelve `chart/*` colors alias existing primitives in Light/Dark, with scoped fill/stroke usage and Web/iOS code syntax. `Mono/XL` is a 32/40 numeric style. Existing status tokens are unchanged.

## Property and behavior contract

- **Theme:** Theme × Default/Hover/Focus/Disabled × Direction; `Selected` is an independent boolean. A product radio group selects exactly one choice. The miniature previews retain explicit Light/Dark modes. Focus and selected boundaries use the higher-contrast focus token.
- **Period:** Today, 7d, 30d, Month, Last month and Custom. Native Date Range and Button instances expose their properties. Optional previous/next-period controls are demonstrated on 7d. Dates are illustrative fixtures; selecting a Figma variant does not query a dataset.
- **Information:** Key Value Row supports Text/Number/Link, Inline/Stacked, optional icon swap, unit and native action button. Description List is a composition of its instances. A three-row grouped Accordion composition demonstrates expanded and collapsed disclosures together in all four modes. Numeric values remain LTR; Arabic labels wrap. Links have an underline as well as accent color.
- **Meters:** Ready, Zero, Unavailable, Loading and Error. Fixture: 2/8 used, 6 available; Zero: 0/8, 8 available. At 360px the track fits and remains exactly 25% filled. Non-time progress mirrors in RTL. Unknown never displays a fabricated percentage.
- **Charts:** Choose the **outer `State`** so type-specific values, units, legends and tooltips stay together. Bar/Line have single and stacked/multiple series. All four chart types support Ready, Focus, Zero, Empty, Loading, Error and Unavailable. Empty means a successfully empty collection/view; Unavailable means unknown measurements. The nested Chart Frame exposes content configuration and Wide/Compact layout; time-axis geometry always remains LTR. Compact Frame examples include long EN/AR titles.
- **Chart examples:** Daily totals 1.2, 2.8, 1.6, 4.2, 3.0, 3.4, 2.2 sum to $18.40; Claude $13.50 + Codex $4.90. Oct 4 tooltip: $3.00 + $1.20 = $4.20. Donut: 2 used + 6 available = 8 slots. Its available marker matches the gray ring track. Heatmap is illustrative intensity grammar, not a streak feature or a defined public activity metric.
- **Content and data:** Text properties do not execute a chart engine. Change geometry, labels, units and tooltip values together when authoring different Figma data. Application code must derive all of them from one dataset. Provide an accessible textual summary/data-table alternative and keyboard access to the same tooltip information in implementation. Color is paired with labels; line series also use circle/solid versus square/dashed marks.
- **KPI:** Comfortable and Compact retain Exact/Estimate and Direction. Exact delta is optional. Estimates retain `≈` and an uncertainty note; the trend arrow is hidden on estimate notes. Unit is optional; numeric/code units stay LTR.
- **Help/Disclosure:** Help adds optional icon, badge and metric. Disclosure preserves its original four master IDs and text properties, adds optional leading icon, directional chevron, 44px header, grouped separator, Focus and Disabled. Accordion policy and expanded-row state belong to the screen.
- **Loading:** Uses the existing Diwan symbol, with the brand name and status text centered beneath it in all eight variants. Starting/Connecting are indeterminate; Progress fixture is measured 3/5 = 60%; Error provides Retry. Static specimens specify states, not a running animation. Implement reduced motion, status announcements, and measured progress without fake percentages. Content loading continues to use skeleton patterns.

## Review and evidence

Twenty linked review sheets: Appearance, Information, Charts, shared States, and Chart Types States in EN/AR × Light/Dark. `screenshots.json` maps every image to its live node. The `*-chart-types-states.png` images show all seven states for stacked bars, multiple lines, donut and heatmap; shared frame sheets cover wide/compact and the remaining single-series grammar.

- `validation.json`: variant matrices, actual nested font/type counts, image-fill checks and structural problems.
- `review-closeout.md`: independent findings, repairs, failed-then-passing checks, rulings and final scope.
- `library-inventory.json`: comparable public inventory and dependent coverage-board readback.
- `build-ledger.json`: created/mutated IDs from the build stages and targeted fixes; no asset-download URLs.
- `scripts/`: historical MCP build sources for inspection, **not an idempotent replay tool**. Do not rerun them against the file; they intentionally contain the original construction and repair phases.
- Final visual review checks language defaults, zero/unknown distinction, capacity labels, compact meters, long text, keyboard outlines, optional controls and native logo usage. Earlier renders caught cross-language chart defaults, an incorrect donut legend and a fixed-width compact track; targeted fixes were applied before the saved final evidence.

No package manifest or application source exists in this checkout. Runtime tests, lint, type-check, CI, screen-reader behavior and real data binding were not run or claimed. These are design-library assets and specimens; full dashboards, new telemetry, public profiles, streaks and broader visual redesign remain product/screen work.

## Consistency follow-up

Owner-requested polish uses incumbent Diwan tokens: 16px card surfaces, 12px clipped theme previews, 8px chart tooltips and 4px exposed bar tops. Stack joins and grouped row joins remain flat. Outer focus outlines use the card radius plus the 4px outset (20px derived geometry); grouped disclosure focus uses an inset 8px header outline to avoid parent clipping. Neutral cards match material/group and material/hairline. Existing chart/track keeps placeholders and progress tracks visible over Dark card surfaces. Loading brand/status text remains centered.

[Mutation ledger](consistency.json) records the live edits. [Validation](validation.json) checks 140 card/row variants, 24 previews, 28 bar tops, 14 flat stack segments, 8 grouped wrappers, 26 neutral placeholders/tracks and 4 grouped focus headers, with no problems. Contrast is measured against material/group: series ≥5.18:1; focus 6.28:1 Light /5.02:1 Dark. These are design checks, not runtime accessibility certification.

All 20 analytics PNGs and the four `coverage-*.png` boards were refreshed and visually inspected in EN/AR and Light/Dark. [Coverage source frames](coverage-style-screenshots.json) record the additional board IDs. Public counts and component APIs are unchanged; the library remains unpublished. The consistency scripts record operations already performed, not a clean-file build recipe.

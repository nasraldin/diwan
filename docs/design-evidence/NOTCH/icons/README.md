# Development icons and brand marks · evidence

Figma: *Diwan — Design System* (`JxR18l6GTSHFpcfXbFd2I2`), page **Icons** (`1:5`). Rules: [12 §5.2](../../../12-design-system-and-brand.md).

| Frame | ID | Contents |
|---|---|---|
| Icons (existing grid) | `4:7` | 94 `Icon/*` glyphs (64 original + 30 development), all Hugeicons Stroke Rounded (MIT), 20 px, 1.25 stroke, `icon/default` |
| Icon style comparison | removed | 12 families × 12 sample icons; render kept as `style-comparison.png` |
| Brand marks | `256:14` | 99 `Brand/*` component sets, `Appearance=Light/Dark`, six category grids; masters shown on a white/black split swatch |
| Development icons · Review | `259:74` | Instances only: Light and Dark columns with explicit Color modes, 258 chips |

Files here:

- `manifest.json` — every component: name, category, Figma set/variant IDs and keys, upstream URL pinned to a commit, licence, SHA-256 of the downloaded SVG, and how the Dark variant was made.
- `glyph-grid.png`, `brand-masters.png`, `platform-masters.png`, `review-light-dark.png` — renders captured from Figma after the final fixes (glyph grid and review sheet) and before/after the reverse-ink fix (platform grid shows the fixed state).
- `scripts/` — `catalog.py` (the locked list), `fetch.py` (download, SVG safety check, checksums), `brands.py` (monochrome/brand-hex preparation), and the two Figma templates. The brand template was run against SVGs uploaded with `upload_assets`; replay only after checking the target state, because it is not a migration script.

Upstream sources (no package dependency added; SVGs were downloaded once and imported as editable vectors):

- Official kits: Antigravity (`antigravity.google/press`), OpenCode light/dark (`opencode.ai/brand`).
- lobehub/lobe-icons `ea434b9` (MIT), devicons/devicon tree `32fe1d3` (MIT), simple-icons `1bb2f6e` (CC0-1.0), lucide `53fab88` (ISC). Trademarks stay with their owners.

Known gaps (no reliable icon found, so nothing was invented): Continue (official asset is a wordmark only), Aider, Amazon Q Developer. Emacs and Electron keep their original low-contrast colours on black; there is no official reverse.

Checks: 196/196 Workflow role badges contain no `Status ·` ellipse (only the `Role` icon instance). All 99 sets have both variants; mono marks render black on white and white on black; review sheet inspected in both columns.

## Hugeicons refresh · 2026-11-08

The owner found the basic set dated and chose Hugeicons Stroke Rounded from `style-comparison.png`. Each `Icon/*` component kept its first vector node; its geometry was replaced with the flattened Hugeicons artwork and the other layers were removed. Instance overrides on that node (for example status colours) were checked on two instances and survive. Mapping: `hugeicons-map.json`. Issue is a composed Hugeicons-style circle with a centre dot (the `record` glyph alone has no dot). `glyph-grid.png` and `review-light-dark.png` show the result. The Lucide glyph URLs/checksums from the first pass are superseded.

### Library audit before publishing · 2026-11-08

All 18 component pages were scanned: 1,258 icon instances inside components, every one pointing at a local `Icon/*` master (no remote or duplicate icon sets, no loose hand-drawn icon vectors). The only overrides were 30 Status Badge 12 px icons forced to the old 2.2 px stroke; they now use 1.5 px. The ↵ characters in Command Result, Command Preview and Capsule Button are keyboard-hint text and stay. Chart plot markers on Analytics are data marks, not icons.

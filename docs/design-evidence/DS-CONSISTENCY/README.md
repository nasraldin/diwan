# Design System consistency pass · 2026-11-08

Figma: *Diwan — Design System* (`JxR18l6GTSHFpcfXbFd2I2`). Rules: [12 §5.3–5.4](../../12-design-system-and-brand.md).

## What changed

| Area | Change | Evidence |
|---|---|---|
| Icon states | New tokens `icon/hover`, `icon/accent-hover`, `icon/disabled`, `icon/success`, `icon/warning`, `icon/danger` (Light/Dark aliases of ink, indigo, emerald, saffron and rose primitives). New **Icon Slot** set (`280:10930`): Tone (Neutral, Brand, Success, Warning, Danger, On accent) × State (Default, Hover, Active, Disabled) with an `Icon` swap. Docs frame **Icon states** (`280:22339`) shows both modes. All icon glyph layers renamed `Glyph` so swaps keep the colour. | `icon-states-light-dark.png` |
| Arabic in RTL variants | 595 RTL variants on 15 pages now use the Arabic language mode (Readex Pro) and Arabic copy. 125 new `… AR` text properties keep English and Arabic separate. Nested components switch to their RTL variant. Only identifiers stay Latin (AJR-142, Ajrly, Claude, Codex, Telegram, file names, the `EN` toggle). | `rtl-arabic-map.json`, `status-badge-ar.png`, `feedback-dark-preview.png` |
| Override migration | 121 RTL instances that overrode a label (Menu items, Sidebar, review pages) had the override copied into the matching `… AR` property. | `migrate.js` |
| Dark previews | Every component page has a `<Page> · Dark preview` frame: instances of every variant in the Dark colour mode, in the same positions as the masters (16 pages, 1,420 instances). | `flows-dark-preview.png`, `feedback-dark-preview.png` |
| Bug: Dark header switches | The two *Agent freedom · Conversation* screens used a hand-built header filled with `material/group`, which vanished in Dark. Replaced with the **Toolbar Controls** component (Layout = Conversation). | `toolbar-controls-dark-fixed.png`, `agent-freedom-conversation-dark.png` |
| Bug: collapsed dots | Nav Item (collapsed) now uses an 8 px `count dot` bound to *Show count*; Project Item running dot and Runner Item status dot sit outside the tile/glyph with a gap, mirrored in RTL. Focus variants are now bound to *Show count* too. | `nav-item-dots.png`, `sidebar-collapsed-dots.png` |
| Bug: overlap on Flows | Capsule Button set had `maxWidth` 1400 while 2300 wide, so auto-layout shifted it 450 px left under Glass Icon Button. Limit removed. | `flows-capsule-row-fixed.png` |

## Scripts

`apply-ar.js` (per page, needs the map in a temporary string variable), `migrate.js` (copy RTL label overrides into `… AR`), `dark.js` (rebuild a page's Dark preview; idempotent by frame name). The temporary `_tmp · translation` collection was deleted after use.

## Follow-ups

- After the library is published, run `migrate.js` in the Desktop App and Notch files so their RTL instances keep custom labels.
- Export the 6 new icon tokens into `packages/tokens` with the next Figma token export (the committed export is checksum-verified, so it is not hand-edited).
- Arabic role names used here (Builder «المنفّذ», Reviewer «المراجِع», Implementer «المطوِّر») are not yet in the glossary; confirm and add them.

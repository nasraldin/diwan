# Diwan Notch · design evidence

Use the existing [Diwan — Notch](https://www.figma.com/design/95jc4vO80BbLmGU7KTux93) file in the owner's Diwan project. No replacement file was created after the owner moved it.

| Page | Current content |
|---|---|
| 01 · Activities (`0:1`) | 30 cases × EN/AR × Light/Dark = 120 MacBook views |
| 02 · Character startup & interaction (`2:147`) | 11 startup poses per theme, 5 interaction/reduced-motion poses per theme and 2 search endpoints = 34 frames |
| 03 · Settings (`3:175`) | 4 sections × EN/AR × Light/Dark = 16 MacBook views |
| 04 · Search & commands (`12:292`) | Empty, typing, results, scoped, no results and disconnected × EN/AR × Light/Dark = 24 MacBook views |

## Brand and presentation

Eye-based Diwan character: soft black body, native capsule eye proportions and brand cyan, without the D silhouette. Upper contours flatten into the notch during contraction/docking. Product logo assets remain unchanged. Finite hover, press, asymmetric thinking blink and readiness specimens are preserved. Dark prototype begins `13:563`; Light begins `13:865`. Both reach a same-page search endpoint. The old D-body startup layers were removed from all 32 character/interaction frames; all 146 attached activity/search headers now use eyes consistently.

Editable MacBook bezel, display, menu bar and base provide scale/context. Light-mode notch content uses one continuous black-to-charcoal vertical material with light text, joined at the same top edge as the black camera anchor. Dark uses dark content/light text. Standalone settings retains regular app theme styling. Brand desktop treatment uses the native palette; it is an illustration, not a screenshot of a real OS or a native wallpaper requirement. Existing shared semantic status variables, Capsule Button and Toggle remain in use.

Search includes a magnifier, caret typing specimen, selected result, explicit task scope, no-match and failure copy. It follows S10 command/Assistant boundaries. Prototype clicks are illustrative navigation and never execute a command.

## Verification

Rendered EN Light search, EN Dark search, AR Light search, EN Dark timer, AR Light timer, EN Light timer and native-brand awake pose. Fixed missing SVG body caused by namespace-prefixed SVG parsing; rebuilt from the original unprefixed asset. Removed unintended vector outlines and fixed light menu contrast. Current PNGs are saved here; older non-MacBook thumbnails were removed.

Prior i18n verification remains: 6 test files / 2126 tests passed; TypeScript and ESLint passed. This turn changes design/docs, not catalogs or executable product code. Documentation links and whitespace are checked before commit. No product runtime/CI or real-time animation playback certification.

## Remaining work

Prototype transitions are authored; exact interpolation requires runtime capture. Search input/keyboard/API and settings persistence are requirements, not implemented by static Figma frames. MacBook chrome is illustrative. Responsive overlay geometry, real hardware focus/click-through and accessibility tests remain required. Future widgets are conceptual. Long/native Arabic copy still needs complete editorial/fit coverage beyond sampled frames.

Scripts document construction stages: initial activity/settings composition, shared MacBook helpers, device/theme transforms, branded startup and search. They are evidence, not idempotent migration scripts; do not replay them over the live file. The startup page intentionally replaces its owned previous content; other scripts require explicit target-state checks before reuse.

## Light-mode attachment material

Applied continuous black-to-charcoal material to all 60 Light activity views, 12 Light search views and the Light startup search endpoint. Moved attached surfaces from y56 to the camera top y36, removing the white gap. Light result rows are dark neutral; text/icons/caret use light foreground. Locked, search and timer renders inspected and saved. Dark and standalone Settings surfaces were preserved. This fixes the material/attachment rule, not native runtime rendering.

## Eye character refinement

Owner chose eyes as the character identity, with a separate soft body suitable for docking. Replaced the animated D body in place; retained frame IDs/prototype destinations and the Light attachment material. Awake and docked renders inspected and saved; search header rendered after replacing its D icon. Updated requirements and exact startup body/eye geometry in the plan. Old D-awake thumbnail removed. Runtime interpolation/playback remains unverified.

## Soft satin material pass

Updated 32 character/startup/interaction poses with rounded cubic geometry, satin graphite gradients, native-palette edge light, inner highlights, cast shadow and luminous eye gradients. Rim/glow fade at docking; upper camera attachment remains black. Material study `25:290` provides a close-up. Awake MacBook renders verified in both themes and saved. A redundant light studio copy had an unreliable eye render and was removed; the verified Light MacBook view is the light-context evidence. Startup page now has 34 sequence/interaction frames plus one detail board. Geometry/material values are documented in the feature requirements and plan. No runtime playback certification.

## Consistency and layout audit

All attached surfaces now share local identity component `34:290`, centred at the top. Activity header/content/footer regions, document tiles and search rows use consistent padding, type and alignment. Expanded activity height320, compact136; primary visual height36 in a44px footer; trailing actions mirror for Arabic. Search height344 with reserved eye/input/scope/results/hint regions. Process/test completion uses actual completed/remaining/total specimens instead of generic series bars.

Mechanical readback: 120 activity identities +24 search +16 settings +2 startup search endpoints =162 linked/centred identities. All96 expanded action footers passed button bounds and trailing-edge alignment. No direct non-vector child exceeded its shell bounds. `layout-audit.json` records the checks. This is structural design evidence, not DOM accessibility or glyph clipping certification. Rendered timer, Arabic approval, document shelf, search, compact Arabic progress and usage reviewed. Fixed one missing-render eye copy by using a shared component everywhere. Runtime interaction remains unimplemented.

## Current attachment correction

`settings-attached-dark.png` and `settings-attached-ar-light.png` show in-notch settings. `search-light.png` and `character-docked.png` show shared attachment geometry. `attachment-audit.json` records 194 hardware anchors and 162 centred identities with no anchor/stacking/containment errors. The older layout audit predates this settings correction. Screenshots verify design composition, not native runtime playback.

Soft glass update: session-timer.png, settings-attached-dark.png, settings-attached-ar-light.png and character-docked.png show current actions and persistent brand lighting. glass-audit.json verifies material coverage.

`cover.png`: current Notch cover28:752, aligned to the Desktop cover typography and grid with a supporting brand-eye character.

Current label/glow correction: button-balanced.png plus refreshed session/settings/docked renders. balance-halo-audit.json checks112 single-line centred actions and160 unclipped ambient halos. This supersedes the earlier faint-rim-only treatment.

Whole-file audit: full-consistency-audit.json covers192 current MacBook screens,788 containers and control geometry. switch-ltr.png /switch-rtl.png and settings-controls-en-dark.png /settings-controls-ar-light.png show corrected equal-inset switches, including on/off states. Earlier audit files are historical snapshots.

Current top-edge/button correction: open-top-audit.json and activities-all-buttons.png (all96 Activities actions, visually inspected). The temporary Figma render board was removed. Spectral borders now omit the top closing edge; halo fields clip at display y0. Equal8px vertical padding supersedes the prior1px optical offset.

Workflow extension: see workflows/README.md for the108 new screens, linked prototype index, frame/copy fixtures, audit and representative render evidence. Existing notch design retained.

Current canonical controls/icons: see consistency/README.md. This includes the shared-master fix, removal of legacy scaled Arabic actions, semantic icons and wide-control typography/overlap regressions. Older screenshots and audits remain historical evidence.

## Mockups device, characters and styles (2026-11-08)

- `macbook-swap/`: notch screens on the shared `Device/MacBook` from Diwan — Mockups, on the light 1920×1080 stage, grouped into state sections.
- `variants/`:
  - Robot v1, Monkey v1 and Donkey v1 in Graphite, Indigo, Violet and Ocean;
  - identity marks and avatar poses;
  - Ask Diwan with the full character;
  - the Floating v1 shell;
  - settings pickers (EN, and AR Floating);
  - Monkey and Donkey startup and interaction frames.
- `icons/`: development glyphs, brand marks and the Hugeicons map, including `Paint Board`.

Rules and values live in [docs/22](../../22-diwan-notch.md), *Characters and notch styles*.

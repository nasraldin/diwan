# Canonical control and icon consistency

Current evidence for the same Diwan Notch file and the shared Capsule Button source.

## Causes found

1. Shared Capsule Button masters used primary-axis MIN alignment. A320px source instance put its content centre 55px left of the button centre. Individual HUG-width instance checks did not expose the master defect.
2. Legacy Arabic Activities instances carried scaled typography overrides. Changing their label reproduced Geist Medium13.09px/18.70px leading instead of Readex Pro 14px/24px. Their boxes could be centred while their visible typography still differed.
3. Older metric nodes retained overlapping positions when reparented. Fresh auto-layout metric cards remove that inherited state. Arabic activity value blocks also needed the same right anchor as their captions.

## Corrections

- Shared Design System Capsule Button set 68:1215: all 72 variants centre the visible content group and cross axis. No publication was performed.
- All 336 Notch action/index instances were recreated cleanly from the shared masters, preserving current label properties, icon selection, semantic language modes, glass appearance and reactions. This removes legacy scale/font overrides rather than stacking more patches on them.
- Product actions:40px high,18px side padding,8px top/bottom,14px Medium with 24px leading. Icon16px with 8px gap; centre the complete icon-label group. The 44 documentation index controls are 36px high with 6px top/bottom padding.
- Typed content icons reuse the existing Diwan library. Headers, preference rows/tabs, search result kinds, workflow items and metrics now have distinct roles. Directional icons mirror; status dots supplement labels. Icon foreground uses text/on-accent.
- 64 workflow metric cards rebuilt with explicit fresh stacks;16 Arabic activity metric blocks align with captions. File-format badges intentionally layer a page shape and centred format label in a non-layout container.

## Verification

- `source-button-regression.json`:144 cases across 72 shared variants, short/long labels at 240/480px widths; no centring failures.
- `wide-controls.json` / `wide-controls.png`:24 Notch cases from Activities/Settings/Workflows, EN/AR, intrinsic, 240px, 400px and 584px parent-fill widths. Correct fonts and leading survive label changes; group bounds match on both sides.
- `audit.json`:300 MacBook states,336 controls, correct locale typography, bounds and unintended-overlap checks; no failures. All 109 workflow/index frames remain reachable, including four existing S05 design handoffs.
- PNGs: inspected wide regression matrix and representative Activities, Settings, Search, Review and metric compositions.

`../scripts/action-normalize.js` is the migration used to remove scaled button instances; it replaces node IDs while preserving actions. `../scripts/action-regression.js` creates a temporary render board; capture/remove it after verification. Never rerun migration scripts blindly on an edited file. Temporary boards77:1012 and 82:1012 were removed after capture.

Earlier evidence folders are historical snapshots and may show text-only controls or old typography. These design checks do not certify product runtime rendering or accessibility.

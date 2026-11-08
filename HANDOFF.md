# COMPANION · Diwan Notch

Branch: diwan/COMPANION-discovery. Date: 2026-11-08.

## Done
- Single Figma feature file: https://www.figma.com/design/95jc4vO80BbLmGU7KTux93
- 60 EN/AR activity specimens; 11 startup poses + reduced-motion endpoint; 8 EN/AR settings screens.
- Actual Diwan logo and shared semantic colour/control bindings.
- Removed four exact task-owned obsolete pages from shared Design System; removed superseded repository design drafts/assets.
- Canonical feature requirements: docs/22-diwan-notch.md. Startup implementation plan: docs/superpowers/plans/2026-11-08-notch-startup.md.
- New glossary term: Diwan Notch / شريط ديوان / notch, matching both catalogs.
- i18n: 2126 tests passed, lint/typecheck passed. Current evidence and limitations in docs/design-evidence/NOTCH/README.md.

## Next
- Owner reviews the consolidated feature. Refine state/focus/responsive/light-context coverage and verify startup playback before publication.
- Implement dependent desktop/Assistant foundations, then activity metrics/clock contracts and native lifecycle; no runtime implementation is claimed by design specimens.
- CI, independent implementation review and acceptance evidence remain required before merge. Keep this handoff until PR is otherwise merge-ready, then remove in the final chore commit.

## Latest visual refinement
- Same moved file retained. 120 MacBook activity views, 16 settings views, 24 search views, 34 native-brand startup/interaction frames.
- Search added; real Light/Dark content styles; default animation now uses Diwan's actual SVG body and eyes.
- Prototype starts: Dark 13:563, Light 13:865. Search page 12:292.
- Requirements/startup plan updated; current rendered evidence replaces obsolete thumbnails. Runtime implementation/playback remains next.

## Light-mode continuity fix
- Removed the detached white-notch treatment; all Light activity/search surfaces attach at the black camera top and blend down into charcoal.
- Updated canonical material requirement and saved locked/search/timer evidence. No product runtime changes.

## Character direction
- Default notch character now uses brand eye geometry in a soft black body; D remains the product logo.
- Startup/interaction IDs retained, attached headers updated consistently. Current evidence: character-awake.png and character-docked.png.
- Requirements/plan specify body control points and independent eyes; runtime motion verification remains next.

## Satin character material
- Softer silhouette, graphite gradient, brand spectral rim and luminous eyes; glow/rim fade into the black notch on docking.
- Awake rendered in both desktop themes; detail board 25:290. Requirements and startup material contract updated.

## Consistency pass
- One satin-eye identity component used by162 attached views; standard header/body/footer grid and locale-aware trailing actions.
- Structural audit passed: centred identities,96 action footers and shell bounds. Representative renders saved; runtime/accessibility checks still pending.

### Unified attachment and in-notch settings · 2026-11-08

- Activities is the geometry reference. All 194 MacBook mockups share hardware component 37:1343 (184×20, square upper corners), behind content. Resting character uses an attached 224×44 shoulder silhouette.
- All 16 settings screens now open inside the 672×520 notch with section tabs, grouped controls and a trailing return action. No detached settings card remains. Search and prototype endpoints use 672px width and matching shoulders.
- Audit: 194 hardware instances, 162 centred identities, zero anchor/stacking/settings-containment errors. Evidence: attachment-audit.json, Dark settings, AR Light settings, search and resting character renders.
- Requirements/startup plan updated. Native runtime transitions, accessibility and CI remain pending implementation.

### Soft glass actions and persistent brand light · 2026-11-08

- Updated 112 Capsule Button instances with translucent glass gradients, reflective edges, 12px corners and upper highlights; retained labels, dimensions, actions and library links. Matched 64 settings tabs and72 search rows.
- Added static cyan–indigo spectral rims to120 activities,16 settings and24 search views, plus14 docked character/interaction poses. Large startup halo remains separate.
- Visually checked Light activity, Dark settings, AR Light settings and resting character. glass-audit.json verifies160 rims and112 action materials with zero errors (float tolerance .001). Saved refreshed renders and material script.
- Requirements updated; no runtime implementation or accessibility certification.

### Cover alignment · 2026-11-08

- Updated existing Cover28:752 in place, matching Desktop cover2:2:1920×1080,140px left grid, logo/status at120px, title group at430.5px and metadata at914px.
- Moved satin eye character to a transparent supporting visual on the right; retained the linked Diwan logo. Replaced stale date/component-count/platform metadata with actual platform, language/theme coverage and library attribution.
- Final rendered cover inspected for spacing and legibility; evidence: docs/design-evidence/NOTCH/cover.png. Other covers unchanged.

### Button balance and full ambient halo · 2026-11-08

- Corrected112 action instances:40px height,18px side padding, intrinsic single-line labels, centred layout with1px optical vertical adjustment. Fixed-width label boxes were rejected after rendering exposed wrapping.
- All160 attached activity/settings/search surfaces now have a separate ambient silhouette beneath the opaque shell; broad indigo/cyan light visibly surrounds the sides and lower edge. Border stops exactly match the floating character. Added matching filled-source halo to14 docked poses.
- balance-halo-audit.json:112 labels and160 halos, zero alignment/auto-width/clipping/layer-order errors. Visually inspected button close-up, EN activity, Dark settings, AR Light settings and rest. Fresh renders saved.
- Updated requirements and reproducible material script. No runtime product changes.

### Whole-file control consistency audit · 2026-11-08

- Fixed all52 switch instances: equal3px thumb insets rather than2px at the resting edge, with 44×24 tracks and18px thumbs. Mirrored on/off endpoints retained in AR.
- Traversed every current MacBook screen:120 Activities,16 Settings,24 Search and32 startup/interaction views (192 total). Checked788 auto-layout containers,112 action labels,52 switches,64 tabs and72 search rows; zero geometry/overflow/centering errors. Current full-consistency-audit.json supersedes earlier screen-count snapshots.
- Inspected enlarged LTR/RTL switches and full EN Dark/AR Light settings views with on/off controls. Saved render evidence. Requirements include the control geometry and future whole-file audit contract.
- Structural checks cover all screens; visual checks cover representative control/state compositions. Runtime/accessibility verification remains separate.

### Open top attachment and Activities button render pass · 2026-11-08

- Removed the top closing segment from160 attached spectral borders and14 docked character borders; shoulders/sides/bottom retain the brand gradient. Expanded halo fields clip at display y0 so lighting cannot draw a top separator.
- Reapplied equal8px vertical/18px side padding and geometric centring to all 112 actions, including all 96 Activities action. Intrinsic single-line labels retained.
- Rendered and inspected all 96 Activities buttons in a four-column EN/AR ×Dark/Light contact sheet, saved as activities-all-buttons.png. Temporary audit board56:882 and its descendants removed after capture.
- open-top-audit.json verifies174 open outlines,160 top-clipped halo fields and112 centred labels, zero errors. Activity/AR approval renders refreshed; requirements updated. No runtime implementation changes.

### Workflow extension · 2026-11-08

- Added only page 05 Workflows 59:14 in the existing Notch file. Preserved prior Activities/startup/Settings/Search/cover. Reused MacBook shell, linked eyes, glass actions, open top outline and clipped ambient halo.
- 27 states ×EN/AR ×Light/Dark = 108 new screens: change requests/evidence/approval handoff, failed-check recovery, agent/run/tool/usage, grouped notifications/reply success+failure, daily progress, machine resources/stale readings, feedback compose/review/local save, empty/offline/locked.
- Index 61:773 is the prototype starting point, with 44 variant links. 228 local screen links and 4 links to existing Desktop S05 designs. All 109 frames including the index are reachable. No real input/delivery/auth/action execution is claimed.
- Structural audit: 108 shells/identities/open outlines and 180 buttons, no bounds/alignment/destination errors. Representative render evidence and bilingual fixtures saved under workflows/.
- docs/22 and the workflow implementation plan document contracts, package ownership, privacy, stale/version handling and meaningful tests. Runtime desktop/server entry points remain scaffolds; production implementation and CI/accessibility/native tests remain next.

### Canonical icon and control correction · 2026-11-08

- Reproduced the shared master defect:320px-wide Capsule Button content was55px off centre. Corrected all 72 existing source variants in Design System set 68:1215 (file JxR18l6GTSHFpcfXbFd2I2), without publication or API changes.
- Found legacy Arabic Activities actions reverting to scaled Geist 13.09px instead of Readex Pro 14px after label changes. Recreated all 336 Notch action/index instances cleanly from the shared masters with explicit language modes, preserving labels, glass appearance, icons and reactions. Button IDs changed; screen IDs stayed stable.
- Reused Diwan icon components for 244 content headers, preferences/tabs, typed results, workflow items, metrics and 292 product actions. Directional glyphs mirror. Icons use text/on-accent.64 metric cards rebuilt as fresh stacks;16 AR activity values align with captions.
- Verification:300 MacBook states and 336 controls pass font/leading, group-centre, bounds and sibling-overlap checks.144 source regressions (72 variants ×short/long) and 24 Notch intrinsic/fixed/fill cases pass. Inspected the full wide-control matrix; temporary boards removed. All 109 workflow/index frames remain reachable;4 approval design links preserved.
- Current artifacts: consistency/ under docs/design-evidence/NOTCH, including source/wide regressions, audit, icon keys and PNGs. docs/12, docs/22 and workflow plan updated. Older instance-only checks were insufficient and are historical evidence.
- Source library remains unpublished. Product runtime/accessibility/CI verification remains pending implementation.

### Claude handover · 2026-11-08

- Owner requested handover while development/brand icon expansion was in progress. That handover is complete; its notes are folded into this file.
- Latest Figma-only change: removed196 clipped status-dot ellipses from Content role badges on Workflows59:14. Existing header status indicators retained. Catalog expansion and original-color brand reuse are not yet implemented.
- Researched official Antigravity/OpenCode/OpenAI assets and Lobe Icons/Devicon/Simple Icons sources. No vendor asset catalog, package dependency or library publication added. Previous stable control/icon work is commit cd2a362.
- Remaining: source/attribute vendor SVGs, expand existing Design System Icons page, reuse correct brand identities in Notch, verify removal/appearance/layout/links, save evidence and commit.

### Development icons and brand marks · 2026-11-08 (Claude)

- Done: 30 development glyphs + 99 brand mark sets (Light/Dark) on Design System Icons page; review sheet; provenance manifest and scripts in docs/design-evidence/NOTCH/icons/; docs/12 §5.2 and docs/22 updated. 0 status dots left in Workflow role badges.
- Next: owner publishes the Design System library; then place `Brand/Claude`, `Brand/Codex`, `Brand/Gemini` (Dark) in Workflows 09 agent-inbox and `Brand/Codex` in 03 review-evidence (EN/AR × Light/Dark), re-run overlap, centring and link checks, save renders.
- Open question: OK to publish the library now? Publishing also releases the earlier unpublished Capsule Button and other pending library changes.

### Hugeicons refresh · 2026-11-08 (Claude)

- Owner asked for modern basic icons. Built a 12-family comparison (board removed after the decision; render kept in `design-evidence/NOTCH/icons/style-comparison.png`); owner chose Hugeicons Stroke Rounded (MIT).
- Swapped artwork in place in all 94 `Icon/*` components (20 px, 1.25 stroke, `icon/default`). Names/keys unchanged; instance colour overrides survive. RTL icons mirror their LTR versions. Docs 12 §5.2; evidence in `docs/design-evidence/NOTCH/icons/`.
- Desktop and Notch files pick up the new artwork once the library is published and the update is accepted there.
- Pre-publish audit: 1,258 icon instances across 18 component pages all use the refreshed masters; Status Badge 12 px icons reset from 2.2 to 1.5 px stroke. Library is ready to publish.

### Design System consistency pass · 2026-11-08 (Claude)

- Icon states: 6 new `icon/*` tokens and the **Icon Slot** set (`280:10930`, Tone × State, icon swap) with a Light/Dark docs frame.
- Arabic: 595 RTL variants on 15 pages switched to Arabic mode and Arabic copy; 125 `… AR` text properties; 121 RTL label overrides migrated. Only identifiers stay Latin.
- Dark: `<Page> · Dark preview` frames on all 16 component pages.
- Bugs fixed: Dark header switches in *Agent freedom · Conversation* (now Toolbar Controls instances); collapsed Nav/Project/Runner dots no longer overlap glyphs; Capsule Button row overlap on Flows (bad maxWidth).
- Evidence and scripts: `docs/design-evidence/DS-CONSISTENCY/`. Rules: docs/12 §5.3–5.4.
- After publishing: run `migrate.js` in Desktop App and Notch; export the new tokens; confirm Arabic role names for the glossary.

### Diwan — Mockups file · 2026-11-08 (Claude)

- New file in the Diwan project: https://www.figma.com/design/dlphG7gLp1ALTUU8nTCTpu (Cover, Devices, Screens, Scenes).
- Devices: `Device/MacBook` (Notch geometry, camera housing toggle), `Device/iPhone` (402×874), `Device/iPad · Portrait` / `· Landscape` (820×1180), `Device/Browser window` (Light/Dark, Address text). Each has a `Screen` instance swap; defaults live on the Screens page (macOS Desktop Light/Dark, placeholders).
- Scenes: Mac + iPhone (Dark), MacBook (Light), Browser (Light). Cover uses the published Diwan logo.
- Next: publish the Mockups library; then the Notch file can replace its hand-built MacBook chrome with `Device/MacBook` instances (300+ screens, done after publish). An earlier empty copy was created in drafts by mistake (`H2exMat4UFMJfUhbXJcKpp`); delete it.
- Arabic added to Mockups: `Screen/macOS Desktop` now has `Language=English/Arabic` (RTL menu bar «ديوان  ملف  تحرير  عرض», clock and Wi‑Fi on the left, mirrored wallpaper); `Device/Browser window` has `Direction=LTR/RTL` (window controls on the right in RTL); placeholders carry Arabic labels; each scene has an `· AR` mirrored version with an Arabic caption.
- Mockups fixes: `Device/MacBook` is now a set with `Language=English/Arabic`; each language has its own swap (`Screen`, `Screen AR`) and default desktop. Arabic scenes use the Arabic MacBook. Screens page re-laid out (placeholders no longer overlap the 2×2 desktop set; labels and sizes added; dashed placeholder outlines; one text size). Devices page re-spaced after the MacBook set widened (no overlaps).
- Mockups wallpaper redesigned: original vector layered waves in the Diwan palette (three soft gradient waves with light edges, two blurred depth glows, faint signal rings; calm top area for the notch), chosen by the owner over a crossing-ribbon variant. Separate Dark and Light colourways; Arabic variants mirrored. Menu bar day changed to Friday («الجمعة»).
- Workspace Switcher RTL: Arabic initial optically centred (tile bottom padding 10 in RTL; «ع» ink now 8.2 / 8.1 px above/below in the 28 px tile) and new `Initial AR` property (default «م» for «المنزل»); Sidebar RTL instances keep «ع». The downstream migrate.js also copies `Initial` → `Initial AR`.
- Rename and project colours (all Figma files + docs): ISKAN → Auvra; Arabic surfaces use «أجرلي» and «أوفرا» (DS 36 texts, Desktop ~1,080 texts; iOS/Web/Android/Notch/Mockups had none). Project Item master no longer uses `status/running`; projects get `tile/*` colours (Ajrly teal, Auvra orange, Diwan indigo, Homelab green): DS 26 + Desktop ~900 tiles. Rules in docs/12 §5.4 and docs/19 §4.
- Pre-publish cleanup (2026-11-08): removed `.Deprecated/Icon Rail` (0 uses in Design System, Desktop App and Notch) and its stale section text. Fixed a rename side effect: Project Item `Name`, Approval Card Compact `Context`, Breadcrumb `Level 2` and Bottom Sheet `Body` were shared between LTR and RTL, so English showed «أجرلي»; each now has an `… AR` property (EN defaults restored, 3 RTL overrides migrated). Audit: no hidden/empty/temporary layers left (hidden layers that remain are property-driven optional parts), no temp variable collections, Mockups file clean (all components in use except the iPad frames, kept for other files).

## 2026-11-08 · Arabic agent chips
- Done: Desktop RTL agent chips translated (272); Agent Chip Focus variants bound in the Design System; agent names added to `rtl-arabic-map.json`.
- Next: user republishes the Design System, publishes Mockups from the team-project file `dlphG7gLp1ALTUU8nTCTpu` (not the drafts copy), and enables both libraries in Notch; then swap the Notch MacBook chrome to `Device/MacBook` and run `migrate.js` in Desktop and Notch.

## 2026-11-08 · Notch MacBook swap
- Done: 300 Notch MacBook screens use `Device/MacBook` from Mockups; docs/22 states the rule.
- Next: user enables both libraries in Notch and Desktop; then run `migrate.js` and place brand marks in Notch Workflows 09/03.

## 2026-11-08 · Notch staging
- Done: Notch screens staged like the Mockups scenes, camera housing hidden, 70 state Sections, unused page-01 components turned into frames; docs/22 updated.
- Next: user marks Sections Ready for dev and enables both libraries in Notch and Desktop; then `migrate.js` and brand marks.

## 2026-11-08 · Notch characters and Floating style
- Done: Robot v1 / Monkey v1 / Donkey v1 characters and identity marks, Floating v1 shell, settings pickers, docs/22 + glossary + i18n keys.
- Next: owner review of the character designs and the Arabic option names (see PR).

## 2026-11-08 · Notch native implementation plan
- Done: `docs/superpowers/plans/2026-11-08-notch-native-implementation.md` (tasks N0.1–N6.4, packages, platform matrix, motion contract, risks, evidence) and ADR-0013 (Proposed: Electron panel + thin macOS addon). docs/22, docs/15 and the ADR index link them. Paint Board icon swapped into the 8 colour rows after the Design System publish.
- Owner approved ADR-0013 and the dependencies (2026-11-08). Monkey/Donkey startup and interaction designed (page 02). Next: spike N0.2 on real hardware in its own branch. Test VMs: Tart (Ubuntu, Fedora, clean macOS), UTM (Windows 11 ARM).

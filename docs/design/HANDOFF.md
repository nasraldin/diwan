# HANDOFF — Diwan desktop screens (DIW-001 … DIW-015)

**Historical design log.** [Workspace styles](../diwan/workspaces.md) supersede old frame approvals for new desktop work. Keep the original design history for beta maintenance.

> Permanent design status for Figma work (screens, design system, iOS). It lives on `main` and is updated by design PRs; it is never removed on merge. Code tasks use the root `HANDOFF.md` instead ([16 §2](../16-conventions.md)). Moved here from the root `HANDOFF.md` in DIW-101.

Branch: `design/DIW-001-s12-first-run`. Figma: *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`) and *Diwan — Design System* (`JxR18l6GTSHFpcfXbFd2I2`).

## Done
- **Audit v0.4** of the design system: findings and fixes are in [12 §9](../12-design-system-and-brand.md), rows 1–28. The rules that came out of it are in the same section.
- **Voice and copy rules** in [19](../19-voice-and-copy.md), linked from CLAUDE.md, AGENTS.md, README, glossary and conventions.
- **Screens** (every row in EN·Light · EN·Dark · AR·Light · AR·Dark; frame maps are in each spec):

  | Screen | Page | Section | Rows |
  |---|---|---|---|
  | S12 First run & sign-in | 00a | see S12 spec | 14 sections |
  | S14 Workspace overview | 00b | `66:2718`, `67:1882`, `69:9127` | 12 |
  | S15 New project | 00c | `73:2`, `74:3240`, `75:6163` | 13 |
  | S16 Assistant | 09 | `77:2` | 10 |
  | S01 Home | 01 | `79:2` | 6 |
  | S02 Board | 02 | `100:798` | 7 |
  | S03 Task detail | 03 | `100:20681` | 9 |
  | S05 Approval | 03b (new page) | `100:93046` | 6 |
  | S04 Run | 04 | `101:53202` | 8 |
  | S06 Notifications | 07 | `103:93010` | 9 |
  | S07 Agents | 04 | `105:8191` | 6 |
  | S08 Usage | 05 | `109:3873` | 6 |
  | S09 Settings | 06 | `113:188` | 14 |
  | S10 Command palette | 08 | `119:2` | 6 |
  | S11 Plan proposal | 02b (new page) | `120:2089` | 7 |

- **Arabic spelling sweep:** tanwīn al-fatḥ goes on the letter before the alif. Applied to every default string in the design system and to the desktop file.
- **RTL fix:** `row()` in the stored builder lib already mirrors children in RTL. Screen scripts no longer flip rows a second time. S02, S03, S04 and S05 were rebuilt after this fix.

- **Sidebar modes (DIW-016):** every desktop frame with an app sidebar now has the sidebar toggle. Each screen (S01–S11, S14–S16) has a *Sidebar collapsed* row in all four variants, showing how its content reflows. S01 also has a row with the hover tooltip and the projects flyout. The rule is in [12 §5.1](../12-design-system-and-brand.md). Builders read the shared `mode` flag (`collapsed`); `runC` builds a collapsed row from any screen script.

## S17 Languages & text (DIW-018, 2026-11-08)
- New page **06b · Languages & text (S17)** `162:2`, section `162:3`: 12 rows × EN/AR × Light/Dark = 48 frames. Frame map and design decisions: [S17](../screens/S17-languages.md) › Design.
- Built through the official MCP (Plugin API), no Figma Agent, no AI generation, nothing published. Frames are clones of S09 *Approvals* (`113:11953`, `113:12278`, `113:12601`, `113:13046`) with new content from library components, text styles and colour variables only (2,272 instances, 0 image fills; fonts Geist, Geist Mono, Readex Pro).
- The builder is stored this time: `docs/design-evidence/DIW-018/scripts/s17-lib.js` (helpers, RTL rules, ids) and `row-a.js`. Pitfalls found: `clone()` of a section child lands on the page (move it back into the section); set the breadcrumb label after switching language; Arabic text in English frames needs Readex Pro (Geist has no Arabic glyphs) — set it with the Language mode or on the Arabic run, never by detaching the style (fixed on 12 November, see below); an empty auto-layout frame defaults to 100 px tall.
- Session `fa582761-bd57-467e-b0d9-90da64c2ab15`. Evidence screenshots in `docs/design-evidence/DIW-018/`.
- Not done (stays in DIW-018): B steps 1, 2 and 4; loading, error, locked and pack-disabled states; active packs in S09 *Appearance & language*. The iOS & iPadOS subset was drawn on 12 November ([below](#s17-languages--text-ios--ipados-diw-018-2026-11-12)). A translate icon for the library is a candidate.
- DIW-018 was first committed as DIW-014, which S10 already used; renamed before merge.

## Library publish follow-up (2026-10-30)
- Published library pulled into the desktop file. 21,700 top-level instances were swapped to the published versions with their overrides kept. Renamed variants (the new `Mode=Expanded` axis, Glass Icon Button) were matched by their remaining properties.
- The 60 hand-built collapsed rails are now *Sidebar* `Mode=Collapsed` instances, with workspace, active page, projects and machine states carried over. The 4 hover flyouts are *Sidebar Flyout* instances. The 376 expanded-sidebar toggles use the library `Icon/Sidebar` and `Icon/Sidebar RTL`. The *Local stand-ins* page is deleted. Builders (`app` → `railSB`, `sbToggle`) now use the library components.
- Title/XL: the two remaining Display fallbacks are switched.
- S02 **List view** row built (`134:426`, `134:1005`, `134:1527`, `134:2118`).
- Overrides that now match the library (Tab count fills, Toggle off fill, hidden KPI arrows, skeleton widths, Key Value row fills) render the same and were checked visually. They're left in place, because the API can only reset all of an instance's overrides at once, which would also drop its text.

## Account Meter on S01 (2026-10-30)
- The library was republished with Account Meter and Chart Frame. S01's *Usage today* rail now uses Account Meter instances (State Active and Cooling, Direction LTR and RTL) in all 64 places on the page: every theme, language, state and collapsed row. The hand-built meters are gone.
- Copy carried over through the component's text properties. In Arabic the Active usage line is shortened to "42% من فترة 5 ساعات" with "يتبقّى نحو ساعتين و40 دقيقة", so both fit side by side in the 320 px rail; there is no LRM, so "42%" reads first. Cooling uses "Limit reached / Resets at 14:00" and "بلغ الحدّ / يُعاد التعيين عند 14:00".
- The stored `run01` script still builds the old hand-built meter. Don't re-run it for S01 without switching it to Account Meter first.

## Variable code syntax (DIW-103, 2026-11-07)
- The owner approved completing the code syntax in the Design System library so `packages/tokens` can take every name from Figma. 128 entries were set through the official MCP. This changed metadata only: there are no visual changes, and the library was not published.
- WEB was added to 17 primitives (indigo/*, ink/350·420·450·520, saffron/600, emerald/600), layout/*, material/selected, border/input and type/hero·title-xl·body-l(-strong).
- `bg/running-subtle` had the same names as `bg/accent-subtle`. It is now `--dw-bg-running-subtle` / `Color.dw.bgRunningSubtle`. The chart/* iOS names change from `Color.dwChartSeries1` to `Color.dw.chartSeries1`.
- iOS names are now `CGFloat.dw.*` for Dimension and `dwLanguage.*` for Language. Primitives have no iOS name. The naming table is in [12 §2](../12-design-system-and-brand.md).
- Every new variable needs WEB and iOS code syntax (primitives need WEB only), or the token build fails.

## S09 / S06 copy fixes (DIW-104 review, 2026-11-08)
- S09 quiet hours helper was wrong: it said push, Telegram and WhatsApp wait, but critical notifications ignore quiet hours (docs/08 §2). Now "Only critical notifications break through" / «تصل الإشعارات الحرجة فقط», as in docs/07 §1.
- The five settings helpers (quiet hours, approval timeout, on timeout, remote approvals, stall timeout) lost their full stops: they are single-line helpers (docs/19 §3).
- The remote-approvals label is «الموافقة من Telegram أو WhatsApp أو البريد الإلكتروني». The short channel chips keep «البريد».
- Severity groups (S09 routing rows, S06 filter tabs): "FYI" / «للعلم» became "Info" / «معلومات», to match the glossary severity Info / «معلومة». "Updates" / «التحديثات» stays as the plural group label of Update / «تحديث». Badges use the singular glossary names; groups use the plural.
- Still to sweep: other single-line helpers on S09 that end with a full stop (e.g. Away mode).

## Pre-DIW-106 audit fixes (2026-11-08)
- New variable `font/mono` in the Language collection: Geist Mono in both modes, code syntax `var(--dw-font-mono)` / `dwLanguage.fontMono`, scope Font family. Bound on all 752 Geist Mono text layers in the Design System. Needs a library publish, then a fresh token export (packages/tokens) to pick it up together with the six icon colour tokens added after the DIW-103 export.
- S09 stall-timeout helper (Arabic) was ambiguous: now «يتفقّد ديوان الوكيل إذا مضت هذه المدة دون أي تقدّم». English unchanged: "Diwan checks on an agent that hasn’t made progress for this long".

## Next
- Every desktop screen (S01–S12, S14–S17) is designed; S17 (DIW-018) is complete on desktop and in the iOS & iPadOS subset. The iPhone core (DIW-008) is designed: pair and sign in, Home, Inbox, Approval, Run, Ask, Board, Task detail, Usage and Settings, and S13 push notifications ([below](#iphone-core-diw-008-2026-11-12)). S13 is complete on iPhone (DIW-009) and the iPhone SE fit check is done (page 11). The iPad layouts (DIW-013) are designed: S12, S14, S01, S06, S02, S03, S05 and S16 in landscape and portrait, and a Split View check ([below](#ipad-diw-013-2026-11-12)). S17's iOS & iPadOS subset (DIW-018) is designed on iPhone and iPad ([below](#s17-languages--text-ios--ipados-diw-018-2026-11-12)), and its remaining desktop rows are drawn ([below](#s17-languages--text-remaining-desktop-rows-diw-018-2026-11-12)). The iOS & iPadOS file has no screens left in DIW-008/009/013. Prototypes (DIW-012) run end to end on desktop, iPhone and iPad ([below](#prototypes-f0-f1f3-f7-diw-012-2026-11-12)). The web (DIW-011) is designed: sign-in and pairing, Home, Board with task detail, Approvals and the Assistant at 1440, 1024, 768 and 390 ([below](#web-diw-011-2026-11-12)). Android is on hold.

## Decisions
- Board: any column collapses to a rail. Backlog and Done start collapsed, so five working columns fit beside the sidebar.
- Tab is the section-tab component again. Segmented Control is for 2–3 option toggles.
- Copy says “change request”, not “PR”. In Arabic, signed diff numbers are written as words.
- A locked policy hides *Always allow here*.
- Arabic prefixes never join a Latin word or a tatweel. Signed numbers and mixed amounts are written as words or bidi-isolated.
- Every chart, bar and ring is drawn to its real values, and totals add up across a screen.
- S09 shows quiet hours as 22:00–07:00. That is a filled-in example; the default is 23:00–07:00 ([07 §1](../07-settings-and-policies.md), [08 §4](../08-notifications.md)), decided in DIW-102.

## Open questions
- None.

## Merged from main · DESIGN-REFINE (PR #4)

### PR delivery · 2026-10-30

- Owner authorized pushing this branch and opening a PR against main. Worktree retained for review; Figma remains unpublished.
- Pre-push checks: branch diff whitespace clean; evidence JSON parses and saved validation problems are empty. No runtime manifest or test suite exists in this docs-only checkout.

### Latest · component consistency refinement

- Applied owner feedback live through official Figma MCP: 4px exposed bar tops with flat stack joins, 12px clipped theme previews, and 16px card surfaces matching existing Option Card/KPI material tokens. Chart tooltips use the native 8px radius. No new tokens or public families.
- Checked 140 card/row variants, all 24 theme previews and 28 exposed bar tops. Grouped rows retain flat joins inside rounded containers; grouped header focus is inset to avoid clipping. Neutral loading placeholders and tracks remain visible in Dark mode. Centered loading text is preserved.
- Refreshed and visually inspected 20 analytics sheets plus 4 coverage boards across EN/AR and Light/Dark. Latest structural validation reports no problems; saved mutation IDs in `consistency.json`. Counts remain 153 public families /1,135 variants. Unpublished; no Figma Agent or AI generation used.
- Evidence and documentation committed locally. Next: owner review of the live refinement. Runtime tests, lint, type-check and CI are not applicable to this docs-only checkout.

### Previous · loading text alignment

- Owner requested centered text beneath the logo. Updated all 8 Branded Loading Surface masters (Starting, Connecting, Progress, Error × LTR/RTL); all 16 brand/status text layers read back CENTER. Refreshed and inspected the 4 Appearance review renders in Light/Dark and EN/AR. Still unpublished.

### Screenshot-derived library expansion

- Owner approved “go ahead and build them correctly.” Built through official Figma MCP; no Figma Agent, AI generation or publishing.
- Added 12 public families /168 variants; extended Bar Chart 1→28, KPI Tile 4→8, Disclosure Row 4→24; Help Card retains two masters with optional icon/badge/metric. Public total 153 families /1,135 variants (same baseline scope). Internal plot set has 24 geometry variants outside that count.
- Masters page Analytics & Appearance `135:14`; review page Analytics · Review `139:2363`, 20 linked EN/AR × Light/Dark sheets. Entry: https://www.figma.com/design/JxR18l6GTSHFpcfXbFd2I2/Diwan?node-id=139-2364
- State-aware native editable charts, theme cards, filters, information rows, meters, metric groups and loading surface are built. Original Help/Disclosure/KPI/Bar master IDs preserved. KPI/Bar sets moved to the new master page so their larger matrices have room.
- Validation: expected variants, original IDs, chart direction/data/state consistency, actual nested font counts, no image-filled nodes, all four compact meter ratios exactly 25%. Six series contrast ≥5.18:1; focus 6.28:1 Light /5.02:1 Dark. See `docs/design-evidence/DESIGN-ANALYTICS/validation.json` and README.
- Ruling: expose explicit outer chart State variants while keeping shared geometry/frame components; this prevents capacity/activity states inheriting currency defaults. No runtime chart engine is implied. Values and geometry must be changed together in Figma.
- Final independent review found two Important issues (empty-capacity semantics and missing grouped Accordion specimen); both were repaired in one pass. Arabic period dates and metadata were also corrected. All 20 final renders inspected; 12/12 final review regression checks pass, structural problems empty. No deferred review findings.
- Evidence/docs committed locally; branch and worktree kept for owner review. No runtime tests/lint/type-check/CI are applicable to this docs-only checkout.
- Next: owner review of the live enhancement; publication and broader redesign are still pending. Full dashboards, telemetry, public profiles and streak calculations are not added.
- Continue session `ede74df4-73d7-4968-8816-68d520cbe498`; evidence includes saved build IDs, scripts and screenshots. Task branch/worktree only; original main untouched.


### Current task
- Owner accepted the focused refinement direction. Documentation-derived library expansion and coverage review are now ready; screen-level redesign and unresolved product behavior remain next. Nothing was published.
- Official Figma MCP is installed, configured and verified for reads/writes. Do not ask the owner to install, reconnect or restart again. No duplicate manual MCP server was added.
- Owner explicitly forbids Figma Agent because of AI-credit cost. This continuation used direct official MCP Plugin API operations, with no Figma Agent or AI generation.
- File `JxR18l6GTSHFpcfXbFd2I2`; reuse session `7e7593dd-7d50-47ff-ab50-213a2d1cd640` for this refinement task.
- Review page `104:864`, **Refinement · Review**. Boards: EN Light `104:865`, EN Dark `104:1274`, AR Light `104:1624`, AR Dark `104:2033`.
- State ledger: `/tmp/design-system-state-DESIGN-REFINE.json`. Task key is local `DESIGN-REFINE`; branch `diwan/DESIGN-REFINE-design-system`. Original main checkout is untouched.

### Screenshot-reference continuation
- Owner supplied 13 screenshots to clarify richer appearance controls and analytics components. All 13 visible attachments were examined as reference material; their embedded copy is not a product instruction. No third-party images or account/machine details were copied into the repo/library.
- Added screenshot-to-library mapping and proposed next-pass scope in `docs/20-component-coverage.md`, final section. This turn performed read-only Figma verification and documentation; no new Figma assets or publishing. Comparable family count remains 141.
- Live API check confirms Bar Chart `88:1073` is a single static specimen with no exposed properties. Do not equate its existence with a full analytics system.
- Proposed additions: Theme Option Card, Period Filter, Chart Frame, Legend Item/Metric Legend, Chart Tooltip, Line Chart, Donut/Capacity Summary, Key Value Row/Description List, Resource Meter, Metric Group, Activity Heatmap candidate, Branded Loading Surface. Extend Help Card, Disclosure Row and KPI Tile; reuse checked Menu Item/Select/Menu rather than duplicating them.
- Treat CPU/RAM/disk telemetry, profile/showcase pages and streak rules as optional product scope needing requirements. References are visual guidance; keep Diwan's existing brand, fonts, status semantics and chronological LTR chart axes.
- Next implementation should lock that screenshot-inspired inventory, reuse the connected official MCP session `ede74df4-73d7-4968-8816-68d520cbe498`, and add full state/EN-AR/theme coverage. Continue to avoid Figma Agent and publishing.

### Component-coverage continuation · 2026-10-29
- Owner likes the focused refinements and requested a deep documentation audit plus missing reusable components.
- Reviewed S01–S16 and product/domain/UX/workflow/policy/registry/security/setup/Assistant requirements. Coverage and screen ownership: `docs/20-component-coverage.md`; README/design-system index updated.
- Baseline inventory: 131 families / 868 variants or standalone components, excluding icons/brand/archive. Added ten families / 44 variants, extended Account Meter by four variants: current comparable total 141 families / 916 variants or standalone components.
- New master page **Product Patterns** `116:14`; ten families: Disclosure Row `116:47`, Question Card `116:94`, Attachment Chip `116:137`, Device Session Row `116:156`, Delivery Row `116:167`, Registry Item `116:208`, Budget Meter `116:225`, Policy Resolution Row `116:250`, Secret Field `116:307`, Panel Shell `116:381`.
- Account Meter `88:1011` now includes Active/Cooling/Exhausted/Disabled/Error × LTR/RTL. New unavailable-data specimens hide quota bars instead of inventing zero usage.
- Review page **Coverage · Review** `118:14`; boards EN Light `118:15`, EN Dark `118:292`, AR Light `118:511`, AR Dark `118:787`. All new variant axes plus delivery-error content and Disabled/Error account states appear in both languages/themes.
- Final structural/font checks: ten new families / 44 variants, direction parity, four boards, 48 nested instances per board, no image fills, expected Geist/Readex Pro/Geist Mono, `errors: []`. All four final screenshots inspected. Evidence: `docs/design-evidence/DESIGN-COVERAGE/`.
- Figma session for this distinct coverage work: `ede74df4-73d7-4968-8816-68d520cbe498`. State ledger `/tmp/design-system-state-DESIGN-COVERAGE.json`; builder script `/tmp/diwan-coverage-build.js`. Use this session for continuing coverage work; earlier session below belongs to focused refinement.
- New assets are design contracts, not executable interactions. Budget geometry is a specimen; app code must derive it from data. Secret examples use only bullets or `[example value]`. Provider-keychain hint is configurable and must be replaced for server-stored code-host credentials.
- Kept full Home/Board/Settings/onboarding/Assistant layouts in screen scope. Existing Kit check page was inspected and left untouched.
- Open product decisions in report: catch-up ≥1h vs ≥4h, expiry copy vs policy timeout outcome, task-card state taxonomy, six resolution scopes vs four navigation scopes, paused primary action/mobile Diff/native biometric fallback/setup counting. Do not invent behavior to fill these gaps.
- No publishing, Figma Agent, AI generation, product-code changes or dependencies. One transient MCP read transport failure recovered; final verification completed normally.

### Done
- Earlier foundation pass: lapis Running aliases/badge surfaces; dark accent-hover contrast; border/idle aliases; Menu Bar Running/Paused semantics; Secondary button stroke sizing; Mono/L KPI style; account state labels.
- Button grid repaired in place and Primary made default. Existing 64 IDs preserved; Focus/Pressed added for 96 variants. Six states: Default/Hover/Focus/Pressed/Disabled/Loading. Loading labels are reusable; new states preserve label/icon properties.
- Capsule Button now has the same six states (72 variants), Arabic label/loading properties, matching Glass stroke sizing, separated focus outlines, and bound root dimensions.
- Matched existing spacing/radius values bound on 68 Work and 82 Flow component roots. No new dimension scale created.
- Input radius normalized to token 8; Checkbox radius to token 4, target 24 × 24; Toggle target 44 × 24. These are desktop targets.
- Usage: reusable Estimated value and estimate-note properties; separate Arabic copy; state-specific quota properties; bar/text percentages aligned at 42/97/100 and bars bounded to tracks.
- Approval Card RTL copy localized in all four states; separate Arabic Title/Context/Policy defaults; currency ranges monospaced and LTR-isolated. Nested action buttons remain linked instances.
- Bottom Sheet now has Medium/Large × LTR/RTL. New RTL masters `100:1755`, `100:1774`; Arabic body/actions, mirrored header, mono project identifiers.
- Four-mode editable specimen boards built from live local instances. Each board includes 99 instances (nested included), zero image fills. All four screenshots inspected; fixed clipped focus rings, missing loading-label binding, and accidental cross-language shared defaults.
- Font readback: Geist/Geist Mono for EN; Readex Pro/Geist Mono for AR. Structural audit returned expected counts and `errors: []`.
- Documentation: `docs/12-design-system-and-brand.md` §7; saved snapshots and acceptance evidence in `docs/design-evidence/DESIGN-REFINE/`.

### Next / limitations
- Owner reviews the live focused pass before publication or broader redesign. Preserve brand identity and indigo accent.
- Full app compositions, conversation action hierarchy, informational Toast material and a library-wide accessibility/interaction audit remain follow-up scope. Current review boards are component specimens, not full application screen/state coverage.
- Mobile sheet main actions are larger than desktop controls; current desktop target work is not a certification of all mobile tap targets.
- No app code/package manifest exists in this checkout. Runtime tests, lint, type-check and CI were not run; evidence is Figma structure/font/geometry readback and four rendered screenshots.
- API pitfalls: cloning can lose component-property references; rewire them explicitly, but do not recurse into protected instance sublayers. Setting text on a shared property can change defaults across languages; use separate AR text properties. Auto-layout wrappers can clip focus outlines; disable clipping on review wrappers.
- Figma tools require loading the relevant skill before each `use_figma`; use local masters for unpublished changes rather than importing stale published assets. Keep writes sequential.

## Diwan Notch · consolidated design · 2026-11-08

- Sole feature file: [Diwan — Notch](https://www.figma.com/design/95jc4vO80BbLmGU7KTux93). Activities `0:1`: 30 EN/AR cases. Startup `2:147`: 11 poses + reduced motion. Settings `3:175`: 8 EN/AR screens.
- Real Diwan SVG symbol, imported brand accent and semantic status variables; existing Capsule Button/Toggle instances. Session, task estimate, provider reset and measured process progress are distinct.
- Removed only this task’s four superseded pages from the shared Design System: 227:51, 228:14, 232:14, 235:14. Other library and desktop work preserved.
- Source of truth: docs/22-diwan-notch.md. Startup plan: docs/superpowers/plans/2026-11-08-notch-startup.md. Current evidence: docs/design-evidence/NOTCH/README.md.
- Proposed representative designs; further state coverage and native playback, accessibility, runtime/CI verification remain required. Future widgets are conceptual. No library publication or product implementation.

### MacBook themes, search and native-brand motion · 2026-11-08

- Continued in the same Notch file after owner moved it into the Diwan project. No new file or project move.
- Activities now 120 EN/AR/Light/Dark MacBook views; Settings 16; new Search & commands page `12:292` has 24 views. Empty/typing/results/scoped/no-results/disconnected coverage.
- Replaced generic startup geometry in `2:147` with native Diwan body and original eyes. 34 startup/interaction frames total. Dark start `13:563`, Light `13:865`. Hover/press/thinking/readiness/reduced-motion plus local search endpoints.
- Light expanded content now uses light semantic surfaces and dark text; Dark uses dark surfaces/light text. Both shown inside editable MacBook chrome and branded desktop context.
- Render evidence refreshed; native SVG parsing/outline/contrast issues fixed. Docs/21, S10 and startup plan updated. Prototype authoring is not runtime playback certification.

### Continuous light-mode notch material · 2026-11-08

- Light notch/search now joins the camera at y36 with black at the top, fading vertically into charcoal below; light text/icons and dark neutral result rows. No separate white card or gap.
- Updated 60 Light activity cases, 12 Light search cases and the startup Light search endpoint. Dark and standalone Settings unchanged.
- Locked/search/timer render evidence saved; requirements define the material stops and production token follow-up.

### Eye character refinement · 2026-11-08

- Owner prefers brand eyes in a separate character rather than the D glyph as body. Updated 32 startup/interaction frames in place, preserving IDs and transitions. Page `2:147` is Character startup & interaction.
- Soft black body with shallow upper crest flattens into notch; native eye aspect/paired spacing uses brand cyan. Product logo assets unchanged.
- Replaced D header icons with eye pairs in 120 activity views, 24 search views and 2 search endpoints. Light black-to-charcoal attachment retained.
- Awake/docked/search renders inspected. Requirements and startup geometry updated; old D-awake evidence removed. No runtime implementation claim.

### Soft satin character material · 2026-11-08

- Replaced flat black floating-body material with satin graphite shading, softer cubic silhouette, violet/cyan rim, inner highlight, cast shadow and luminous gradient eyes across 32 character poses. Docking fades the rim/glow into a black attachment.
- Verified Awake in Dark/Light MacBook views; close-up `25:290`. Removed a redundant unreliable light studio copy. Page 2 has 35 frames including the detail study.
- Requirements/plan/evidence updated; runtime performance/interpolation remains to verify.

### Shared eye identity and layout audit · 2026-11-08

- Local master `34:290` reused by162 attached views:120 activities,24 search,16 settings,2 prototype endpoints. Eyes centred in reserved top band; docked gaze matches it.
- Standardised identity/header/content/footer layout, meaningful trailing actions (EN right / AR left), readable type, mirrored document tiles and search spacing. Expanded shells320px high, compact136; search344.
- Structural audit:162 centred linked identities,96 trailing action footers,0 direct shell-bound violations. Evidence saved in layout-audit.json and representative renders. Glyph/accessibility/runtime verification remains separate.
- Current docs/22 contains the shared spatial contract. No new file or publication.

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

- Design System Icons page `1:5`: added 30 development glyphs to the existing grid `4:7` (Code, Code Review, Merge Request, Merge Conflict, Compare, Fork, Tag, Release, Pipeline, Job, Issue, Bug, Security Check, Integration, File Code, Team, Handoff, API, MCP, Plugin, Skill, Workspace, Worktree, Database, Cloud, Offline, CPU, Memory, Disk, Activity). Existing 64 icons untouched.
- New frame **Brand marks** `256:14`: 99 `Brand/*` sets with `Appearance=Light/Dark` and original artwork, including GitHub, GitLab, Codex, ChatGPT, OpenAI, Claude, Claude Code, OpenCode (official light/dark files), Antigravity (official SVG) and Antigravity CLI. Review sheet `259:74` uses instances only.
- Provenance and keys: `docs/design-evidence/NOTCH/icons/manifest.json`. Rules: docs/12 §5.2, docs/22 icon contract.
- Verified 0 status ellipses left in the 196 Workflow role badges.
- **Blocked on publishing:** the Notch file can import only published library components. Existing icons import; the 129 new ones return "not found". After the owner publishes the Design System library, swap the role badges in Workflows `09 · agent-inbox` (Claude, Codex, Gemini rows, all four variants) and the "Codex reviewed Claude's changes" row in `03 · review-evidence` to `Brand/* Appearance=Dark`, then re-run the overlap/link checks.
- Gaps: Continue (wordmark only), Aider, Amazon Q — no reliable mark sourced.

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

- Desktop App: 272 RTL Agent Chip instances showed «Builder منفّذ». They now use the Design System terms: Builder «المنفّذ», Implementer «المطوِّر», Reviewer «المراجِع», Planner «المخطِّط», QA «ضمان الجودة», Security «الأمان», Docs «التوثيق», Architect «المعماري». Brand roles (Claude) stay Latin.
- Design System Agent Chip: both Focus variants had no property bindings. They are now bound to `Agent name` / `Role` (LTR) and `Agent name AR` / `Role AR` (RTL), and `Show role` controls visibility. **Republish the Design System** after the current publish so this reaches consumers.
- After accepting the update in Desktop, run `migrate.js` so the RTL overrides move into `Agent name AR` / `Role AR` (the map now has every agent name).
- Notch: no Agent Chip instances. Its ~300 MacBook screens still use hand-built chrome (1,501 `MacBook · …` layers on pages 01–05). Swap them to `Device/MacBook` once Mockups is published and enabled in the Notch file.
- Publish blocker fixed: Key Value Row had a duplicate `Value Text AR AR` property, which left `Value Text AR` unused ("Unused properties"). The RTL layers are bound back to `Value Text AR` (default «المنزل») and the duplicate is deleted. A scan of every component finds no other unused or doubled properties.

## 2026-11-08 · Notch MacBook screens on the Mockups library

- All 300 Notch MacBook screens (pages 01–05) now use a `Device/MacBook` instance from Diwan — Mockups, replacing the hand-built bezel/desktop/base/bevel/recess layers and the `Camera cutout` instance. Geometry was identical (1440×920 device at 0,0), so the notch surfaces didn't move.
- Language comes from the old menu bar (134 Arabic, 166 English) and Appearance from the frame name. The display uses the matching `Screen/macOS Desktop` variant, so screens get the layered-wave wallpaper and the Fri/«الجمعة» menu bar. All 300 showed 03:39 already.
- Removed the now-unused local component `MacBook · Hardware anchor` (37:1343, no instances).
- Evidence: `docs/design-evidence/NOTCH/macbook-swap/`.
- Next: enable the Design System and Mockups libraries in the Notch and Desktop files (Assets → Libraries) so updates are offered, then run `migrate.js` in both.

## 2026-11-08 · Notch staging and handoff cleanup

- Every Notch screen moved from a flat 1440×980 black/white box to a 1920×1080 stage built like the Mockups scenes (`bg/canvas` fill, blurred indigo/cyan glows mirrored for Arabic, device at 240,80). The notch moved with the device, and `Show camera housing` is off on all 300 devices.
- 70 Sections, one per state (01 · Resting … 27 · locked), each holding EN Dark, EN Light, AR Dark, AR Light. Page 02 is grouped as Reference / Character startup / Interaction. `Start here · Workflow journeys` stays above the page 05 sections.
- Page 01's 120 notch surfaces were unused components; they are now identical frames. The file has no local components left except `Notch Identity · Satin eyes` (used).
- The Plugin API can't set Dev Mode status, so the user marks Sections **Ready for dev** in Figma.
- Evidence: `docs/design-evidence/NOTCH/macbook-swap/`.
- Dark screens now use the light stage too (user feedback: the dark stage hid the dark MacBook). A locked `Stage · background` frame pinned to Color → Light holds the `bg/canvas` fill and one indigo glow; the outer frame keeps Color → Dark for the device and notch. The Mockups "Mac + iPhone · Dark" scenes (EN/AR) got the same light stage.

## 2026-11-08 · Notch characters and Floating style

- New page **06 · Characters & styles** in Diwan — Notch.
  - `Notch Character` (`111:870`): Robot v1 (original), Monkey v1 and Donkey v1. They share material, rim, glow and eyes.
  - `Notch Identity` (`112:826`): the old satin-eyes component, now a set with the same three variants. Its 388 existing instances stay on Robot v1.
- Awake screens per character (Dark/Light), plus Floating v1 versions of Resting, Running peek, Question peek and Character and motion (EN/AR × Dark/Light). Floating v1 has no shoulders, equal top/bottom radius, sits 40px below the display top with a closed rim and unclipped halo, and leaves the camera housing visible.
- Page 03 Character and motion now has a Character picker (Robot/Monkey/Donkey) and a Notch style picker (Notch/Floating), replacing "Other characters · later". The style row uses the laptop icon.
- docs/22 has the settings keys (`notch.character`, `notch.style`), copy and geometry. The glossary and i18n add `notchCharacter` and `notchStyle`.
- Open: the other 290+ states exist only as Notch v1; they follow the same Floating rules at implementation. Startup choreography is designed for Robot v1 and reuses the shared eye anchor for the others.
- Evidence: `docs/design-evidence/NOTCH/variants/`.
- Interaction: `Notch Avatar` (`119:944`, Character × Pose: Idle, Listening, Thinking, Speaking) replaces the eyes while the owner interacts. Prototype links: Idle → Listening on hover, then a Listening → Thinking → Speaking loop (Smart Animate 320ms) as a preview. Page 06 has Ask Diwan with each character in each pose (36 screens). The settings chips show the character faces (24px). `Notch Character` gained a `Glow` boolean.
- Bigger interaction face: Ask Diwan screens on page 06 show `Notch Avatar` at 64×58 in a 66px top band; the shell outline, rim and halo are regenerated for the new height (helper keeps attached shoulders and floating corners exact).
- Character colour: `Notch Character` has `Colour` = Graphite (default) / Indigo / Violet / Ocean, changing body and face parts only. `Notch Avatar` exposes the nested character. Settings (8 screens) has a Character colour row with four swatches. The section "Character colours · Ask Diwan" shows every character in every colour.
- Design System: added `Icon/Paint Board` (Hugeicons paint-board, `305:1709`). **Publish the Design System**, then swap the sparkle placeholder on the 8 `Setting · Character colour` rows (layer `Role icon · Paint Board`) to it.
- `Icon/Paint Board` is published and swapped into all eight `Setting · Character colour` rows.
- Design gap for implementation (plan N3.6): Monkey v1 and Donkey v1 startup sequences are not designed yet; only Robot v1 has the 11-pose startup.
- Page 02 now has Character startup and Interaction sections for Monkey v1 and Donkey v1 (Dark and Light, 32 frames each), mirroring Robot v1 on the shared eye anchor; Robot's sections are renamed "· Robot v1". Animals scale through Compress, cross-fade into the attachment in Rise, and show their identity mark when docked.

## Design audit against the specifications approved on 11 November 2026

The owner asked for the Design System, Desktop App and Notch files to be audited against everything approved in PR #49 and brought in line. This is the audit, made at page level through the official MCP (read-only: the page lists of the three files, and the frame maps recorded in each screen spec). **No frame was changed by the audit.** Session `41964a7d-903b-49fb-9fb5-b9ff23139207`.

### Desktop App (`hSP2B27tqrvRslqODuVMeU`)

| Page | What the new specifications need | Design task |
|---|---|---|
| 04 · Agents & Runs (S04) | The Run details rail's new sections (Environment with the reported model, Context usage in every state, Loaded, Instruction files, Changes); Timeline steps running and finished with durations and the steps filter | DIW-758 |
| 04 · Agents & Runs (S04) | The share dialog (contents, private-project warning, saving, saved, failed) and the exported page | DIW-765 |
| 04, 09 · Assistant (S16), and a **missing** Start a run frame | The composer and its controls: model menu by provider account, effort, limits popover, where, scope, attachments, `/` commands, connections, autonomy chip, dictation states. Start a run has no frame today | DIW-769 |
| 06 · Settings & Policies (S09) | The page layout is superseded by a **modal** with search, the You and Workspace groups and deep links; the account menu. The 14 existing rows stay as the source for section content until redrawn | DIW-776 |
| 06 · Settings & Policies (S09) | New sections under You: Account, Sign-in and security, Appearance (built-in themes, the theme editor, accents, code preview), Keyboard, Assistant, Preview features | DIW-777 |
| 06 · Settings & Policies (S09) | New sections under Workspace: Agents and runs, Machines and keys, Skills and connections, Projects additions, Privacy and data, Lockdown, Activity log filters | DIW-778 |
| 06 · Settings & Policies (S09), a new page | Extensions: Yours and Discover, a source, the review before install, updates, authoring and publishing | DIW-815 |
| 05 · Usage & Credits (S08) | Activity calendar in three views, totals with streaks, How you work | DIW-802 |
| A new page | The Library (S18): grid and list, tabs, filters, an item, a refused delete, empty | DIW-802 |
| 06b · Languages & text (S17) | Moves inside the modal as a section; content unchanged | DIW-777 |
| 01 · Home, 02 · Board, 03, 02b, 03b, 07, 08, 00a–00c | No change required by these specifications. The sidebar on every page gains the account menu at its foot | DIW-776 (the Sidebar part) |

### Design System (`JxR18l6GTSHFpcfXbFd2I2`)

| Page | What is needed |
|---|---|
| Foundations (variables) | Theme modes beyond Light and Dark: high contrast, red–green and blue–yellow colour-vision themes; accent presets; every new variable with WEB and iOS code syntax (DIW-779) |
| Analytics & Appearance | Theme Option Card states for the new themes; a calendar heat-map part with its states; a theme-editor colour row with a contrast readout |
| Feedback & Overlays | A settings modal shell (search, grouped section list, content, narrow width); a share dialog composition |
| Flows | Composer: multiline, Stop, the control row; a model menu, an effort menu, a limits popover, a connection row |
| Inputs & Controls | A shortcut capture control with its conflict state |
| App Shell | Sidebar: the account menu |
| Work | Timeline Event: running with elapsed time, finished with duration; a context usage meter (Resource Meter may already cover it) |
| Usage & Settings | Key rows for passkeys, devices (active, stale, trusted), machines with a key fingerprint |

Each new part is added to the library first, in every direction and state, and to [20](../20-component-coverage.md), before a screen uses it.

### Notch (`95jc4vO80BbLmGU7KTux93`)

| Page | Finding |
|---|---|
| 03 · Settings | The Notch keeps its own attached settings. Settings › Notch in the app modal must offer the same options with the same names; check the two against each other when DIW-777 is drawn |
| 04 · Search & commands | Commands must come from the one command registry of DIW-782. No visual change; the list of commands shown should match |
| 01 · Activities, 05 · Workflows | Usage and limits already appear. Context usage and step durations are not in the Notch specification ([22](../22-diwan-notch.md)); nothing is added until the owner asks for it there |
| 02, 06 · Characters | No change. The character choice is what Settings › Notch exposes |

### Order of the design work

1. **DIW-776**: the Settings modal shell and the account menu, with the library parts they need. Everything else in Settings sits inside it.
2. **DIW-777**, then **DIW-779**: the You sections, then the theme variables they use.
3. **DIW-769**: the composer, because the Assistant, runs and Start a run all depend on it.
4. **DIW-758** and **DIW-765**: run details, steps and sharing.
5. **DIW-778** and **DIW-815**: the Workspace sections and extensions.
6. **DIW-802**: activity and the Library.

Each is its own design change, built through the official MCP from library parts only, in EN·Light, EN·Dark, AR·Light and AR·Dark, with its node ids recorded in the screen spec and its builder script stored under `docs/design-evidence/`. Nothing is published to the library without the owner.

## Settings modal, first row (DIW-776, 2026-11-11)

- Page **06 · Settings & Policies**, section `113:188`: a new row **Settings · Modal · Appearance** in the four variants (`210:16675`, `210:16980`, `210:17283`, `210:17588`). It shows the approved modal: a scrim, a section list with search and the You and Workspace groups, and the content pane with a close button. Details, evidence, the builder and what is still owed: [`design-evidence/DIW-776`](../design-evidence/DIW-776/README.md).
- Built through the official MCP from parts already in the file; nothing published. EN·Light and AR·Dark were looked at; the other two came from the same script and were not.
- **Second pass, same day:** four more rows below it, each in the four variants: search with results (`214:17883`, `214:18169`, `214:18448`, `214:18734`), search with none (`214:19013`, `214:19243`, `214:19472`, `214:19702`), a locked setting with Undo (`214:19931`, `214:20225`, `214:20512`, `214:20806`) and the sign-in prompt (`214:21093`, `214:21328`, `214:21563`, `214:21798`). They found two library defects: *Settings Row* (Focus) and *Mode Menu* (Disabled) do not show the label that is set.
- **DIW-776 is not finished.** Still owed: the deep-link highlight (blocked by the *Settings Row* Focus defect), the narrow width, the account menu, a real screen as the backdrop, and marking the page-layout frames as superseded.
- Library gaps to close before more rows: a settings modal shell component, a plain search field (Toolbar Search cannot hide ⌘K), `Icon/Keyboard`, `Icon/Palette`, and a section-list group label.
- Pitfall: properties of an instance cloned in a script cannot be read in that same script ("node does not exist"); read them in a later call, or pick variants by their position in the source.

## Settings sections, account menu and library fixes (DIW-776–778, 2026-11-11)

- **Library, not yet published.** New *Account Row* part (`320:1323`) at the foot of every *Sidebar* variant; 372 layers in 26 component sets bound to the properties they ignored in their non-Default variants; a *Show shortcut* property on *Toolbar Search*. **Publish the library** so the Desktop App file receives them: [DIW-776 evidence](../design-evidence/DIW-776/README.md).
- **Account menu** on page 01 · Home (`221:8502`, `221:8733`, `221:8911`, `221:9142`), with the nine specified items.
- **Every Settings section** in the modal, default state, four variants each: nine under You ([DIW-777](../design-evidence/DIW-777/README.md)) and eight under Workspace ([DIW-778](../design-evidence/DIW-778/README.md)), 68 frames. Other states and the screens their buttons open are not drawn.
- **Found:** the sidebar in the Desktop App frames is a local frame, not the library *Sidebar*, so library changes to the sidebar do not reach existing frames.
- **Next:** after publishing, finish DIW-776; make the modal shell and the settings row library parts; then DIW-779, 769, 758, 765, 815, 802 and the design tasks of the lifecycle gaps. The Notch file has not been touched.
- **Composer (DIW-769, in progress):** three rows on page 09 · Assistant: the control row, the model menu, and a pinned model with effort and the limits popover ([evidence](../design-evidence/DIW-769/README.md)). The composer with controls is composed in place and should become a library variant.
- **After the library was published (same day):** the account row is on 628 sidebars across 14 pages, the modal's search hides ⌘K, and the deep-link state is drawn ([DIW-776](../design-evidence/DIW-776/README.md)). **Run details rail (DIW-758, in progress):** three rows on page 04 ([evidence](../design-evidence/DIW-758/README.md)).
- **Still to draw:** sharing a run (DIW-765), extensions (DIW-815), activity and Library (DIW-802), themes (DIW-779), the lifecycle-gap design tasks, the remaining states of DIW-758, 769, 776–778, and the Notch file.
- **Export a run (DIW-765, in progress):** the dialog in two states on page 04 ([evidence](../design-evidence/DIW-765/README.md)).
- **Arabic text restored (same day).** The published library moved Arabic text to separate properties and every Arabic instance fell back to defaults; about 7,000 instances on 15 pages were restored from the text still stored on them ([DIW-776](../design-evidence/DIW-776/README.md)). **Check the Notch file for the same loss before using it.**
- **Extensions (DIW-815, in progress):** eight screens in the Settings modal (the last three are a source that cannot be reached, a refused install and connection states) ([evidence](../design-evidence/DIW-815/README.md)). **Activity and Library (DIW-802, in progress):** the Activity row on page 05 and a new section S18 · Library `243:8961` ([evidence](../design-evidence/DIW-802/README.md)). **Terminal (DIW-863):** the library Terminal part ignored the theme (white header on a dark screen, fixed colours); every colour is now a theme token, and all three files were audited for the same fault ([evidence](../design-evidence/DIW-863/README.md)). Published and applied: the Terminal theme, the Library Item's *More* button and the Diff Line thread marker (switched on for line 128). The Terminal part's font (Cascadia Code, standing in for CaskaydiaCove Nerd Font) is published. **Terminal panel:** a new section S25 `308:23636` on page 04 with the panel, its new-terminal menu and a disconnected state. **Settings now has eighteen sections:** Terminal sits after Keyboard in every frame; new Settings frames must be cloned from a frame that has it. **Navigation (11 November 2026):** the lifecycle screens have a place. A project has the tabs Board · List · Specifications · Security · Operations (the Board's old Board | List switch is replaced by them in all 80 Board-based frames); Agents has Live · Profiles · Accounts · Runners · Automations · Performance (the two new tabs were added to all 28 Agents frames). A first attempt gave Agents a different tab set that ignored its existing tabs; that was corrected the same hour. Screen specifications S19–S25 are written. `Icon/Star` and the Library Item's *Favourite* property are published and switched on. The filled favourite star is published too. **Nothing in the library is waiting for a publish.** **Arabic line rule:** a line in an Arabic frame that starts with a Latin name or key needs a right-to-left mark (U+200F) at its start, or it is laid out left to right; 300 instances were corrected on 11 November 2026. **Variant parity:** a script compared the four variants of all 323 screen rows by their text and instance counts; every row has all four and they match. **Covers:** the Design System and Desktop App covers show a sample of their content, like the Notch cover ([evidence](../design-evidence/DESIGN-COVERS/README.md)). **Menu rule:** build a menu from Menu Items in a frame that copies the library Menu's fill, effects, padding and radius 12, with the library's separator before a destructive item. **Arabic breadcrumb rule:** in an Arabic frame the breadcrumb grows to the left; its right edge stays 16 px before the sidebar. When a breadcrumb's text changes in an Arabic frame, set its x again. **Canvas rule:** when a row is added to a section, grow the section and then move every section below it; leave 400 px between sections and 1120 px between rows. All three files were arranged on 11 November 2026 and have no overlapping boards. **Banner and Dialog icons:** both parts default to the pause icon, because one instance-swap property has one default for the whole set. Forty banners and dialogs that were not about pausing showed it (offline, could not load, budget reached, keep this draft, text preview, basic mode); each now has the icon for its meaning (Offline, Alert, Question, Eye, Clock). When placing a Banner or a Confirm Dialog, always set its icon. **Library:** the item menu and a refused delete are drawn. **Discussion (DIW-843):** a thread on a line of a run's diff is drawn in the Run view ([evidence](../design-evidence/DIW-843/README.md)). The Library now also has the Images tab and a no-results state, and its screen specification is [S18](../screens/S18-library.md).
- **Still to draw:** themes (DIW-779), the lifecycle-gap design tasks, the remaining states of every task above, and the Notch file.
- **Notch file checked (same day):** no Arabic text was lost there; nothing changed in it.
- **Themes and accents (DIW-779, in progress):** six theme modes and an Accent collection in the Design System, with a Themes page and computed contrast and colour-vision checks ([evidence](../design-evidence/DIW-779/README.md)). **Publish the library again** to use them in the Desktop App file. No one with a colour-vision deficiency has tried them yet.
- **Lifecycle gaps (DIW-816, 821, 826, 831, 840, 843, in progress):** a new page **10 · Lifecycle (FR-97–103)** `245:470` in the Desktop App file with one first screen each for project security, automations, specifications, operations, agent performance and discussion; evidence in each task's folder under `docs/design-evidence/`. None has its navigation or other states. The library still has to be published for the themes (DIW-779).
- **Two steps for the owner in Figma.** (1) In the Desktop App file, accept the library update (Libraries › Updates): until then the 16 theme-trial frames in section `247:35124` show default colours ([DIW-779](../design-evidence/DIW-779/README.md)). (2) Publish the library again for five new parts on the page *Parts · Settings, composer, library*: Settings Control Row, Checkbox, Control Pill, Context Bar, Library Item ([DIW-776](../design-evidence/DIW-776/README.md)). Then the frames built in place can be moved onto them.
- **Theme trials work (same day).** The 16 frames in `247:35124` show their themes and accents after their colours were rebound to the published variables; the rest of the Desktop App file is still bound to the earlier copy of the Color collection and cannot use a theme until it is moved too ([DIW-779](../design-evidence/DIW-779/README.md)). The Red–green · Light *needs you* colour was changed after the trial and needs one more publish. The five new parts are published; the built-in-place frames are not yet moved onto them.
- **The Desktop App file is fully on the published colour variables (same day).** About 21,000 leftover bindings on 14 pages were moved after the owner's second accept; any frame now takes a theme or an accent by setting its mode ([DIW-779](../design-evidence/DIW-779/README.md)). Next in design: move the built-in-place rows, pills, bars and cards onto the five published parts; draw the theme and accent pickers.
- **Pickers, swap and an icon repair (same day).** Theme and accent pickers are drawn in Settings › Appearance ([DIW-779](../design-evidence/DIW-779/README.md)). The built-in-place rows, pills, bars, cards and the acknowledgement were replaced by the published parts (839 instances), and about 15,000 icon outlines that had gone stale after the variable move were rebuilt ([DIW-776](../design-evidence/DIW-776/README.md)). Still without a library part: the Settings modal shell, the composer with its control row, a free-content dialog, Theme Card, Accent Swatch, a row with a segmented control.
- **More library parts, tile colours and the theme editor (same day).** In the Design System, not yet published: Settings Modal, Composer With Controls, Sheet, Slot, Theme Card, Accent Swatch, a Segmented variant of Settings Control Row ([DIW-776](../design-evidence/DIW-776/README.md)), and tile colours for the two colour-vision themes ([DIW-779](../design-evidence/DIW-779/README.md)). **Publish the library**, then move the modal, composer, dialog and picker frames onto the parts. The custom theme editor's first state is drawn ([DIW-814](../design-evidence/DIW-814/README.md)). Found: the default tiles carry a white icon at about 2.3 : 1.
- **Frames moved onto Theme Card, Accent Swatch, the segmented row and Composer With Controls (same day).** Settings Modal and Sheet are deliberately not applied to existing frames: their content slot would need a local component per frame ([DIW-776](../design-evidence/DIW-776/README.md)). The dark tile colours of the colour-vision themes were wrong (too dark on the dark surface), were recomputed, and need **one more publish** ([DIW-779](../design-evidence/DIW-779/README.md)).
- **Tiles seen on screens; two more composer states (same day).** Dark tile colours are right on screen; the light ones were too dark, were recomputed, and need **one more publish**, as does a new Filled state of Composer With Controls ([DIW-779](../design-evidence/DIW-779/README.md)). The composer has its commands menu and attachments drawn ([DIW-769](../design-evidence/DIW-769/README.md)).
- **Light tiles confirmed on screen; composer part corrected (same day).** The Filled state of Composer With Controls had lost its bindings when it was copied; frames were put back on Default, the library was fixed, and an Answering state (Stop) was added. **Publish once more**, then switch the typed-text frames to Filled and draw the answering state ([DIW-769](../design-evidence/DIW-769/README.md)). No stop icon exists in the library.
- **Composer (DIW-769), third pass:** typed-text frames are on the Filled state; answering (Stop), the effort menu and the where menu are drawn ([evidence](../design-evidence/DIW-769/README.md)). Eight composer states exist; scope, autonomy, connections, voice and the composer on the Run view are owed.
- **More states (same day):** composer scope, autonomy and connections menus ([DIW-769](../design-evidence/DIW-769/README.md)); Passkeys and Devices sub-screens ([DIW-777](../design-evidence/DIW-777/README.md)); the erase confirmation ([DIW-778](../design-evidence/DIW-778/README.md)). Library gaps found: *Dialog* has no destructive type and its typed-confirmation field does not show; no stop icon; the composer has nothing that opens Connections. Publishing is done only in Figma's app: the API cannot publish or accept updates.
- **Found issues fixed (same day).** Erase dialog uses the library's Destructive type (the earlier "library gap" was a wrong variant, not a gap); sub-screens have a back button; Connections opens from the composer's + menu. In the library, waiting for **one publish**: Icon/Stop, Banner icon and wrapping, the heatmap description, and four default tile colours darkened to 3 : 1 ([DIW-776](../design-evidence/DIW-776/README.md)).
- **Published fixes checked; Timeline steps drawn (same day).** Tile, stop icon and banner changes are confirmed on screens ([DIW-776](../design-evidence/DIW-776/README.md)). The Timeline with running steps, durations and results is drawn ([DIW-758](../design-evidence/DIW-758/README.md)). Open: *Timeline Event* has no failed or cancelled tone; the order of numbers and units in Arabic needs a rule in docs/19.
- **Arabic number rule proposed and applied to frames (same day).** [19 §4](../19-voice-and-copy.md#4-arabic--العربية) has a proposed rule for percentages, durations, sizes, money, counts and signed numbers, for the owner to confirm; DIW-858 is the code task. Arabic frames now show «84%» and Arabic size units ([DIW-758](../design-evidence/DIW-758/README.md)). In the library, waiting for **one publish**: Failed and Cancelled kinds of Timeline Event, Listening and Voice unavailable states of the composer.
- **Composer and Timeline (same day):** failed and cancelled steps use the new Timeline Event kinds; voice listening and not-available states and the composer on the Run view are drawn ([DIW-769](../design-evidence/DIW-769/README.md), [DIW-758](../design-evidence/DIW-758/README.md)). Nothing is waiting for a publish.
- **Lifecycle second screens (same day):** finding detail, automation editor, specification document, incident view and suggestion detail, four variants each, on page 10; two Arabic layout faults on that page were fixed. The Arabic number rule in [19 §4](../19-voice-and-copy.md#4-arabic--العربية) is confirmed by the owner; DIW-858 is approved.
- **Discussion in place and three more Settings sub-screens (same day):** threads inside the task sheet ([DIW-843](../design-evidence/DIW-843/README.md)); Security history, Change a shortcut ([DIW-777](../design-evidence/DIW-777/README.md)) and Storage ([DIW-778](../design-evidence/DIW-778/README.md)). The Automations breadcrumb no longer repeats the workspace name.
- **Discussion decided and corrected (same day):** its own tab on the task, file names kept as written, a mention picker; the Diff screen's existing inline comment is the diff-line thread ([DIW-843](../design-evidence/DIW-843/README.md)). Working rule from the owner: an issue found is fixed at once, not listed for later.
- **Collapsed sidebar window controls centred in the library** (owner's report); needs a publish. The app has the same fault: DIW-859 ([15](../15-roadmap-and-tasks.md#audit-follow-up-tasks)).

## 2026-11-09 · Full-body characters

- New section **Characters · Full body** (`169:3228`) on page 06, to the right of the other sections. The original `Notch Character` set and every screen using it are unchanged.
- `Notch Character · Full body` (`169:3229`): Character (Robot v1, Monkey v1, Donkey v1, Man v1, Woman v1) × Colour (Graphite, Indigo, Violet, Ocean), 240×420 each.
- The head is a linked `Notch Character` instance, so head edits flow into the full body. Each character has its own silhouette and style (owner feedback: the first pass gave all three the same body):
  - Robot: floats with no legs. Egg-shaped body, chest visor light, shoulder joints, detached hover hands (one waving), cyan thruster and a faint floor shadow.
  - Monkey: slim hoodie with cyan drawstrings, pocket and hem, one arm waving, joggers, light sneakers with cyan soles and an S-curl tail.
  - Donkey: chunky pear body, brand-gradient scarf, messenger bag on a strap, hooves and a tufted tail.
- For animation, each moving part is its own `Rig · …` layer (arms or hover hands, legs, tail, thruster, scarf, bag). Rotate it around its top centre (shoulder, hip or tail root). Start and end follow reading direction, like the eyes.
- Open: the bodies are not used in any screen yet. Poses (walk, wave, sit) and Light-stage checks come next if the owner wants them.

## 2026-11-10 · Human characters

- Added Man v1 and Woman v1 (4 colours each) to `Notch Character` (`111:870`) and `Notch Character · Full body` (`169:3229`). Inspired by an owner reference of soft toy-like figures, redrawn in Diwan's satin style; nothing copied.
- Made room in `Components · characters`: the set grew 600px, so `Notch Identity`, `Notch Avatar` and every page 06 section below moved down 600px. Positions only; contents unchanged. Existing variants untouched.
- Man: curly hair, brows, jaw beard, smile; full body has a brand-gradient tee with a small Diwan-eyes logo, trousers, dark shoes and a mug with cyan steam (a thumbs-up was dropped because it could read as a rude gesture at small sizes). Woman: two buns, cyan flower clip, blush, open smile; full body has a spectral puff-sleeve dress with a frill, collar, leggings, sneakers with cyan soles, waving.
- docs/22 settings values add `man-v1` / `woman-v1` (Man · رجل, Woman · امرأة); glossary updated.
- Open: humans have no `Notch Identity` mark, `Notch Avatar` poses, startup sequence or settings chip yet. Owner to confirm the names before i18n keys are added.

### Human characters, toy style · 2026-11-10

- Owner wanted the humans to look like their reference, not like the satin animals. Redrew Man v1 and Woman v1 (faces in `111:870`, bodies in `169:3229`) as soft toy figures: radial clay shading, warm skin and hair, glossy pink (Man) and orange (Woman) eyes, beard/curly hair and top bun/flower. `Colour` now changes clothing only; Graphite = reference colours.
- The owner had copied the full-body board as **Characters · Full body V1** (`202:3132`). Its human heads were instances of the shared faces, so the redraw changed them. Fixed: V1 now uses a frozen copy, `Notch Character · Humans V1 (frozen)` (`205:3720`), recreated from the first satin humans. Lesson: a copied board still follows its linked heads; freeze or detach heads when snapshotting a version.
- Open: humans don't use the shared eye anchor, so they need their own startup/identity/avatar design.

### One rig, Robot v2 and motion guide · 2026-11-10

- Owner feedback: bodies were inconsistent (arms not coming out of the body). Rebuilt all 24 full bodies on one jointed rig with the same joint positions; each joint is a pivot frame (`Rig · shoulder/elbow/wrist/hip/knee/ankle start|end`, `Rig · neck`, `Rig · root`, `Rig · tail`). Feet point outward.
- Added Robot v2 (Robot v1 + glowing smile) to `Notch Character` and the full-body set; the face set grew one row, so sections below on page 06 moved down 300px (positions only). Man v1 eyes are now black.
- Snapshot before the rebuild: **Characters · Full body V2 (toy humans)** (`208:3456`, heads detached, frozen). V1 board untouched.
- New board **Characters · Motion guide** (`216:3480`): 6 characters × 13 poses as detached copies (Figma can't rotate layers inside instances). Angles and pivots in `docs/design-evidence/NOTCH/rig/notch-character-rig.json`.
- Open: Notch Identity / Avatar / startup for Robot v2 and the humans; settings picker chips for the new characters; a side view if the owner wants true profile walking.

### New characters finished across the notch · 2026-11-12

- `Notch Identity` (`112:826`): Robot v2, Man v1, Woman v1 marks. `Notch Avatar` (`119:944`): the four poses for each (cloned from Robot v1, character swapped). The components section grew 220px; sections below on page 06 moved down (positions only).
- Page 02: Character startup and Interaction sections for Robot v2, Man v1, Woman v1, cloned from Monkey v1 with every step's state recreated (fade, rim, eye opening, blink, compress, rise, dock). Humans sleep with closed lids until Eyes waking and blink with lids.
- Page 06: Interaction · full character sections for the three (12 screens each) and *Character colours · Ask Diwan · Smiling robot, Man, Woman* (12 screens).
- Settings picker: six chips in two rows on all 8 Character and motion screens (page 03 and Floating v1 on page 06), EN and AR.
- For DIW-777: Settings › Notch in the app modal must offer the same six characters with the same names (Robot, Smiling robot, Monkey, Donkey, Man, Woman).
- Still open: a side view for profile walking; owner sign-off on the human names before i18n keys.

### Emotions, side view, masjid and prayer · 2026-11-12

- Owner asked for every emotion a user would expect and for Islamic masjid and prayer motion (Man, Woman, Robot only).
- *Characters · Emotions & reactions* (`233:7551`): 6 characters × 23 expressions (13 emotions, 10 reactions) as detached copies with an `Expression` overlay inside Rig · neck.
- `Notch Character · Side` (`234:10253`): profile Man/Woman (Everyday, Prayer), Robot v1, Robot v2 on a side rig with Rig · spine. Prayer outfit: thobe and kufi; hijab and prayer robe; barefoot.
- Scene assets (`235:9484`): masjid (dome, minarets, crescents, lit door and windows), prayer mat side and top, wudu tap and basin.
- *Characters · Prayer positions* (`237:9306`): the nine salah positions for the four characters, solved so hands reach the knees in ruku and forehead, palms, knees and toes touch the mat in sujud. Taslim swaps in the front face, with a front hijab or kufi for prayer outfits.
- *Characters · Going to the masjid* (`239:9587`): six storyboard scenes plus side-view moves (walk A/B, run, shoes off, wudu, qiyam) for every side variant.
- Angles and IK rules in `docs/design-evidence/NOTCH/rig/notch-character-rig.json` (`expressions`, `side`).
- Open: owner review of the prayer depiction (a scholar or community check is advised before release); side view has Graphite colours only; emotions for the side view are not drawn.
- Layout (owner feedback on spacing): pose boards reflowed so characters never touch: Motion guide and Emotions 340 px columns and 540 px rows; Prayer positions 400 px columns; side-view moves 380 px columns. Page 06 is ordered as a left column (components, Awake, Floating v1, interaction sections Robot v1 → Robot v2 → Monkey → Donkey → Man → Woman, colour sections) and three rows on the right: front-view boards (Full body, Motion guide, Emotions); side view and prayer (Side view, Masjid assets, Prayer positions, Going to the masjid); archives (Full body V1, V2). Page 02 columns run Robot v1, Robot v2, Monkey, Donkey, Man, Woman.

### Omar, Mariam, Talin and page 07 · 2026-11-12

- Owner named the humans: Man v1 → **Omar v1** (عمر), Woman v1 → **Mariam v1** (مريم). Renamed every variant, layer, section, board label and settings chip in the Notch file (pages 02, 03, 06; others had none). docs/22 keys: `omar-v1`, `mariam-v1`.
- New girl **Talin v1** (تالين, `talin-v1`): faces (`245:9726` …), full body on the shared rig, side view Everyday/Prayer, Identity mark, Avatar poses, page 02 startup and interaction, page 06 interaction and colour screens, settings chips on all 8 screens, and her rows on the motion guide, emotions, prayer and side-moves boards (poses copied from Mariam's joint angles; face overlays recoloured to her green eyes, skin and hair).
- New page **07 · Characters on screen** (`251:14`): 8 MacBook scenes and 6 iPhone scenes using the Mockups `Device/MacBook` and `Device/iPhone`, plus the *Interaction rules* board.
- Open for the owner: a roam-the-screen switch in Settings and a prayer-reminder opt-in (not drawn in settings yet); Arabic versions of page 07; a religious review of the prayer depiction before release.
- Mouths (owner feedback: teeth not placed correctly on the human characters): Omar, Mariam and Talin mouths are now a `Mouth` group masked by the lip shape, so teeth and tongue can never sit outside the lips. Front: Omar's "o" with top teeth, Mariam's smile with a row of top teeth, Talin's gap teeth under a straight upper lip. Side: mouths moved onto the face outline. Applied to the components and every detached copy on pages 06 and 07; expression mouths still hide the original.

### Faces, roaming, prayer reminders and Arabic page 07 · 2026-11-12

- Owner feedback: mouths and noses not placed like a real cartoon face. Front: noses moved just below the eyes (Omar gained one), mouths moved down, expression mouths shifted to match. Side: each human head is now one silhouette with the nose bump and chin; Omar has a moustache and a small mouth inside the beard; lips sit on the face. Scaled copies (masjid storyboard, page 07) were regenerated from the corrected full-size poses instead of patched.
- Review pass: Omar's Taslim no longer shows the profile behind the turned face; the Robot's side bolt is no longer a glowing second eye; prayer board copy includes Talin.
- Settings › Character and motion (pages 03 and 06, EN/AR, Dark/Light): `Roam the screen` (on, laptop icon) and `Prayer time reminders` (off, Icon/Clock). The list now scrolls inside the 672×520 notch, with a bottom fade and a scrollbar on the end side.
- Page 07: Arabic versions of all 14 scenes and the interaction rules (mirrored for RTL, Arabic copy in Readex Pro).

### Speech bubble and every state on screen · 2026-11-12

- Owner feedback: character info pop-ups were placed inconsistently and only a few examples existed. Added `Character bubble` (`265:1307`, Direction LTR/RTL × Tone Info/Success/Attention/Error/Prayer; Title, Body, Action, Show body/progress/action) with one placement rule beside the head, tail to the mouth.
- Replaced every card or loose bubble in the page 07 example scenes with the component, anchored to the speaking character (EN and AR).
- New section *Every state*: the 30 notch states × EN/AR × MacBook/iPhone = 120 screens, approved page 01 copy, a pose per state, the character's mark in the notch. Page 07 is grouped as Components · Behaviours · Every state.

### File organisation · 2026-11-12

- Owner asked for one file with all characters and motion, and another for use cases and screens, in story order.
- Done in *Diwan — Notch*: character content moved to eight pages *Characters · 01 … 07, 99*; page 06 renamed *06 · Character styles & Ask Diwan* (screens only); the bubble component moved to *Characters · 07*; pages ordered Notch 01–07 then Characters; every section numbered in story order (02.xx, 06.xx, 07.x, C0x.x).
- Next (needs the owner, the Figma API can't copy between files or publish): 1) File › Duplicate this file and rename the copy *Diwan — Characters*; 2) send its link; then I delete the screen pages there and the Characters pages here; 3) owner publishes *Diwan — Characters* as a library and enables it in *Diwan — Notch*; 4) I swap every local character instance in the Notch screens to the library components.

### Notch redesign proposal · 2026-11-12

- Owner asked for a modern glass notch, consistent across all states, with size tiers instead of ad-hoc sizes, black at the top to match the macOS notch and glass below.
- New page *00 · Notch system*: `Notch shell` (`274:54`, Style Attached/Floating × Size Resting 224×44, Peek 472×136, Expanded 672×320, Panel 672×520). Material: solid black band (38 px attached, 26 px floating) fading into frosted dark glass (background blur 44, translucent fill, light edge brightest at the bottom, faint indigo inner glow, soft shadow); attached shells join the menu bar with 12 px shoulders.
- Proposal section `00.2` shows Resting, Peek (running), Expanded (approval) and Panel (Ask Diwan) on the MacBook with one content grid: 24 px side padding, eyes + title + status header under the black band, details on a 6% white glass card, pill buttons at the bottom end.
- Audit of today: page 01 uses only two sizes (472×136 and 672×320), each surface drawn separately with its own rim and halo. Waiting for owner approval before migrating the ~300 screens on pages 01–07 to `Notch shell`; docs/22 geometry is updated with the migration, not before.

### Speech bubble rework · 2026-11-12

- Owner feedback: bubbles not soft, tail inconsistent, some outside the device, some over the face on iPhone, two bubbles in one iPhone screen, no dark glass.
- `Character bubble` now: radius 22, smooth tail from a 10 px corner, `Theme` = Light / Dark glass (20 variants). Dark-glass copies had lost their property bindings, which reset text to Title/Body; bindings restored and every bubble's copy re-applied.
- All 138 bubbles on page 07 re-anchored from the head's real bounds and switched to Dark glass (all page 07 screens are Dark); characters move inward when a bubble would leave the screen. Removed the extra user message card in the iPhone chat scene. Audit: 0 bubbles outside a screen, 0 over a face.

### Glow states, Design System buttons, seamless bubble · 2026-11-12

- Owner approved the notch system and the top light line. `Notch shell` gained `Glow` = None / Working (cyan) / Open (indigo) / Attention (amber) / Success (green) / Error (red): the colour lights the bottom of the glass, its edge and the light line; Resting gets a soft coloured underglow. 48 variants.
- Proposal screens use Design System `Capsule Button` (one Prominent with ↵, others Glass) and the state glows (Peek Working, Expanded Attention, Panel Open); frames pinned to the Color collection's Dark mode like the real notch screens.
- Audit: every existing notch screen already uses the current `Capsule Button` (96 on page 01, 16 on 03, 224 on 05, 116 on 06, none outdated); the only hand-drawn buttons were in the proposal and the bubble, now replaced.
- `Character bubble`: no outline, tail in the same fill flowing from a 6 px corner with a rounded tip (one shape); action is a nested `Capsule Button`; removed the stray example instance outside the component board. All 138 bubbles kept their copy and labels, re-anchored, 0 outside a screen, 0 over a face.
- Next: roll the new `Notch shell` out to every notch screen (pages 01–07, EN/AR, Dark/Light), mapping each state to its size and glow.

### Notch layout grid · 2026-11-12

- Owner feedback: no clear spacing between the light line and the content. Fixed grid for every size (attached and floating): 38 px black band holding the centred eyes (as in Resting), light line exactly on the band edge, content 20 px below it, 24 px sides and bottom, 16 px between sections, 4 px title→status, cards radius 16 at 6% white, actions or composer pinned 24 px from the bottom with one Prominent `Capsule Button` at the end. Floating now uses the same 38 px band.
- `Notch shell` light line moved to y 38 in all 48 variants; proposal screens rebuilt on the grid; new section `00.3 · Layout spec` with measurements.
- Glow (owner feedback: the colour must not reach the menu bar and should end softly): each glow variant now has a `Halo` layer behind the glass that starts 24 px below the 38 px band, transparent at its top and strongest at the bottom (blur 26); Resting has a small halo under its bottom edge only. The coloured edge stays transparent through the band and ramps in below it. The old upward drop-shadow glow was removed. 40 variants updated.
- Glow correction (owner: keep the earlier soft strength, only stop it before the menu bar): removed the strong halo layer; restored the soft inner glow (22%) and edge (45% at the bottom). The only change from the earlier version is that the coloured edge is transparent through the black band and fades in below it. Resting keeps a soft 30% underglow below its bottom edge.
- Corner fix (owner screenshot): the 38 px black band stuck out 8 px below the 30 px macOS menu bar, and the inner-shadow glow climbed the side edges into it. Band is now exactly the menu bar height (30 px) in every size; the light line sits on it, content starts 20 px below (y 50). The edge-hugging inner glow was replaced by a `Glow tint` gradient that starts below the band (transparent at its top, 20% at the bottom), and the coloured edge only fades in from about a quarter of the way down. Spec board updated.
- Glow and light line (owner: inner glow too sharp, glow should be around the box; light line needs space below the eyes): removed the inner `Glow tint`; the state glow is now a soft coloured halo outside the box only (drop shadow 32%, blur 36, offset 18, spread −6, not drawn under the glass), strongest along the bottom and fading out before the menu bar; the coloured edge appears only in the lower half. Light line moved to 12 px below the 30 px band (y 42); content starts 16 px below it (y 58). Spec board updated.
- Inner touch (owner: a little colour inside, from the bottom only): `Glow tint` covers the lowest 40% of the box (max 140 px), 0 → 12%.
- Regression fixed: the coloured drop shadow used for the outer glow spread up the sides into the black band at the menu bar corners. Replaced by a `Halo` layer behind the box, starting halfway down, transparent at its top, 40% at the bottom, blur 28 (Resting: a small halo under its bottom edge). Rule: the notch glow is built from layers, never coloured shadows; the top corner is checked at 4x after any glow change.
- Regression fixed (owner: too much colour inside): the halo behind the see-through glass showed through it and was pulled in by the glass background blur. The halo now sits above the glass inside `Halo · outside`, clipped by a mask (canvas minus the notch shape) at the bottom of the group, so it renders only outside the box; the inner wash is 0 → 7% in the bottom 40%. Verified on Expanded/Attention, Peek/Working and Resting/Success: inside clean, glow outside along the bottom and lower sides, top corners at the menu bar pure black.
- Resting glow (owner: detached and too low, not consistent): the Resting halo now follows the same rule as the other sizes, scaled down: starts halfway down the notch, hugs the bottom edge, transparent at its top, 40% at the bottom, blur 10, clipped to the outside. Checked next to Peek and Expanded.

### Notch system rolled out everywhere · 2026-11-12

- Every notch surface now uses `Notch shell`: page 01 (120: 24 Peek, 96 Expanded), 03 settings (16 Panel), 04 search (24 Panel), 05 workflows (108 Panel), 06 (12 floating Peek, 112 Ask Diwan Expanded with a 40 px avatar, 4 floating settings Panel), 02 docked/rest/interaction states (98 Resting; mid-animation frames keep their morphing drawings), 07 scenes (76 Resting). Old rims, halos, shell vectors, footer/input dividers and empty enclosure placeholders removed.
- Content moved onto the grid (eyes in the 30 px band, content y 58, 24 px sides, footer pinned 24 px from the bottom, note 12 px above it); old-width blocks widened to 624/424; Arabic blocks re-anchored to the right; progress percentage leads on the start edge; document tiles share the width; search field grows; workflow bodies hug their cards; settings lists scroll with an alpha-mask fade.
- Glow mapped per state (docs/22 *Notch system*).
- Settings › Character (pages 03 and 06, EN/AR, Dark/Light): new rows State glow (toggle, on), Glow colours (By state / Character colour) and Notch material (Frosted glass / Solid) with matching option icons; keys `notch.stateGlow`, `notch.glowColours`, `notch.material`.
- Final audit: 0 old notch parts, 0 temporary frames, 0 content off the grid, 0 overlaps on pages 01, 03, 04, 05, 06; spot renders in EN/AR and Light/Dark.
- docs/22: new *Notch system* section replaces the old material, geometry, settings-layout and seamless-attachment rules.
- Character picker order (owner): Talin, Mariam, Omar, Robot | Smiling robot, Monkey, Donkey on all 8 Character settings screens; Arabic mirrored.
- Scrollbar (owner: it sat on top of the rows): on all 8 scrolling settings screens the scrollbar moved out of the list into the panel's side margin, 8 px beyond the rows on the end side (right in EN, left in AR); rows keep the full 624 px width on the grid.
- Buttons (owner: actions not using the library): all 571 `Capsule Button` instances (pages 00, 01, 03, 05, 06, 07 and the speech bubble) carried visual overrides (custom glass fill, 12 px corners, sizes, shadows, strokes, fonts, icon colours). Reset to the library with label, icon, variant and direction kept; one Prominent per footer, others Glass; RTL on Arabic screens; footers hug and sit 24 px from the bottom. Audit: 0 buttons with visual overrides; 0 content off the grid; 0 overlaps. docs/22 *Soft glass controls* replaced by *Action buttons*.
- For the Design System: on `Variant=Prominent` the icon renders in a low-contrast colour on the indigo fill; fix the icon colour in the library (not per instance).

### iPhone app and Android · 2026-11-12

- Owner decisions: on iPhone the Diwan app is the character (no drawing over other apps); Pop out via Picture in Picture is an opt-in; Android floats over other apps with the user's permission.
- Page 07: the 72 iPhone screens (examples and every state) were fake home screens with app icons. They are now the Diwan app: a Diwan scene, title and settings button (Glass Icon Button), an Ask Diwan composer with a `Capsule Button`, and a 55% character with a 220 px bubble between the bars (audit: 0 bubbles over a face or off screen). Three example titles renamed to match.
- New `07.3` (EN/AR): approval detail (library `Bottom Sheet`), Settings › Background (library `Settings Control Row` with `Segmented Control/2`, Button, Value, Toggle), the user's photo as the background, and Pop out over another app.
- New `07.4` (EN/AR): Dynamic Island compact and expanded, Lock Screen Live Activity plus a notification with the character as sender, Home Screen widgets.
- New `07.5` (EN/AR): Android permission ask, the system *Display over other apps* setting (illustrative), floating over the home screen and over another app, the ongoing notification, and the notification-bubble alternative.
- Design System follow-ups: add `Device/Android` to Diwan — Mockups (drawn by hand here); add character versions to `Live Activity`, `Widget` and `Push Notification` (the library shows the logo only, so 07.4 uses local compositions in the same style); add a Picture in Picture icon.

## iPhone core (DIW-008, 2026-11-12)

- *Diwan — iOS & iPadOS* had only a cover. It now has the iPhone core, 88 rows × EN/AR × Light/Dark = 352 frames (402 × 874), built through the official MCP from library parts, colour variables and the library's iOS text styles; nothing published. Frame map, decisions and library follow-ups: [DIW-008 evidence](../design-evidence/DIW-008/README.md).
  - S12 pair and sign in, page *00 · Pair & sign in (S12)* (new), section `18:117`, 12 rows
  - S01 Home, page *01 · Home*, section `12:104`, 10 rows
  - S06 Inbox, page *02 · Inbox*, section `20:4980`, 11 rows
  - S05 Approval sheet, page *03 · Approval flow*, section `22:73`, 9 rows
  - S04 Run, page *04 · Live run*, section `24:73`, 8 rows
  - S16 Ask, page *10 · Ask (S16)* (new), section `25:2926`, 8 rows
  - S02 Board, page *05 · Board*, section `30:708`, 7 rows; S03 Task detail, same page, section `31:4396`, 7 rows
  - S08 Usage, page *06 · Usage*, section `33:73`, 5 rows
  - S09 Settings (iOS subset), page *07 · Settings*, section `34:73`, 6 rows
  - S13 push notifications (DIW-009, part), page *09 · Notifications (push)*, section `34:4647`, 5 rows
- Each frame sets the *Color* and *Language* modes; Arabic text takes Readex Pro from the Language mode, so no text style is detached. Rule for builders: never set `fontName` on a styled text in an Arabic frame.
- Text-style imports failed mid-session (`importStyleByKeyAsync`: “Unable to create style for key”). The builder clones styled samples from a hidden frame on the Archive page instead. Remove that frame and the shared plugin data `diwan/ios-*` when the iOS work is done.
- Library follow-ups (not changed): RTL variants and Arabic text for Live Activity, Dynamic Island and Widget (they block S13's remaining rows); a wrapping title in Inline Alert; Task Card `Dragging` that takes its ID and title; an `Icon/Face ID`; text properties (and change-request copy) for Push Notification, Notification Item and Swipe Row; a wrapping title and a real content slot for Bottom Sheet; a narrower Chat Bubble for iPhone; a read-only Checklist Item; an iOS status bar part.
- Screenshots are not in the repo: figma.com is blocked from this session's shell. Node ids lead to every frame.
- **Still to draw:** S17's iOS subset (DIW-018), web (DIW-011), prototypes (DIW-012), and the owed desktop states listed under the Settings, composer, run, library and lifecycle tasks above.

### Library additions for iOS (2026-11-12) — published

- In *Diwan — Design System*: RTL variants with Arabic copy and text properties for **Live Activity**, **Dynamic Island** and **Widget**; new **Status Bar** and **Home Indicator** parts; new **Icon/Face ID** (used by Bottom Sheet's Face ID button); Inline Alert titles wrap; Task Card *Dragging* takes its ID and title; Live Activity, Dynamic Island and Lock Screen widget translucency restored; change-request copy in Swipe Row, Push Notification, Notification Item and Bottom Sheet defaults. Details: [DIW-008 evidence](../design-evidence/DIW-008/README.md#library-changes-12-november-2026-published).
- Published by the owner. Then: S13 Live Activities, Dynamic Island and widgets drawn on page 08 (section `42:1068`, 5 rows × 4); the hand-drawn status bars and home indicators in all 352 earlier iPhone frames replaced by the library parts; Face ID stand-ins replaced by Icon/Face ID. Bottom Sheet's context line moved from Mono to iOS/Subheadline in the library after the publish: published again by the owner the same day; accept the update in the iOS file (Libraries › Updates) so the older instances pick it up.

## iPad (DIW-013, 2026-11-12)

- *Diwan — iOS & iPadOS* now has the iPad layouts: **134 rows × EN/AR × Light/Dark = 536 frames**, landscape 1376 × 1032 and portrait 1032 × 1376 for every state, plus a Split View ½ check at 688 × 1032. Built through the official MCP from library parts, colour variables and the library's iOS text styles; nothing published. Frame map, layout decisions, checks and library follow-ups: [DIW-013 evidence](../design-evidence/DIW-013/README.md).
  - S12 pair & sign in, page *12 · iPad · First run & overview (S12, S14)*, section `57:97759`, 24 rows
  - S14 workspace overview, same page, section `58:3128`, 6 rows
  - S01 Home, page *13 · iPad · Home & Inbox (S01, S06)*, section `48:78`, 14 rows
  - S06 Inbox, same page, section `49:26780`, 22 rows
  - S02 Board, page *14 · iPad · Board & Task (S02, S03)*, section `51:73`, 14 rows; S03 Task detail, same page, section `55:22842`, 14 rows
  - S05 Approval, page *15 · iPad · Approval & Assistant (S05, S16)*, section `57:56522`, 18 rows; S16 Ask, same page, section `57:77480`, 16 rows
  - Split View ½, page *16 · iPad · Split View check*, section `59:73`, 6 rows. ⅓ and portrait ½ are compact: the iPhone rows are those designs.
- Shell: library Sidebar (Expanded; Collapsed in portrait task detail and Ask, and in Split View) with Inbox as a nav item and its badge following the screen; toolbar with Breadcrumb, Toolbar Search (landscape), Pause Button and Ask Diwan Button. Board 4 columns in landscape and 3 in portrait with Backlog/Done rails; task detail as the end column of a split view; approval as a centred 600 px sheet with Face ID; Ask as a 400 px trailing panel (leading in Arabic).
- Each iPad frame clones the matching iPhone frame's content (same state, language, theme), so copy and Arabic are shared. Builder: [`ipad-lib.js`](../design-evidence/DIW-013/scripts/ipad-lib.js) on top of [`ios-lib.js`](../design-evidence/DIW-008/scripts/ios-lib.js), both stored in the iOS file as shared plugin data (`diwan/ios-lib`, `diwan/ipad-lib`).
- Fixed on the way in the iPhone frames: Task Card ID/title text in the Board *Ready* frames (the library's Blocked and Not ready variants ignore their properties), and the Arabic Delivery details texts back on their styles.
- Library changes (published 12 November, twice): Status Bar `Device=iPad`, Bottom Sheet `Presentation=Form sheet`, Task Card Blocked/Not ready bound to ID and Title plus a new `State=Failed`, a new **Column Rail**, Project Card text properties, Progress fill that scales with the bar. The iPad frames now use them (776 status bars, 212 rails, 76 form sheets, the Auvra card, AJR-151 as Failed in In progress on the Task detail *failed* rows). Details: [DIW-013 evidence › Library changes](../design-evidence/DIW-013/README.md#library-changes-12-november-2026-published). Then (published): Bottom Sheet's fixed-height content placeholder became a native slot, `Sheet content`; all 116 sheets (pages 03, 11, 15, 16, 17) hold their content in it, and the builders fill the slot.
- Cleanup when the iOS work is finished: remove the shared plugin data `diwan/ios-lib`, `diwan/ipad-lib`, `diwan/ios-styles`, `diwan/ios-style-samples` and the hidden *Builder · text style samples* frame on the Archive page.
- **Still to draw:** web (DIW-011), prototypes (DIW-012, including the iPad frames), and the owed desktop states listed under the Settings, composer, run, library and lifecycle tasks above.

## S17 Languages & text, iOS & iPadOS (DIW-018, 2026-11-12)

- Page *17 · Languages & text (S17)* (`64:83`) in *Diwan — iOS & iPadOS*: iPhone section `64:84`, 21 rows × 4 = 84 frames; iPad section `68:6775`, 21 states × landscape and portrait × 4 = 168 frames. Built from library parts; nothing published. Frame map and decisions: [S17 › Design (iOS & iPadOS)](../screens/S17-languages.md#design-figma--ios--ipados--17--languages--text-s17); checks and builder: [DIW-018 evidence](../design-evidence/DIW-018/README.md#ios--ipados-subset-12-november-2026).
- Rows: Settings entry, A Languages (with proposal, built-in text on, pack disabled, empty), Language on this iPhone, Edit text list with the draft bar, single and plural string editing, Review & publish, Published with Undo, Source changed, Conflict, Locked, Diwan translates (terms first, progress, waiting/failed), Offline, Loading, Couldn't load.
- iOS has no Add language, import or bulk editor (spec › Platforms); the screens say where to do it.
- Fixed after review: Progress bars fill their rows (library fill now scales); Arabic text-field values right-aligned in English frames; the Arabic plural fields' own labels; English/ICU inside Arabic lines isolated (U+2066 … U+2069); iPad Review & publish on the Form sheet.
- Builder `diwan/s17-ios` joins the other shared plugin data to remove when the iOS work is finished.
- DIW-018 still owes on desktop: B steps 1, 2 and 4; loading, error, locked and pack-disabled states; active packs in S09 *Appearance & language*.

## S17 Languages & text, remaining desktop rows (DIW-018, 2026-11-12)

- Page *06b · Languages & text (S17)* (`162:2`), section `162:3`, in *Diwan — Desktop App*: rows M–T added, 8 × 4 = 32 frames (the section now has 20 rows, 80 frames). Add language steps 1, 2 and 4; loading; couldn't load; locked by Diwan's proposal; pack disabled; S09 *Appearance & language* listing the active packs. Step 3 moved onto the library Radio. Frame map: [S17 › Design](../screens/S17-languages.md); checks, builder and pitfalls: [DIW-018 evidence](../design-evidence/DIW-018/README.md#remaining-desktop-rows-12-november-2026).
- Nothing in S17 is left undrawn. The settings modal (DIW-776/777) will move this page into the modal.
- Text style cleanup: rows A–L had detached every Arabic-frame text to set Readex Pro by hand (896 texts). All S17 texts, and 26 on the S09 page, are back on their library styles; Readex Pro comes from the *Language* mode, as in S09. Details: [DIW-018 evidence](../design-evidence/DIW-018/README.md#text-style-cleanup-12-november-2026).

## Prototypes F0, F1–F3, F7 (DIW-012, 2026-11-12)

- **Every flow runs end to end**, in EN·Light · EN·Dark · AR·Light · AR·Dark, one starting point per variant: desktop F0 (23 frames), F1 (9) and F7 (6); iPhone F2 (6), F3 (6) and F7 (6); iPad F7 in landscape and portrait (6 each). They are on the *Flows & Prototype* page of each file, built from copies of the source frames because prototypes link only within a page (owner-approved). Frame lists, ids, checks and the builders: [DIW-012 evidence](../design-evidence/DIW-012/README.md).
- **New flow states** (the screens were drawn with unrelated example content, so no flow could finish): 48 rows of four variants, each in a `<Screen> · Flow states (DIW-012)` section on its screen's page. F0: C5 asked to the Assistant, D7, provisioning, ready and Ajrly's empty board, all in the *Home* workspace with Next.js. F1: the *Plan a feature* dialog, the board after accepting, the dispatcher starting AJR-154 and AJR-155, Home with them running. F7 (desktop, iPhone, iPad): why AJR-142 is blocked, the reassign confirmation card, done, and the later answer by Codex · Claude back at 14:00. F2: the typed reply, the lock screen after it, the Inbox answered from the notification, the resumed run. F3: the board's Done column with AJR-142.
- **Plan example corrected:** in S11, P-2 no longer depends on P-1, so the dispatcher can start two tasks as F1 says ([S11](../screens/S11-plan-proposal.md)).
- **Fixed on the way:** Arabic S11 *Accepted* rows without titles; «التوثيق» for P-6's role; «اللغة» in the Arabic palette; Arabic Ready cards that named the Planner; the English policy line on the Arabic S16 confirmation card.
- **Arabic chat bubbles fixed (13 November):** after the library publish, every bubble in a 400 px Assistant panel or on iPhone uses Chat Bubble `Width=Compact` (wraps at 290 px) and every Chat Bubble was moved to the latest published variant (the files held an older Compact copy without the message binding). Arabic answers now wrap at full width everywhere; checks in the [evidence](../design-evidence/DIW-012/README.md#arabic-chat-bubbles-done-13-november).
- Play-tested by the owner on 13 November. Cleanup done: `diwan/proto-lib` and `diwan/compose-lib` removed from both file roots (the scripts are in `docs/design-evidence/DIW-012/scripts/`).

## Web (DIW-011, 2026-11-12)

- *Diwan — Web* (`ZFszKuWVvrpmZtWZzb3Pf7`) had empty pages. It now has the web surface, **39 rows × 4 widths (1440, 1024, 768, 390) × EN/AR × Light/Dark = 624 frames**, built through the official MCP from library parts, colour variables and the library's text and effect styles; nothing published. Frame map, responsive rules, decisions, checks and library follow-ups: [DIW-011 evidence](../design-evidence/DIW-011/README.md).
  - S12 sign-in & pairing, page *01 · Device pairing & sign-in*, 11 rows
  - S01 Home, page *02 · Home (responsive)*, 8 rows
  - S02 Board with S03 task detail, page *03 · Board (responsive)*, 7 rows
  - S05 Approvals, page *04 · Approvals*, 7 rows
  - S16 Assistant, page *07 · Assistant (responsive)* (new), 6 rows
  - The responsive rules are on the *Breakpoints* page and in [screens/README](../screens/README.md#web-layout-rules). Pages *05 · Usage* and *06 · Settings* stay empty (not in DIW-011).
- Fully responsive: every frame is auto layout from the root with min/max widths for its range, so it reflows when resized; overlays are absolute layers that stretch.
- The web never creates the owner and has no address step; a browser joins with the owner's password (and two-step code), a passkey, a recovery code or a one-time pairing code from the Mac. High risk on the web asks for the passkey.
- Fixed after review: desktop *Settings › Devices and sessions* has *Pair a device* and the pairing-code dialog (section `113:188`, two rows × 4); iPhone, iPad and web pairing copy point there. Library fixes (Chat Bubble `Width=Compact`, Task Card Handoff binding and copy, Approval Card wrapping and copy, Rule Row conditions, Dialog icon, Sidebar defaults, Toast copy) are made but **waiting for the owner to publish**; then rebuild the Assistant rows and the Approvals *Passkey* and *Always allow* rows, and accept the update in the Web, Desktop and iOS files. Still open: an Arabic narrow layout for Rule Row ([DIW-011 evidence](../design-evidence/DIW-011/README.md#fixes-after-review-12-november-2026)).
- Builders are stored in the Web file as shared plugin data `diwan/web-*` with a hidden samples frame on the Archive page; remove them when the web design work is finished.
- **Still to draw:** the owed desktop states listed under the Settings, composer, run, library and lifecycle tasks above.

## Desktop window, backdrop and appearance controls (2026-11-16)

Work in *Diwan — Design System* (`JxR18l6GTSHFpcfXbFd2I2`) on 15–16 November 2026, through the official MCP (Plugin API); no Figma Agent, no AI generation, **nothing published**. Session `c66e9d86-6420-4346-8f81-fe919700cb4a`. Specification: [desktop window](../platform/desktop-window.md); parts and node ids: [20](../20-component-coverage.md#desktop-window-and-appearance-parts-1516-november-2026); tasks DIW-892–899 (all Proposed).

### Done

- **Cleanup pass for publication, every page.** About 980 hard-coded fills and strokes bound to variables; about 780 text layers given their matching text style; 148 layers moved from raw effects to effect styles. 19 variables no longer use *All scopes*; opaque raw values in the Color collection alias primitives. 63 parts gained a description. *Brand · Typography* no longer repeats the font lists of *Brand · Fonts*. Boards: Light and Dark on the top row, other boards stacked below, same order in the layers panel; every board frame carries an explicit Light or Dark mode. Pages: *Screens* separator renamed *Product areas*; new *Platforms* separator before iOS & iPadOS and Android.
- **One desktop window** ([ADR-0020](../adr/0020-one-desktop-window-on-every-os.md), proposed). The per-system *Window Title Bar* and the Windows and Linux control variants drawn on 14–15 November are removed: the owner rejected them (duplicate controls, three designs). Window Controls is one part (LTR, RTL); Sidebar and the guided-flow windows use instances of it.
- **Example windows**, section `563:2919` on App Shell: 20 frames at the original shell (26 radius, floating sidebar inset 8, content 16 after it): icon and text, icon only, wallpaper backdrop, sidebar collapsed, full screen (1920 × 1080, no radius, no shadow), each EN·Light, AR·Light, EN·Dark, AR·Dark.
- **Toolbar controls.** Toolbar Search, Pause Button and the Ask button gained `Display` (Icon and text, Icon only). Every toolbar control is 36 high; icons 16, gap 8. A clipping Toolbar frame that cut the controls' shadows into a box is fixed here and in eight other frames.
- **Window Backdrop**, section `606:7092`: Glow, Wallpaper, Image and Plain, LTR and RTL, coloured only by new variables (`glow/*`, `wallpaper/*`, `backdrop/scrim`). The wave wallpaper is rebuilt as vectors from *Diwan — Mockups* › *Screen/macOS Desktop* (`dlphG7gLp1ALTUU8nTCTpu`, `1:18`) and recoloured to the library's current palette. All 16 guided-flow and example windows that had loose glow ellipses now use the part.
- **Appearance controls**, section `610:2036` on Foundations · Themes & accents: Theme Card and Accent Swatch moved here from Parts; new Backdrop Card; four assembled Appearance panels (appearance, colour vision and contrast, accent, background). Theme Option Card's selected radio now matches the Radio part.

### Checked, and not checked

- Checked by screenshot: Buttons; Android Light and Dark; the App Shell desktop section; EN·Light and AR·Dark of each window row; the Window Backdrop board; all four Appearance panels; one Theme Option Card.
- Not looked at one by one: the remaining window variants (built by the same scripts), the other pages after the cleanup pass, and the guided-flow windows after the backdrop swap.
- Structural re-audit after the pass: no overlapping boards, no board without an explicit mode. No contrast measurement was run on the new backdrops; DIW-893 and DIW-897 own it.

### Decisions (owner, 15–16 November 2026)

- One window design on macOS, Linux and Windows; no system title bar; one set of window controls, in the sidebar.
- Toolbar controls have two displays at one height.
- The window glow comes from tokens; the wave wallpaper is a built-in backdrop; the owner can browse for an image; collapsed-sidebar and full-screen windows are part of the set.
- Repository documents keep the Diwan names for now.

### Open questions

- **Names and palette (DIW-899).** The library now uses the new brand name, palette and `--eg-*` code syntax; the repository says Diwan and `--dw-*`. A token export before this is decided would rename every token in the code.
- Whether *Your image* gets dim and blur controls (needs a Slider part).
- Whether the 20 example windows and the eight guided-flow windows stay in the design system file or move to *Diwan — Desktop App*, which holds the screens.
- The overlapping parts and the other gaps listed in [20](../20-component-coverage.md#desktop-window-and-appearance-parts-1516-november-2026).

### Next

DIW-898 (design follow-ups), then publish the library. *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`) was not opened in this work: its frames still show the earlier toolbar heights and loose glows until the library is published and pulled in.

## Shell panels: notifications and the side workspace (2026-11-16)

Work in *Diwan — Design System* (`JxR18l6GTSHFpcfXbFd2I2`) on 16 November 2026, through the official MCP (Plugin API); no Figma Agent, no AI generation, **nothing published**. Session `c66e9d86-6420-4346-8f81-fe919700cb4a`. Specification: [shell panels](../platform/shell-panels.md); parts and node ids: [20](../20-component-coverage.md#shell-panel-parts-16-november-2026); tasks DIW-900–910.

### Done

- **Toolbar Icon Button** for Notifications, Side workspace and Sidebar. The sidebar's bare toggle icon is replaced by it in the Sidebar part and in the eight guided-flow windows on Flows (spacing below it adjusted so nothing moved).
- **Notifications Panel** (Default, Empty; LTR, RTL) with the *Inbox* and *Assistant* tabs, filters *All · Needs you · Updates · Info*, *Today* and *Earlier*, and the ⋯ menu (*Mark all as read*, *Archive all*, *Notification settings*, *Clear all*).
- **Side Workspace** (New tab, Browser, Terminal, Changes; LTR, RTL) with Workspace Tab and Tool Tile. New tab shows the *Workspace* views (Home, Board, Agents, Usage, Settings), the *Tools* (Browser, Terminal, Changes, Files, Editor, Database, Review, Runs) and *Recent*. Tab strip buttons: Dock position, Expand, Open in window.
- **Resizing.** Panel Resize Handle (vertical and horizontal) and a *Panel sizing* rule on both boards. Content was made to reflow: the New tab block fills to 456 and centres, browser placeholders fill to a maximum, code lines never wrap.
- **Layouts** of the side workspace: at the side, along the bottom, full view, own window.
- **Boards**: *Shell panels · Light* `614:7129` and *Shell panels · Dark* `620:11852`, side by side. 60 example windows added to section `563:2919` (80 in all).
- **Icons**: Expand, Collapse, New Window, Panel Bottom.
- 42 stray Workspace Tab instances left at the page's top level by an earlier script were removed.

### Checked, and not checked

- Checked by screenshot: the Dark board; the Toolbar Icon Button and Sidebar sets; both New tab variants; the handle set; each panel view at 400 and at 720 or 800; and at least one window of every new row (about a third of the 60).
- Not looked at one by one: the remaining windows (the same builds in the other language or mode); other pages that use Diff Line and Skeleton after their change.
- Structural checks after each step: no overlapping sections or windows; no tab strip wider than its panel in any window. No contrast measurement was run.

### Decisions (owner, 16 November 2026)

- Notifications and Side workspace buttons in the toolbar; the sidebar toggle uses the same button.
- Notifications in an end-side panel with mark read, archive and clear; an item opens its details.
- A side workspace with the built-in browser and most tools, and the workspace's own views.
- Both panels resizable, content reflowing; widths 400–560 (notifications) and 400 upward from a 560 default (side workspace), the page keeping 480.
- The side workspace can be full view, its own window, or docked along the bottom at full width.

### Choices made while drawing, to confirm (DIW-900)

- The side workspace's tab strip has no close button; the toolbar button closes it.
- Along the bottom it spans the page area and the sidebar keeps its full height; heights 320 default, 200 minimum, page keeps 240.
- In full view the shell toolbar stays. In its own window the title row shows the breadcrumb, and one button docks it back.
- The sidebar toggle stays in the default look in both modes.
- *Archive all* takes read items only; a waiting approval or question is never archived or cleared.

### Open questions

- Whether [S25](../screens/S25-terminal.md)'s bottom terminal panel becomes the side workspace docked along the bottom.
- Settings as a tab, when Settings is approved as a modal (FR-93).
- The rest are in [shell panels › Open](../platform/shell-panels.md#open) and the gaps in [20](../20-component-coverage.md#shell-panel-parts-16-november-2026).

### Next

DIW-900 (decisions), then DIW-910 (design follow-ups) and publishing the library. *Diwan — Desktop App* and *Diwan — Mockups* were not opened: they still show the earlier sidebar toggle and the S06 rail.

## Project navigation (2026-11-16)

Same file, session and method as the section above; **nothing published**. Specification: [project navigation](../platform/project-navigation.md); tasks DIW-911–917.

### Done

- **Sidebar** `200:3667` gained `Level` (Workspace, Project): eight variants. The project level has a back row with the workspace's name, the project as the switcher, then Overview, Board, Specifications; *Build*: Runs, Changes, Files, Database; *Ship*: DevOps, Security, Quality, SEO; then Project settings. Expanded and collapsed, LTR and RTL. Existing instances keep the workspace level.
- **Eight example windows** in section `563:2919` (88 in all): *Project sidebar* and *Project sidebar · Collapsed*, each EN·Light, AR·Light, EN·Dark, AR·Dark.

### Checked, and not checked

- Checked by screenshot: the four project-level variants side by side; three of the eight windows. No overlapping sections or windows after the set grew.
- Not drawn: everything in DIW-917 (the Sections setting, the project Overview, the switcher menu, counts, New tab at the project level, the App Shell boards with the project level, roll-up cards).

### Decisions (owner, 16 November 2026)

- DevOps, Security, SEO and later areas belong to each project; the workspace keeps its five views; no *Other* item; the sidebar becomes the project's navigation.

### Open questions

- In [project navigation › Open](../platform/project-navigation.md#open): the section list and groups, DevOps and Operations, SEO's specification, the Arabic for DevOps.

## Final audit before publishing (2026-11-16)

Same file, session and method; **nothing published** — publishing is the owner's step in Figma.

### Done

- **Audit of every page** by script: strays at page level, overlaps between sections and inside them, items outside their section, broken instances, parts without a description, duplicate part names. One overlap (the icon grid had grown) and one undersized section were fixed; nothing else was found.
- **Third-party marks.** Every `Brand/*` instance (544) now binds `Appearance` to a new variable, `brand/appearance`, so the dark version shows on dark surfaces. Checked on a dark setup screen: the GitHub mark is now white.
- **Marks and icons added** where a label named a provider or had no icon: Registry Item kind chips, Assistant Header, Setup Wizard summary, iOS Live Activity, the notifications ⋯ menu. New icons Archive and Trash.

### Checked, and not checked

- Checked by screenshot: Registry Item, Assistant Header, the Setup Wizard summary in light and dark, the Live Activity, the dark ⋯ menus, the Icons section.
- Not looked at: the other 500-odd mark instances after binding (same operation; the script reported no failure), and the other colour modes (colour-vision and high contrast) for marks.
- "Icon with text" was applied where the audit found a label with no icon in the parts listed. It was not a review of every text label in the file.

### Before publishing (owner)

- Decide DIW-899 (names and palette) first if the library should publish under one name.
- Publish from Figma's Assets panel. The 80-odd example windows and the guided-flow windows are frames, not parts, and do not publish.

## Neutral names in the design system (2026-11-16)

Same file, session and method; **nothing published**. Rule: [ADR-0022](../adr/0022-product-name-in-one-place.md); plan: DIW-918–925.

### Done

- Code syntax of all 323 variables is `var(--ds-…)` (was `var(--eg-…)`).
- 161 part, variant and layer names no longer contain the product name: *Ask Assistant Button*, *Assistant Avatar*, `Sender=Assistant`, *Wallpaper · Waves*, *Theme · Default · Light* and *Dark*, and others. No part, variant, property, layer, style, variable or page name contains it now.
- New variables in the Language collection: `brand/name` (per language), `brand/name-latin` and `brand/name-arabic`. 78 text layers that show exactly the name are bound to them; checked by screenshot that they render unchanged.

### Not done, and why

- 393 text layers contain the name inside a longer string (51 on the brand pages); a text layer cannot be bound in part. They change with one script when the name is chosen (DIW-925).
- Twenty text properties default to the name; a property's default cannot be bound to a variable.
- Two style descriptions and some part descriptions mention the name in prose.
- The Figma file's own name, and the Desktop App, iOS & iPadOS and Mockups files.

## App shells, shared names and the file conversion (2026-11-17)

Work in all eight files of the team folder on 17 November 2026, through the official MCP (Plugin API); no Figma Agent, no AI generation. Session `2b561aca-53f4-402c-b9a3-c471c655fb04`. **The design system library was published by the owner several times during the day; the last publish carries everything below.** Specification: [app shells](../platform/app-shells.md) (the one description of the design); parts and keys: [20](../20-component-coverage.md#app-shells-and-shared-names-17-november-2026); tasks DIW-932–941 ([plan](../superpowers/plans/2026-11-17-app-shells-and-names.md)).

Files: Design System `JxR18l6GTSHFpcfXbFd2I2`, Desktop App `hSP2B27tqrvRslqODuVMeU`, iOS & iPadOS `QdwuJKU1XuAwM1mKcXFUMS`, Web `ZFszKuWVvrpmZtWZzb3Pf7`, Android `djJVhNVMkKRFw7wMwjyLU6`, Notch `95jc4vO80BbLmGU7KTux93`, Mockups `dlphG7gLp1ALTUU8nTCTpu`, Editor file icons `fPmi1ZFlrV6MHkCAeTRs0O`.

### Done in the design system

- **Brand variables.** A new collection, *Brand*, holds the product name (`name/latin`, `name/arabic`) and the default assistant's name (`assistant/latin`, `assistant/arabic`: Robot, الروبوت). The Language variables `brand/name*` and the new `assistant/name*` alias them.
- **Logos.** `Logo/Wordmark` (live text bound to the name), `Logo/Lockup` rebuilt in place on it, and `Logo/Platform` for Desktop, Web, iOS, iPadOS and Android, inline and stacked, in both languages.
- **Assistant.** *Assistant Character* (the default character) and *Assistant Avatar* showing it; the *Assistant Header* title bound to the assistant's name.
- **Shells.** *App Shell* (Sidebar Expanded, Collapsed, None × LTR, RTL), *Web Shell* (1440, 1024, 768, 390 × LTR, RTL) and *Setup Panel* (LTR, RTL).
- **Sidebar** gained `Window controls`; **Checklist Item** `Show brand` defaults to off; **Scan Viewfinder** added.
- **No name typed.** Part text, defaults and descriptions no longer contain the product name. This finishes most of what the section above left "not done": the 393 text layers that held the name in a longer string were reworded or split, in every file.

### Done in the product files

- **Names** (all eight files): a label that is exactly the name is bound; short labels are split (*Ask* + the assistant's name; *Sign in to*, *Unlock*, *Open*, *Quit* + the product name); sentences say "the app", "the assistant", "your server" and their Arabic; sample data is neutral. Layer names lost the name too.
- **Desktop App**: 1,385 screens are *App Shell* instances with only their content on top; sidebar selection, breadcrumb and toolbar state were carried over from the hand-built parts. 192 first-run and setup screens use *Setup Panel* over *Window Backdrop*. Welcome and Sign-in use the stacked Desktop logo. The four Explorations screens use the library window controls.
- **Web**: 448 screens on *Web Shell*; 176 sign-in and pairing screens on *Window Backdrop* with the Web logo.
- **iOS & iPadOS**: 1,360 screens on the library *Window Backdrop*; Welcome and iPad first run use the stacked platform logo; the 12 scanning screens use *Scan Viewfinder*.
- **Covers** of Desktop, Web, iOS and Android use the library lockup.

### Found and fixed along the way

- **A wrong conversion, undone.** The first App Shell pass treated every frame named *Sidebar* as the app sidebar and replaced the first-run progress panels on about 170 screens. The owner restored the Desktop file from version history (1:06 PM) and the pass was redone with the rule "a sidebar contains navigation items". Lesson below.
- **Collapsed screens** got a second rail (the old rail was a library instance, not a frame); the 44 leftovers were removed.
- **Rule-based rewording** produced bad copy ("Hi, I'm the app."); about 620 strings were corrected by a second pass over distinct strings.
- **Checklist rows** in Desktop (552) and iOS (72) showed a GitHub mark over their title after the library update, because the new `Show brand` defaulted to on. Turned off on those rows, then the default changed in the library.
- **Web, Assistant at 1440** (24 screens): the assistant panel had dropped to the leading edge and the content ran under it. The panel is docked on the trailing edge and the content is 752 wide again.
- **Web, Home · Navigation at 1440** (4 screens): the collapsed sidebar showed desktop window controls. Hidden on the layer, because the Web file had not yet taken the library update with the property (DIW-940).
- **Stale bound text**: 11 texts bound to the name still showed the old value inside instances; unbound, set, rebound.

### Checked, and not checked

- **By script, every screen** on the working pages of Desktop (1,577) and Web (624): a shell present and at the bottom, direction matching the language, breakpoint matching the width (Web), no hand-built sidebar, toolbar, glow or window button left, no duplicate sidebar or backdrop beside a shell, no content under the sidebar. The only flags were menus and dialogs, which are meant to cover it.
- **By script, every text** in Desktop, iOS, Web, Notch, Mockups and the Design System: no typed product name outside the bound variables. Android and Editor file icons were checked in the first pass only.
- **By screenshot, samples only:** the Desktop setup checklist, first run in both languages and themes, an assistant screen, the Approval dialogs, a Trial settings screen in Arabic; Web at 1440, 1024, 768 and 390 in both languages, Light and Dark; iOS scanning on iPhone and iPad; each new part in the design system.
- **Not looked at one by one:** the rest of the converted screens. The Arabic of the reworded strings was not reviewed by a reader (the owner will). No contrast measurement was run.

### Decisions (owner, 17 November 2026)

- One design system for every file; the desktop shell in the library is the truth; every shared part is used in every file.
- No product name typed anywhere; the assistant takes the character's name, default Robot, through a shared part.
- Web gets its own responsive shell.
- Setup counts four stages and lists six answers; Language is changed from the top bar and is not a step.
- `Show brand` defaults to off.

### Pitfalls for the next session

- `findAll` and `findAllWithCriteria` returned partial results after many pages were loaded, and one loop over every Desktop page ran out of memory. Walk each page's `children`, a few pages per call.
- A frame named *Sidebar* is not always the app sidebar: check for navigation items before replacing anything.
- A new on-by-default property in a library part switches on in every existing instance when the file takes the update. Add properties off by default, or check the files after publishing.
- Changing a nested instance's variant in a product file drops the overrides its parent set on it (the window controls came back in Web).
- Bound text inside an instance can keep its old characters: unbind, set, rebind.
- After any bulk rewording, list the distinct resulting strings and read them.
- Publishing is the owner's step in Figma; a product file can only use what is published, and each file must accept the update.

### Open

- The Web file has not taken the last library update: its assistant header still shows the product name until it does.
- Desktop *Archive* (36 superseded v1 first-run screens, no window) was left as a record.
- The rest is in [app shells › Open](../platform/app-shells.md#open).

### Next

DIW-932 (decisions), then DIW-940 (design follow-ups). The code tasks DIW-933–939 and DIW-941 wait for approval.

## Every screen on library parts, and the Notch audit (2026-11-18)

Continuation of the section above, 17–18 November 2026, through the official MCP (Plugin API). Most of the work was done by delegated sessions, each with a written brief and a ledger; the main session checked samples by screenshot. **The owner published the design system four more times on 18 November and the Notch and Mockups libraries once, and accepted each update in every file.** Specification: [app shells](../platform/app-shells.md). Parts and keys: [20](../20-component-coverage.md#added-on-18-november-2026) and the [part catalogues](../design-evidence/APP-SHELLS/README.md). Tasks DIW-942–947.

### What was reported, and what it turned out to be

The owner reviewed the files and sent about forty screenshots of defects. Each was treated as one example of a class and fixed everywhere:

- **Arabic not starting from the right** (file tiles, progress bars, stage segments, list chevrons, button content): Arabic panels re-mirrored from their English twins; shared notch parts built with a direction.
- **Buttons without icons, boxes behind buttons, bare close icons, square coloured blocks:** now library buttons with leading icons, the icon button for close, rounded surfaces.
- **Overlapping and clipped text:** largely caused by this session's own pass on 17 November that applied library text styles to about 3,500 Notch text layers and changed their line heights. Fixed, then checked by script on every scene.
- **A second outline through chart cards:** three or four focus rectangles were stacked at a fixed height. One ring per card now, and it stretches.
- **A band under the web toolbar and an off-colour sidebar:** four frames in Web Shell clipped the glass shadows. They no longer clip.
- **"1 of 4" beside six rows:** the setup panel now has four rows.
- **Colour on the characters' faces, rectangular eyelids:** hard pink cheek ovals (on Omar's beard, in poses where nobody blushes) and lids drawn as rectangles. Blush is kept only in the shy and love poses, soft and on skin; lids follow the eye.

### Done

- **Design system:** the parts in [20](../20-component-coverage.md#added-on-18-november-2026); the rules in [app shells › Rules the conversion settled](../platform/app-shells.md#rules-the-conversion-settled).
- **Desktop App:** setup screens on the four-row panel with the right state per stage; 68 menus, 68 dialogs, 221 settings windows, 184 side panels, 56 side sheets, 26 command palettes, 132 table rows, 158 scroll edges, 156 group cards, about 470 progress bars showing real values, both hand-drawn charts; the theme editor's data made consistent (one pair of the custom theme really is below 4.5 : 1); stale variable-mode pins repointed (about 3,200), which is why an accent differed between English and Arabic.
- **Web:** 1,680 section headers, 304 digest cards, 192 diff containers, 164 scrims, 108 dialogs, 96 assistant panels, 176 sign-in cards, the narrow approval card at 390.
- **iOS & iPadOS:** 508 iPhone and 784 iPad screens on the shells with content in the slot; 636 compact rows, 668 section titles, 660 page titles and the system parts.
- **Notch:** all 17 pages audited; one notch shell (the 126 hand-drawn enclosures on page 02 replaced); three shared notch parts; 631 buttons with icons; every character component and pose inspected; page 07 built in Light and page 06's colour scenes in all four variants; each character's panel names its own character from a *Characters* variable collection; Mariam's and Talin's eyes changed from glowing orange and mint to natural brown and green-hazel (owner: "realistic characters").

### Mistakes in this stretch, so they are not repeated

- **Binding a colour variable resets the paint's opacity.** A Notch pass turned translucent cards and text solid; repaired by rule, with page 07 and four frames on page 00 not exactly restorable. Read the opacity, bind, set it back, read it again.
- **A new on-by-default library property, and a library update in general, leaves stale state in consumer files:** instances on older copies of a part (8,220 in Web, about 9,900 in iOS over two passes), stored heights (about 1,300 buttons at 38 instead of 36), layouts not recomputed (the ⌘ glyph missing from 2,042 shortcut labels). After every update: swap outdated instances, re-lay out, re-check.
- **Scene copies do not follow their sources.** Character figures on scene pages are plain frames; a sync script compares each copy with its source pose.
- **Three delegated sessions stopped on usage limits and one on a server restart;** each was resumed from its ledger. Keep a ledger.
- **The Figma connection has a call limit** (Education plan). The last verification pass stopped on it.

### Checked, and not checked

- **By script, every screen,** after each publish: shell in place, direction and breakpoint, no hand-built piece of a converted kind, no raw colour, unstyled text or raw effect, twins structurally equal, no typed product name. Clipping and overlap: Desktop 1,577, Web 624 and iOS 1,364 screens after the third publish.
- **By screenshot:** each converted kind in at least one variant, most in two to four, by the session that converted it; a handful of screens per file by the main session.
- **Not done:** after the fourth publish, the clipping check and screenshots for Web (not run), iOS (88 of 1,364 screens) and parts of Desktop; the Arabic copy written or reworded this week has not been read by a reader (the owner will); the Notch Archive page still shows the old character styles.

### Open with the owner

- Typography: **decided on 18 November 2026** — Readex Pro for both languages and IBM Plex Mono for code (DIW-942 done). The code changes in DIW-943.
- Character display names in Arabic, and "Smiling Robot" (DIW-932).
- The Arabic state lines for Listening, Thinking and Speaking («أستمع», «أفكّر», «أجيب»).
- The notch housing colour (#06070A, the mockup bezel's, not pure black).

### Next

Finish the verification that the call limit cut short (DIW-940), then DIW-932.

## Fifth library round and the verification pass (2026-11-18, evening)

Continuation of the section above. Delegated sessions did the work from written briefs and ledgers; the main session measured and viewed samples.

### Library (round five, published; catalogue in [built-round5.md](../design-evidence/APP-SHELLS/built-round5.md))

- **Root cause of two reported bugs:** a variant made by copying another loses every link to the component's properties. Code Block (Arabic) and Locale Row (radio) were fixed, and a sweep found and fixed the same fault in Person Avatar, So-far Item, Step Item and Layout Switch.
- Table Cell has a sort arrow; board list columns are wider (Priority 72, Size 60, Updated 104); Agent Chip never squeezes the name; Android dialog buttons grow with their text.
- After that publish: Web Shell toolbar search 220 to 232 at 1024 (published); compact Dynamic Island 186 to 162, centred, 12 px clear of the time and the indicators (**not published yet**).
- **Not published yet (five parts):** iOS/Nav Bar, iOS/Dynamic Island, Inline Alert, Theme Card, Branded Loading Surface.

### Files after the publish

- **Desktop (1,577 screens):** 28 language-picker rows and 16 sorted table headers are library parts; board list headers follow the new column widths; Arabic code blocks follow the library. Defects found and fixed: 138 right-to-left numeric table cells showed the placeholder «القيمة»; 12 language switches, 34 loading placeholders and 4 attachment chips were left-to-right on Arabic screens; on 16 setup chat screens the last message sat over the message box. The English Light language picker had lost its 7 rows in an earlier round and was rebuilt from recorded data.
- **Web (624 screens):** 1,568 outdated nested copies swapped; every temporary workaround removed; 88 toolbar searches, 26 column headers and 42 assistant headers re-laid out (stale layout held by the file). No search placeholder is cut (224 measured).
- **iOS (1,364 screens):** 1,004 direct and 18,764 nested outdated copies swapped. The swap dropped the scale of the character in 1,056 assistant avatars (empty ring); restored, none left. 236 iPad toolbar searches re-laid out. iPad board columns 228 to 248 on 108 screens (532 columns): 184 Arabic and 40 English column titles were shortened, none is now.
- **Audits:** structural audit at zero on all three files. Clipping check shows only intended cases (sideways-scrolling boards and tab strips, content under bars, one-line ellipses, overlays).

### Viewed by screenshot (everything else by script only)

- Desktop: board list and language picker in four variants; sorted tables in five of eight; code block in English and Arabic; each defect fix on one screen.
- Web: Home, Board, Approvals, assistant panel, Sign-in and Cover; not all in four variants at 1024 and 768.
- iOS: iPad Home, iPad Board landscape and portrait, iPhone Live Activity in four variants; Move menu, Drag, Ask header, Dynamic Island close-ups.

### Decisions

- The Arabic limit chip stays «قيد العمل n/m» (owner, 18 November 2026). Titles are kept whole by column width, not by shorter wording.

### Open

- Publish the five parts above; then replace the status bar and island pair on the 8 Live Activity screens with the one library part, and swap the 488 navigation bars inside iOS shells.
- Library faults reported by the Desktop pass, being fixed in a sixth round: right-to-left numeric Table Cell text, board header padding and end alignment, Language Switch wording, Locale Row code position and status tag, Button Arabic label, Recovery Codes right-to-left, Assistant Avatar holding an older character.
- Lesson for scripts: hiding a child inside a Group Card slot deletes it; remove and re-append instead.

## Sixth library round and its follow-ups (2026-11-19)

### Library (round six, published; catalogue in [built-round6.md](../design-evidence/APP-SHELLS/built-round6.md))

- Table Cell: right-to-left numeric and code cells use the main `Text` property; `Text AR mono` is removed.
- New **Table Row Header**: shares Table Row's widths and edges; Table Header Cell has `Align` (Start/End).
- Locale Row (radio): the code sits at the row's end; `Show status` adds a tag such as "Pack disabled".
- Button has `Label AR`; iOS/Glass Button, Android/Button and Android/FAB have a Direction axis.
- Recovery Codes has a right-to-left variant; the codes stay left-to-right.
- Column Header: a minimum title width was tried and removed before the publish (narrow columns overflowed); narrow columns shorten the title and never overflow.
- Brand/.NET was renamed Brand/DotNET: a name segment that starts with a dot is hidden from publishing.

### Files

- **"Update all" is not enough.** In Desktop, Web and iOS the instances nested inside outdated copies stayed old (the old Button had no `Label AR`). Each file was brought current by script: Desktop 5,482 swaps, Web 2,032, iOS 3,242, Notch 180, with no text, slot or property loss.
- **Arabic button labels** checked on every button: Desktop 548 visible Arabic buttons, Web 472, iOS 802; none reads the default «زر» and none differs from what it showed before.
- **Desktop:** board list headers are Table Row Header (320 label-to-value checks, 0 mismatches); 12 Recovery Codes right-to-left; 4 language rows use the status tag; 138 numeric cells keep their values.
- **Web:** agent chip name spilled 7 px on 20 Arabic board screens after the swap; fixed.
- **iOS:** 312 Glass Buttons right-to-left on Arabic screens; 532 iPad column headers measured at 248, none shortened.
- **Android:** only the cover exists; pages 01–10 are empty.
- **Audits** re-run on Desktop (1,577), Web (624), iOS (1,364), Notch and Mockups: no new real defect.

### Open

- **Five library parts do not publish** (iOS/Nav Bar, iOS/Dynamic Island, Inline Alert, Theme Card, Branded Loading Surface): status stays "changed" after three publishes; importing them by key returns old versions (Nav Bar with 2 variants, Dynamic Island 230 wide). No cause found in the file. Blocks the Dynamic Island on 8 iOS Live Activity screens and 488 navigation bars.
- Round seven (running): sort arrow side in Table Cell and Table Header Cell; Key Value Row inline label width; provider avatar tile by theme.

## Seventh library round and the parts Figma refused to publish (2026-11-19, afternoon)

### Why five parts never published

Figma's publish dialog listed them under **Invalid assets** and skipped them silently on every publish: Branded Loading Surface, Inline Alert, Theme Card and iOS/Dynamic Island had properties that no layer used; iOS/Nav Bar had a text property and a variant property both named `Title`. Repaired: the properties are linked to their text layers; Inline Alert's `Show secondary` drives its secondary Button, which is exposed, and `Secondary label` / `Secondary label AR` are removed; the Nav Bar variant property is `Style`. A scan of all 886 components for unused or clashing properties is clean. A component whose name segment starts with a dot is also hidden from publishing (Brand/.NET, now Brand/DotNET). **Rule for library work:** after changing a component, check for properties with no reference and for clashing names before asking for a publish.

### Library (round seven, published; catalogue in [built-round7.md](../design-evidence/APP-SHELLS/built-round7.md))

- Sort arrow on the side away from the aligned edge in Table Cell and Table Header Cell (84 header variants measured); Descending uses the new Icon/Arrow Down.
- Key Value Row, Inline: label 40%, value 60%.
- Avatar: no change. The dark Codex tile in Light came from hand-set overrides in Desktop.

### Files

- **Desktop:** 454 avatar overrides reset; 128 Inline Alerts verified against the labels recorded before the update, 12 custom secondary labels restored; 176 Theme Cards current, the 40 product-name cards take the name from the brand variables through the property; Usage panel 396 to 426 so two labels stay on one line; 1,012 Key Value Rows and 136 table header cells re-laid out (they keep the old layout after an update until nudged). Audit of 1,577 screens: no new real defect.
- **iOS:** the 8 Live Activity screens use one library iOS/Dynamic Island at the top; 248 Inline Alerts current, 40 custom secondary labels restored; 14 hidden-language texts corrected; 1,844 nested copies swapped. Audit of 1,364 screens: no new real defect.
- **Web:** 304 nested copies current; the second button on the 16 sign-in lockout alerts is off; an Arabic cost row displayed out of order because of an invisible direction mark (16 rows fixed); clipping off on 48 sign-in cards. Audit of 624 screens: no new real defect.
- **Notch, Mockups, Android:** nothing to change.

### Open

- Publish the three library fixes made after round seven (Auth Card, Dynamic Island, Inline Alert labels), then accept the update in Web and iOS.
- At 310 wide two Key Value Row labels still wrap in Desktop Run Details ("Tools and instructions", "apps/server/AGENTS.md").
- Desktop: the board card and Run Details name different providers for AJR-147.
- The owner asked that routine library publishing be done by the agent through the Figma app. Blocked on 19 November: macOS returned no screen capture of the Figma window in either control mode.

## Rounds eight to ten: character sizes, text properties, one example story (2026-11-19, evening)

### Publishing

The owner asked that routine Design System publishes be done by the agent through the Figma app, with a description in the form `Update [parts] — [summary]`. Four publishes were done that way on 19 November (rounds eight and nine, and two for round ten), each reviewed in the dialog for an "Invalid assets" section and confirmed afterwards (885 parts current). The Notch library was published once, with the owner's approval. Each publish needs the owner to approve Figma access on the Mac; access lapses after 30 minutes without use.

### Library

- **Assistant character (root cause of the empty ring).** The character art existed only at 240×220 and every smaller use shrank an instance; a swap reset the shrink. Notch Character now has a `Size` axis with 168 native small variants (strokes and effects rescaled); Assistant Character nests the matching size at scale 1; Assistant Avatar has sizes down to XS 24 and 2XS 22. Measured identical to the scaled art (222 characters to 0.01 px; 11 of 3.57 M pixels differ by one level). 100 swap tests pass. Remaining gap: swapping the innermost layer to a character of another size still breaks until its size is set back ([notch-character-sizes.md](../design-evidence/APP-SHELLS/notch-character-sizes.md)).
- **Text properties** on Notification Item, iOS/Push Notification and iOS/Live Activity (with a provider choice). A set has one default per property, so consumers restore each instance's text after the update.
- **iOS/Status Bar:** On dark has no background; the Arabic clock uses the same 22 px box as the English one. **iOS/Dynamic Island:** no background, no outline, status bar exposed.
- **Key Value Row:** `Truncate label` keeps a label on one line. **Task Card:** flag text may run to two lines; role chip cap 128. **Criteria Progress:** the bar is a Progress instance with a settable value.
- **Auth Card:** the content area no longer clips the last button's shadow.

### Files

- **Desktop (through pass ten):** every instance current; 1,791 avatars verified; hand-off story on AJR-149 (126 digest texts, four run screens); AJR-142 on Claude without a hand-off; Run Details panel 386 with only file-path labels shortened; Arabic role names corrected on 168 cards and «ضمان الجودة» on 64; inbox and activity lines no longer contradict the board (#45, #44, AJR-139 with #46). Audits clean on 1,577 screens.
- **iOS:** every instance current (3,272 swaps in pass ten, no loss); the 8 Live Activity screens use the library Dynamic Island; hand-off story on AJR-149; 248 Inline Alerts match the record. Pass ten stopped at the Figma call limit before criteria bars, the AJR-149 board card, the audits and the screenshots.
- **Web:** every instance current; 512 characters verified; hand-off story on AJR-149 (304 digest cards, 72 board cards at 1/4, $0.31). Pass ten stopped at the limit before the board measurement, the audits and the screenshots.
- **Notch, Mockups:** no library part needed a change; the Notch file's own scenes were measured unchanged after the size work.

### Rules learned

- "Update all" does not reach instances nested inside outdated copies; bring files current by script and compare before and after.
- Never reset an instance's overrides without saving and re-applying its properties.
- A layer hidden by a boolean property is absent from the instance until the property is on.
- After an update, grid rows and table header cells keep their old layout until re-laid out.
- When the Figma call limit is reached: retry once after five minutes, then stop and report; resume when the owner says it has reset.

### Open

- iOS and Web pass ten, from their ledgers, when the limit resets.
- Library: Run Row's progress bar is a fixed rectangle at 60% (Home shows AJR-139 at 5/5 with a 60% bar).
- Owner's choice in Desktop: summaries say "Email receipt template · tests failed" while AJR-151 is queued; the assistant says Builder stopped on AJR-142 while the board shows it waiting for merge approval.
- Notch: 337 scene instances still scale the character directly (they look right; they break only if swapped).

## Release 1 system surfaces (DIW-995, 2026-11-21)

Requested by the owner's architecture decisions of 20–21 November 2026 ([ADR-0023](../adr/0023-headless-node.md)–[ADR-0031](../adr/0031-release-1-scope.md), accepted 22 November 2026). Specifications: [S26](../screens/S26-system.md) and [S27](../screens/S27-system-status-and-members.md).

**Status: desktop drawn with every listed state; web drawn except the items listed below.** 656 web frames on three new pages of *Web*: `08 · System (S26)` (416), `09 · App level (S28)` (112) and `10 · Members (S27)` (128), each row at 1440, 1024, 768 and 390 in the four variants. 204 desktop frames on three new pages of *Desktop App*: `11 · System (S26)` (26 rows), `12 · System status & members (S27)` (18 rows) and `13 · App level (S28)` (7 rows), each row in EN·Light · EN·Dark · AR·Light · AR·Dark. Frame maps are in [S26](../screens/S26-system.md#design), [S27](../screens/S27-system-status-and-members.md#design) and [S28](../screens/S28-app-level.md#design).

**Library (*Design System*), published 2026-11-21** with the description *Update Status Badge, Tray Menu, Sidebar — system statuses (Starting, Unhealthy, Stopping, Stopped), tray Running/Stopped states with Processes and Stop/Start the system, System nav item*:

- Status Badge: four statuses added, in LTR and RTL (38 variants).
- Tray Menu: a *State* property (Running, Stopped); the system status line, *Processes*, and *Stop the system* or *Start the system*.
- Sidebar: the *System* item before *Settings* in the four workspace variants.
- Accepted in *Desktop App* (Status Badge) and in *Web* (Sidebar).

**Second and third publishes, 2026-11-21.** With the owner's go-ahead the pending changes went out together with the new shared parts: *Update Sidebar, App Shell, shared parts — Arabic brand name at the App level; new Detail Panel, Permission Line, Labelled Meter, Licence Card; pending shell, chat and settings changes* (17 changes, no "Invalid assets" section), then *Update Detail Panel — content area is a slot*. Accepted in *Desktop App* (Color, Nav Item) and *Web* (Sidebar, Web Shell, Task Card, Nav Item). The twelve pending changes that were not made by this task are therefore published; nobody has compared the screens that use them before and after.

**Shared parts are in the library.** Detail Panel and Permission Line (page *Product Patterns*), Licence Card and Labelled Meter (page *Usage & Settings*). On page `11 · System (S26)` 8 detail panels, 48 licence cards, 8 meters and the permission lines are instances of them. A slot is made through the API by adding a property of type `SLOT` and setting `slotContentId` on the layer; a cloned slot layer becomes a plain frame.

**Still to do for DIW-995**

- The Web Settings page: only *System* is drawn there, with the Settings navigation. The other sections are a task of their own.
- The owner's review of the designs and of the Arabic.

**Library, last publish (21 November, evening):** *Update Detail Panel — 12 gap in the content area*. The update was accepted in *Desktop App* (Nav Item, App Shell, Sidebar on every page); *Web* had nothing pending. After it, all 184 shell frames on the three new desktop pages were checked by script (App-level sidebar, labels, one active item, breadcrumb), and Settings, Board and Home were looked at and are unchanged apart from *System* leaving the workspace sidebar.

**Found and fixed on 21 November**

- Breadcrumbs at the app level showed a leading separator in left-to-right frames; a separator now shows only between two visible levels (168 frames).
- Sidebar items kept old labels after the level was swapped; labels and icons were reset from the component.
- Table name columns collapsed when the last column hugged; the menu column is 80 wide on the app-level tables.
- Figures with units reversed inside Arabic text; they are wrapped in directional isolates.
- Content that ran past the frame on Settings › System, the leftovers and read-only states, and the Arabic member detail.
- The temporary helper pages in *Desktop App* and *Web* are removed.
- On the web the shell breadcrumb showed its sample path; it now shows the page name only.
- Tile captions that ran past the tile at 768 and 390 are shortened.
- Layers inside a slot are not found by a search right after a frame is copied; read them through the slot's own children.

## Phase 0 verification, 26 November 2026

The live Desktop, iOS & iPadOS and Web files were inspected from the milestone audit. The five DIW-011 web surfaces still contain 624 frames across the four documented widths. DIW-012 needed repairs to desktop planning and Assistant links and the iPhone approval flow. All 32 named starting points now reach the expected states in both languages and appearances. [Repairs and verification](../design-evidence/DIW-012/README.md#prototype-regression-check-26-november-2026).

DIW-008 still needs large-text layout evidence. The iPhone SE frames check the available width, while the [iPhone evidence](../design-evidence/DIW-008/README.md#checks) records that Dynamic Type sizes were not checked.

### Phase 0 task evidence from the live files

The 26 November recheck grouped directly contained screen frames by section and state name, then checked for English and Arabic in both appearances. Each counted group below had all four variants. These counts cover the current pages, which also contain states added after the original tasks. They establish variant coverage. Visual layout, copy, accessibility and runtime behaviour require separate evidence.

| Task | Live screen or flow evidence |
|---|---|
| DIW-001 | S12 has 46 state groups in 14 sections, including server errors, Touch ID, recovery codes and returning sign-in. |
| DIW-002 | S14 Workspace overview has 14 state groups. The working checklist belongs to DIW-112. |
| DIW-003 | S15 New project has 17 state groups. |
| DIW-004 | S16 Assistant has 29 state groups. |
| DIW-005 | S01 Home has 10 state groups. |
| DIW-006 | Board and Task detail each have 12 state groups. |
| DIW-007 | Approval has seven groups, Notifications ten. The shared Agents & Runs page has 37. |
| DIW-008 | iPhone pairing has 12 groups, Home ten, Inbox twelve, Approval nine, Run nine and Ask twelve. The SE width check has four. Large-text reflow remains open. |
| DIW-009 | Live Activity & Widgets has five groups. Notifications has seven. |
| DIW-010 | Agents shares its page with Runs. Usage has 30 groups, Settings 70, the command palette eight and Plan proposal eight. The count excludes 21 Settings frames whose names lack a language or appearance suffix. |
| DIW-011 | The five specified web surfaces contain 176 pairing frames, 128 Home, 112 Board, 112 Approvals and 96 Assistant, totalling 624. |
| DIW-012 | Re-traced reactions from all 32 named starts. Each desktop F1 start reaches nine nodes and F7 reaches six. F0 reaches 45 when traversal includes its language switch. Each of the 20 mobile starts reaches six. |
| DIW-013 | The four iPad page groups contain 30, 36, 28 and 42 state groups respectively. Split View has six. |
| DIW-018 | S17 has 20 desktop groups and 63 groups on the combined mobile page. |

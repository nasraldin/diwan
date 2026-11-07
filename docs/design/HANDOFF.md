# HANDOFF — Diwan desktop screens (DIW-001 … DIW-015)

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
- The builder is stored this time: `docs/design-evidence/DIW-018/scripts/s17-lib.js` (helpers, RTL rules, ids) and `row-a.js`. Pitfalls found: `clone()` of a section child lands on the page (move it back into the section); set the breadcrumb label after switching language; Arabic text in English frames needs Readex Pro (Geist has no Arabic glyphs); an empty auto-layout frame defaults to 100 px tall.
- Session `fa582761-bd57-467e-b0d9-90da64c2ab15`. Evidence screenshots in `docs/design-evidence/DIW-018/`.
- Not done (stays in DIW-018): B steps 1, 2 and 4; loading, error, locked and pack-disabled states; the iOS subset; active packs in S09 *Appearance & language*. A translate icon for the library is a candidate.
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

## Next
- Every desktop screen (S01–S12, S14–S16) is designed; S17 is partly designed (DIW-018). Next is the iOS and iPadOS file (`QdwuJKU1XuAwM1mKcXFUMS`): S13 system surfaces, then the iPhone and iPad versions of each screen. Android is on hold.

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

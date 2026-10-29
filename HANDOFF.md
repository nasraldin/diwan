# HANDOFF — DESIGN-REFINE · Focused design-system refinement

## Current task
- Focused component pass is ready for owner review. Broader visual redesign begins only after the owner sees and responds to the live enhancements. Nothing was published.
- Official Figma MCP is installed, configured and verified for reads/writes. Do not ask the owner to install, reconnect or restart again. No duplicate manual MCP server was added.
- Owner explicitly forbids Figma Agent because of AI-credit cost. This continuation used direct official MCP Plugin API operations, with no Figma Agent or AI generation.
- File `JxR18l6GTSHFpcfXbFd2I2`; reuse session `7e7593dd-7d50-47ff-ab50-213a2d1cd640` for this refinement task.
- Review page `104:864`, **Refinement · Review**. Boards: EN Light `104:865`, EN Dark `104:1274`, AR Light `104:1624`, AR Dark `104:2033`.
- State ledger: `/tmp/design-system-state-DESIGN-REFINE.json`. Task key is local `DESIGN-REFINE`; branch `diwan/DESIGN-REFINE-design-system`. Original main checkout is untouched.

## Done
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

## Next / limitations
- Owner reviews the live focused pass before publication or broader redesign. Preserve brand identity and indigo accent.
- Full app compositions, conversation action hierarchy, informational Toast material and a library-wide accessibility/interaction audit remain follow-up scope. Current review boards are component specimens, not full application screen/state coverage.
- Mobile sheet main actions are larger than desktop controls; current desktop target work is not a certification of all mobile tap targets.
- No app code/package manifest exists in this checkout. Runtime tests, lint, type-check and CI were not run; evidence is Figma structure/font/geometry readback and four rendered screenshots.
- API pitfalls: cloning can lose component-property references; rewire them explicitly, but do not recurse into protected instance sublayers. Setting text on a shared property can change defaults across languages; use separate AR text properties. Auto-layout wrappers can clip focus outlines; disable clipping on review wrappers.
- Figma tools require loading the relevant skill before each `use_figma`; use local masters for unpublished changes rather than importing stale published assets. Keep writes sequential.

## Previous S12 handoff (preserved)

### DIW-001 · S12 first-run screens (desktop)

## Done
- 9 desktop frames for S12 (A1, A2, A2 server, B1, B1b Touch ID, B1c recovery codes, B2, B3, Sign in) built only from the published Design System library.
- Delivered in all four combinations: EN·Light, EN·Dark, AR·Light, AR·Dark (36 frames, one labelled Section).
- Spec `docs/screens/S12-onboarding.md` updated: 4-step indicator, card width, B3 one-line option copy, frame map, Arabic copy notes.

## Decisions
- Rule: every screen ships in all four EN/AR × Light/Dark combinations with all states — no samples.
- Step indicator counts 4 steps (A1 not counted); Touch ID + recovery codes are part of step 2.
- B3 "you can change this anytime" caption removed to fit 900 px; B2 card gap 20, form gap 16.

## Next
- Design system v0.2 (macOS 27 language) built in the library: 131 component sets across 15 pages; base components restyled in place. **Waiting for owner review + publish** before rebuilding S12 screens.
- Owner chose Direction D (Conversational) with a *Step by step* layout option and rich panels → [ADR-0011](docs/adr/0011-layout-variants-and-rich-panels.md).
- Add flow components to the library, then rebuild S12 in both layouts × EN/AR × Light/Dark, plus panels.
- S14 Workspace overview (page `00b`), then S15, S16.

## Open questions
- None.

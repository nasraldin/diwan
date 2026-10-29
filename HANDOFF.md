# HANDOFF — DESIGN-REFINE · Design-system foundation pass

## Current task
- MCP setup follow-up (2026-10-29): official Figma plugin installation and working connection are confirmed. `get_metadata` successfully returned all Diwan library pages, including Buttons `1:6`, Usage & Settings `88:864`, and iOS & iPadOS `92:864`. The direct canvas-editing tool `use_figma` is exposed; no design mutation was made for this connection test. Do not ask the owner to install, reconnect, or restart again.
- Reuse Figma session `7e7593dd-7d50-47ff-ab50-213a2d1cd640` for eligible file calls continuing this refinement. Load the relevant Figma skill before using its editing tool, following the newly installed plugin instructions.
- Setup used the official plugin installation flow, which includes MCP settings and skills; no duplicate manual MCP server configuration was added. Native computer control of the Codex app was denied, so no attempt was made to bypass that restriction.
- Owner chose focused refinement first, with broader visual redesign only after seeing changes live.
- Owner explicitly forbids further Figma Agent use because of AI-credit cost. All edits in this pass used desktop controls; no Figma AI prompts were submitted.
- `DESIGN-REFINE` is a local tracking key; no roadmap ticket was assigned. Branch: `diwan/DESIGN-REFINE-design-system`.
- Changes live in the external Figma library, not Git. Repository changes document their exact scope in `docs/12-design-system-and-brand.md` §7. Nothing was published.

## Done in this pass
- Running status aliases and badge foregrounds corrected to lapis; new theme-aware Running surface token bound to both badge directions.
- Dark accent-hover text contrast corrected to 6.28:1 on white text.
- Strong border and neutral idle aliases made more visible.
- Running/Paused Menu Bar Extra indicators corrected in both directions.
- Secondary MD/SM stroke accounting corrected across 16 variants, matching primary heights at 36/24 px.
- Cooling/Exhausted EN and AR state labels and reset footers corrected; exhausted quota examples now show 100%.
- Shared Mono/L style created and applied to all four KPI values; both Estimate values marked with ≈.
- Verified values and geometry through the native editor; visually inspected light Usage and dark Buttons renders. No app code or package manifest exists in this checkout, so no runtime tests/lint/type-check were run.

## Next / incomplete
- Full focused refinement is NOT complete. Button/Capsule Button state contracts, Focus/Pressed, dimension bindings, hit-area validation, mixed Arabic/currency text, RTL mobile sheets, and complete EN/AR × Light/Dark reference coverage remain.
- Existing Button component-set wrapping no longer matches its documentation headings; found during rendered verification, not repaired in this pass.
- Estimated KPI values and state labels were detached from inappropriate shared defaults. Reintroduce appropriately scoped text properties without allowing state labels to contradict the selected variant.
- Preserve identity and existing brand accents. Do not publish or start the broader redesign until the owner reviews the live pass.
- Native Figma AX observations sometimes lag a UI mutation. Refresh state before using new indices; after editing a field, Tab then Escape restores canvas focus. Use paste for Arabic; typeText dropped Arabic characters.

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

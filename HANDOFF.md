# HANDOFF — DIW-001 · S12 first-run screens (desktop)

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

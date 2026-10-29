# HANDOFF — DIW-001 · S12 first-run screens (desktop)

## Done
- Copy pass on all 184 S12 v2 frames: English rewritten in natural British English; Arabic rewritten in natural Modern Standard Arabic (no dialect, no calques); glossary terms enforced (change request / طلب تغيير, Notify / أبلغ, Autopilot / الطيار الآلي). English labels removed from Arabic screens (layout switch, strength meter, recovery codes).
- New rule doc `docs/19-voice-and-copy.md`, linked from CLAUDE.md, AGENTS.md, README, glossary and conventions.
- Library fixes in *Diwan — Design System* (not yet published): new `material/selected` token (glassy selected segment in dark) applied to Layout Switch, Language Switch and Segmented Control 2/3; Text Field Success/Validating text bindings; Recovery Codes button labels exposed as properties.
- **S12 v2 (Direction D, macOS 27 language)** rebuilt in Figma from the published, owner-refined library: 14 sections, 184 frames, every row in EN·Light/EN·Dark/AR·Light/AR·Dark. Same journey and copy as v1 plus B3b Agent freedom; Conversation (default) and Step by step layouts; Welcome and Sign in pure brand (no card). Frame map in `docs/screens/S12-onboarding.md`.
- 9 desktop frames for S12 (A1, A2, A2 server, B1, B1b Touch ID, B1c recovery codes, B2, B3, Sign in) built only from the published Design System library.
- Delivered in all four combinations: EN·Light, EN·Dark, AR·Light, AR·Dark (36 frames, one labelled Section).
- Spec `docs/screens/S12-onboarding.md` updated: 4-step indicator, card width, B3 one-line option copy, frame map, Arabic copy notes.

## Decisions
- Rule: every screen ships in all four EN/AR × Light/Dark combinations with all states — no samples.
- Step indicator counts 4 steps (A1 not counted); Touch ID + recovery codes are part of step 2.
- B3 "you can change this anytime" caption removed to fit 900 px; B2 card gap 20, form gap 16.

## Next
- Owner publishes the library update, then pull it into the Desktop file so the dark-mode switches pick up `material/selected`.
- Owner review of S12 v2.
- Library fixes: Text Field Success/Validating bindings; AR labels for Password Strength and Recovery Codes.
- S14 Workspace overview (page `00b`), then S15, S16.

## Open questions
- None.

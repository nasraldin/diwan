# HANDOFF — fix: render agent text in the run terminal inertly

Branch `diwan/fix-terminal-escapes` · scope `fix(desktop)`.

## Problem
`apps/desktop/src/renderer/terminal-view.tsx` `transcript()` (DIW-113, #35) interpolates run-event strings
that come from the agent and its tools (`command.payload.command`, `tool_call.payload.tool` / `summary`,
`error.payload.message`) straight into lines written to xterm.js. xterm.js interprets ESC/C0 and 8-bit C1
controls in them (checked in `@xterm/xterm@6.0.0` `src/common/parser/EscapeSequenceParser.ts`: `0x9b` →
CSI_ENTRY, `0x9d` → OSC_START, `0x80–0x97` EXECUTE). An agent could erase or overwrite earlier lines, fake
a `✓ exit 0`, conceal text, set the window title, emit OSC 8 links or OSC 52 clipboard writes. The
transcript is a record the owner relies on (P-principles: the owner sees what really happened; agents are
untrusted), so agent text must render inertly; only the app's own fixed SGR constants may emit escapes.

## Plan
1. Move `transcript()` and its SGR constants from `terminal-view.tsx` into `transcript.ts` (no CSS/DOM
   import, so Vitest can load it in Node). `terminal-view.tsx` imports it. No behaviour change.
2. Regression tests first (`apps/desktop/src/renderer/transcript.test.ts`), seen failing: ESC CSI
   (`\x1b[2K\x1b[1A`), OSC title (`\x1b]0;x\x07`), OSC 8 link, 8-bit C1 CSI (`\u009b2J`), bare CR, BEL,
   DEL, backspace, NUL, LF inside a string (no new line), bidi controls, every interpolated field
   (command, tool, summary, error message), exit code stays numeric; and a property-style check that a
   line's only control characters are the app's own SGR constants.
3. `inertText(s)` in `transcript.ts`, applied to every event-derived string in `transcript()`.
4. Sweep: other xterm writers in desktop renderer / `packages/ui`; iOS app.
5. Docs: one sentence in `docs/screens/S04-run.md` (Terminal) and `docs/14-security-and-privacy.md` if it
   has a fitting section.

## Decisions
- **Visible, not silent.** C0 controls (U+0000–U+001F) and DEL become their Unicode *Control Pictures*
  (U+2400–U+241F, U+2421: `␛`, `␍`, `␊`, `␇`, `␈`, `␀`, `␡`): one cell each, inert to xterm (≥ U+00A0 →
  PRINT), and the owner can see an attempt happened. Cost if wrong: cosmetic only.
- **Newlines** (LF, CR, and U+2028/U+2029) become `␊`/`␍`/U+FFFD, never a real line break — an agent string
  can never start a new, unstyled or fake line. Strongest option; multi-line commands stay readable on one
  line with visible separators.
- **Tab** becomes a single space: not an attack on its own, but tab stops can be moved by other sequences
  and a plain space keeps commands readable.
- **C1 controls** (U+0080–U+009F) and **bidi controls** (U+061C, U+200E, U+200F, U+202A–U+202E,
  U+2066–U+2069) become U+FFFD `�` — no Control Picture exists for them. xterm.js has no bidi algorithm, so
  these are invisible there and only useful for spoofing; the terminal is always LTR (S04).
- Exit code is a `number` from the contract (`z.int().nullable()`, `packages/contracts/src/events/run-events.ts`): `String(number)` is safe.

## Done
- `transcript()` moved to `apps/desktop/src/renderer/transcript.ts`; `inertText()` added there and applied
  to `command`, `tool`, `summary` and `message`. `terminal-view.tsx` only imports it.
- Regression tests `apps/desktop/src/renderer/transcript.test.ts` (23): written first; 20 failed against
  the old code (identity `inertText`), all pass with the fix. (The U+2028 case passed vacuously at first
  because the check missed separators; the check was tightened before the fix.)
- Docs: `docs/14-security-and-privacy.md` §2 new threat row; `docs/screens/S04-run.md` built-state sentence.

## Sweep
- No other xterm/`writeln` writer in `apps/desktop/src/renderer` or `packages/ui` (`packages/ui` *Terminal*
  is only the frame). Timeline / error alert render event text as React text nodes (inert; wrapped in
  `<bdi>`, which isolates bidi to the element). Server `projection.ts` stores `activity` text only.
- `apps/ios` does not exist on `main` yet: nothing to check. SwiftUI `Text` renders inertly anyway.

## Review round 1 (PR #45 @00f9404): all four findings fixed here
Shared helpers in `apps/desktop/src/renderer/agent-text.ts`: `inertText` (terminal), `displayText` (page), `fitRow`.
Timeline code moved from `run-view.tsx` to `timeline.tsx` (no `window`/xterm imports, so Node can render it in tests).
Red first: the 16 new or changed unit tests failed against the reviewed behaviour (stubbed `agent-text.ts` that
re-exported the old `inertText`, with `displayText` passing text through unchanged); R4 cases passed (they are guards).

- **R1 (bidi reordering on the page).** `displayText` turns U+202A–U+202E and U+2066–U+2069 into `�` and caps
  combining marks. It is applied to every agent-derived string the page shows: Timeline rows (summary, tool,
  command, path, question, error), error *Details*, Files changed paths, the summary-strip activity, the run
  title, the branch in the Terminal header, and Home's run rows. *Decision:* the page keeps LRM/RLM/ALM,
  ZWNJ and ZWJ. Arabic (and Persian) text needs them, they only place neutral characters, and `<bdi>` keeps
  their effect inside the element. Tradeoff: an agent can still nudge a neutral character's position within
  its own `<bdi>`, but it cannot reorder letters. Cost if wrong: small, and stripping them later is a
  one-line change. The terminal still neutralises all of them. docs/14 row rewritten (no more "React never
  interprets it").
  Tests: `timeline.test.ts` `keeps bidi overrides and isolates out of every Timeline row`, `keeps them out
  of an error's Details`, `keeps the bidi marks, joiners and harakat Arabic needs`, `caps combining marks`.
- **R2 (soft-wrap fake rows).** Two layers: the app writes `NO_WRAP` (DECAWM off, `CSI ? 7 l`) after
  `open()` and after each `reset()`, so xterm.js never carries text onto another row. `transcript(events,
  columns)` also cuts each line to `xterm.cols` cells with `…` (wide characters count two, marks and ZWJ
  count zero), so the owner can see where it was cut; the Timeline keeps the full text. *Decision:*
  whitespace is not collapsed. With wrap off, padding cannot reach another row, and collapsing would change
  how commands read. Cost if wrong: a padded line shows less before the `…`.
  Tests: `cuts a line that would wrap, with an ellipsis…`, `counts wide characters as two cells…`, the
  `soft-wrap fake line` cases. E2E (real Electron + xterm.js): `shows a hostile agent's text inertly: no
  rewritten lines, fake rows, title or reordering` checks the exact rendered rows, the window title and the
  Timeline.
- **R3 (invisible printables).** The terminal turns U+00AD, U+180E, U+200B, U+200C, U+2060–U+2064, U+FEFF
  and tags U+E0000–U+E007F into `�`, and marks past 4 on one character into one `�`. ZWJ stays (emoji).
- **R4.** Explicit cases for SO/SI, VT/FF, 7-bit DCS (ESC P), ESC ( 0, 8-bit DCS/SOS/PM/APC.

## Follow-up proposals
- None outstanding from review round 1.

## Verification
- `pnpm verify` on the merged result (origin/main 0b1df03, already up to date): `Tasks: 49 successful, 49 total`.
  Desktop: `Test Files 25 passed | 1 skipped (26)`, `Tests 200 passed | 11 skipped (211)`;
  `src/renderer/transcript.test.ts (23 tests)` ✓, `e2e/shell.e2e.test.ts (9 tests)` ✓.
- E2E screenshots: the run rewrote 44 JPEGs, but they differ only in the clock and elapsed time (checked
  `s04-run-terminal.en.light`: the transcript is the same). The fixture text has no controls, so the
  terminal screenshot does not change. All restored.

### Round 1 verification
- Merged origin/main a8d0471 (#42); the only conflict-free auto-merge was in docs/14.
- `pnpm verify` on the merge: `Tasks: 49 successful, 49 total`; desktop `Test Files 26 passed | 1 skipped (27)`;
  `transcript.test.ts (43 tests)` ✓, `timeline.test.ts (4 tests)` ✓, `e2e/shell.e2e.test.ts (10 tests)` ✓
  (including the new hostile-agent test).
- The e2e run rewrote screenshot JPEGs again. The fixture lines are short, so nothing is cut and the only
  difference is the clock. All restored.

## Review round 2 (PR #45 @7cca0c3): N1 and N2 fixed here
- **N1:** an agent could get past the mark cap by putting ZWJ or ZWNJ between marks. `capMarks` in
  `agent-text.ts` now counts only `\p{M}` and treats grapheme extenders, ZWJ and emoji modifiers as
  transparent: they neither count nor reset the run. Past the cap, the rest of the stack, joiners included,
  becomes one `�`. Red first: `neutralises combining mark stack split by joiners in every field` and `caps
  combining marks on one character` failed before the change. New test `keeps emoji sequences whole:
  joiners, skin tones, variation selectors and flag tags`. The existing Arabic harakat/ZWNJ tests still pass.
- **N2:** docs/14 and the `displayText` comment now note the residual: the LRM/RLM the page keeps can still
  reverse a run of digits and neutrals inside its `<bdi>`; letters cannot be reordered.
- Round 2 verification: `pnpm verify` → `Tasks: 49 successful, 49 total`; desktop `Test Files 26 passed | 1 skipped (27)`; `transcript.test.ts (45 tests)` ✓, `timeline.test.ts (5 tests)` ✓. origin/main unchanged (a8d0471). Screenshot JPEG rewrites (clock only) restored.

## Review round 3 (coordinator check of 209fe1f): N1 class closed on the page
- On the page, other invisible separators (U+200B, U+2060, U+FEFF, U+00AD, U+180E, LRM) still split a stack
  into groups of four marks; `displayText` keeps those characters, so the 80 marks still stacked. Now only a
  visible base character resets the count: `JOINING` is `\p{Grapheme_Extend}`, `\p{Default_Ignorable_Code_Point}`,
  `\p{Cf}` and `\p{Emoji_Modifier}`. CGJ (U+034F) is a mark, so it counts.
- Red first: `caps combining marks split by an invisible <separator>`, 6 cases, failed before the change (CGJ
  was already capped; its expectation now has its own test). Each case checks `displayText` and `inertText`.
  The emoji and Arabic guards stay green.
- Round 3 verification: `pnpm verify` passed (see PR body for counts); origin/main unchanged (a8d0471); screenshot rewrites (clock only) restored.

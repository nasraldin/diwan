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

## Follow-up proposals
- Consider stripping bidi overrides (U+202A–U+202E) in Timeline text too: `<bdi>` contains them to the
  element but they can still reorder text within it (e.g. `txt.exe` spoofing). Out of scope here.

## Verification
- `pnpm verify` on the merged result (origin/main 0b1df03, already up to date): `Tasks: 49 successful, 49 total`.
  Desktop: `Test Files 25 passed | 1 skipped (26)`, `Tests 200 passed | 11 skipped (211)`;
  `src/renderer/transcript.test.ts (23 tests)` ✓, `e2e/shell.e2e.test.ts (9 tests)` ✓.
- E2E screenshots: the run rewrote 44 JPEGs, but they differ only in the clock and elapsed time (checked
  `s04-run-terminal.en.light`: the transcript is the same). The fixture text has no controls, so the
  terminal screenshot does not change. All restored.

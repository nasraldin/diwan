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
- Exit code is a `number` from the contract (`z.number().int()`): `String(number)` is safe.

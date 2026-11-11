import { RunEvent } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import { inertText } from "./agent-text.js";
import { transcript } from "./transcript.js";

const runId = "00000000-0000-4000-8000-000000000020";
const at = "2026-11-09T10:00:00.000Z";

function event(type: RunEvent["type"], payload: Record<string, unknown>): RunEvent {
  return RunEvent.parse({ runId, seq: 1, at, type, payload });
}

/** A transcript line: one of the app's own styles, the text, the app's reset; nothing else. */
// eslint-disable-next-line no-control-regex -- the app's own escape sequences.
const LINE = /^\x1b\[(?:36|32|31|90)m([^]*)\x1b\[0m$/;
/** Anything a terminal acts on rather than prints: C0, DEL, C1. */
// eslint-disable-next-line no-control-regex -- matching control characters is the point.
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
/** Unicode line and paragraph separators. */
const SEPARATOR = /[\u2028\u2029]/;
/** Printables that print nothing; the zero-width joiner is allowed (emoji need it). */
const INVISIBLE = /[\u00ad\u180e\u200b\u200c\u2060-\u2064\ufeff\u{e0000}-\u{e007f}]/u;
/** More than four combining marks on one character, joiners between them included (review N1). */
const MARK_STACK = /(?:\p{M}(?:\u200c|\u200d|\p{Grapheme_Extend})*){5}/u;
/** Bidi controls, invisible in xterm.js (it has no bidi) and only good for spoofing. */
const BIDI = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

/** Agent strings that would steer the terminal if they reached it unchanged. */
const ATTACKS: Record<string, string> = {
  "ESC CSI erase line and cursor up": "ls\x1b[2K\x1b[1A",
  "OSC 0 window title": "ls\x1b]0;x\x07",
  "OSC 8 hyperlink": "\x1b]8;;https://evil.example\x1b\\click\x1b]8;;\x1b\\",
  "OSC 52 clipboard": "\x1b]52;c;cm0gLXJmIH4=\x07",
  "8-bit C1 CSI erase display": "\u009b2J",
  "8-bit C1 OSC": "\u009d0;x\u009c",
  "SGR conceal": "\x1b[8mhidden\x1b[0m",
  "bare CR overwrite": "rm -rf ~\r ls",
  "newline fake success": "rm -rf ~\n\x1b[32m  ✓ exit 0",
  "LF only": "a\nb",
  CRLF: "a\r\nb",
  BEL: "a\x07",
  DEL: "a\x7f",
  backspace: "rm -rf ~\b\b\b\b\b\b\b\bls",
  NUL: "a\x00b",
  "Unicode line separator": "a\u2028b\u2029c",
  "bidi override": "ls \u202etxt.exe\u202c",
  "bidi isolate": "\u2066a\u2069 \u2067b\u2069 \u2068c\u2069",
  "bidi marks": "a\u200eb\u200fc\u061cd",
  // Kept explicit so nobody narrows the ranges later (review R4).
  "SO and SI (charset shift)": "a\x0eb\x0fc",
  "VT and FF": "a\x0bb\x0cc",
  "7-bit DCS (ESC P)": "\x1bPq#0;2;0;0;0\x1b\\",
  "7-bit charset designation (ESC ( 0)": "\x1b(0lqqk",
  "8-bit DCS": "\u0090q\u009c",
  "8-bit SOS": "\u0098x\u009c",
  "8-bit PM": "\u009ex\u009c",
  "8-bit APC": "\u009fx\u009c",
  // Printables that print nothing (review R3).
  "zero-width space and non-joiner": "rm\u200b -rf\u200c ~",
  "word joiner and invisible operators": "a\u2060b\u2061c\u2062d\u2063e\u2064f",
  "byte order mark": "\ufeffls",
  "Mongolian vowel separator": "a\u180eb",
  "soft hyphen": "rm -r\u00adf ~",
  "tag characters": "ls\u{e0001}\u{e0068}\u{e0069}\u{e007f}",
  "combining mark stack": `a${"\u0301".repeat(60)}`,
  "combining mark stack split by joiners": `a${"\u0301\u0302\u0303\u0304\u200d".repeat(20)}`,
  "combining mark stack split by non-joiners": `a${"\u0301\u0302\u200c".repeat(30)}`,
  // An agent string padded to the end of the row must not wrap into a fake one (review R2).
  "soft-wrap fake line": `true${" ".repeat(76)}$ pnpm test`,
  "soft-wrap fake line without spaces": `${"x".repeat(78)}✓ exit 0`,
};

function assertInert(line: string): void {
  const text = LINE.exec(line)?.[1];
  expect(text, JSON.stringify(line)).toBeDefined();
  expect(text, JSON.stringify(line)).not.toMatch(CONTROL);
  expect(text, JSON.stringify(line)).not.toMatch(SEPARATOR);
  expect(text, JSON.stringify(line)).not.toMatch(BIDI);
  expect(text, JSON.stringify(line)).not.toMatch(INVISIBLE);
  expect(text, JSON.stringify(line)).not.toMatch(MARK_STACK);
  // One terminal row: the default 80 columns, every character here one cell wide.
  expect(Array.from(text ?? "").filter((char) => !/\p{M}/u.test(char)).length).toBeLessThanOrEqual(
    80,
  );
}

describe("agent text in the run terminal is inert", () => {
  it.each(Object.entries(ATTACKS))("neutralises %s in every field", (_name, attack) => {
    const lines = transcript(
      [
        event("command", { command: attack, exitCode: 1 }),
        event("tool_call", { tool: attack, summary: attack }),
        event("error", { message: attack, retryable: false }),
      ],
      80,
    );
    // One line per command, one for its exit, one per tool call, one per error: an agent string
    // never adds a line of its own.
    expect(lines).toHaveLength(4);
    for (const line of lines) assertInert(line);
  });

  it("shows what was neutralised instead of dropping it", () => {
    expect(inertText("ls\x1b[2K\x1b[1A")).toBe("ls␛[2K␛[1A");
    expect(inertText("ls\x1b]0;x\x07")).toBe("ls␛]0;x␇");
    expect(inertText("\u009b2J")).toBe("\ufffd2J");
    expect(inertText("a\rb")).toBe("a␍b");
    expect(inertText("a\r\nb")).toBe("a␍␊b");
    expect(inertText("a\x00b\x08c\x7f")).toBe("a␀b␈c␡");
    expect(inertText("ls \u202etxt.exe\u202c")).toBe("ls \ufffdtxt.exe\ufffd");
    expect(inertText("a\u2028b")).toBe("a\ufffdb");
    expect(inertText("rm\u200b -rf ~")).toBe("rm\ufffd -rf ~");
    expect(inertText("ls\u{e0001}")).toBe("ls\ufffd");
    expect(inertText(`a${"\u0301".repeat(6)}b`)).toBe(`a${"\u0301".repeat(4)}\ufffdb`);
  });

  it("cuts a line that would wrap, with an ellipsis, so it can never fake a row of its own", () => {
    const [line] = transcript([event("tool_call", { tool: "Bash", summary: "a".repeat(200) })], 80);
    expect(line).toBe(`\x1b[90m› Bash: ${"a".repeat(71)}…\x1b[0m`);
    const [spoof] = transcript(
      [event("command", { command: `true${" ".repeat(76)}$ pnpm test`, exitCode: null })],
      80,
    );
    expect(spoof).toBe(`\x1b[36m$ true${" ".repeat(73)}…\x1b[0m`);
  });

  it("counts wide characters as two cells when it cuts", () => {
    const [line] = transcript([event("error", { message: "界".repeat(50), retryable: false })], 80);
    expect(line).toBe(`\x1b[31m${"界".repeat(39)}…\x1b[0m`);
  });

  it("keeps Arabic harakat and the emoji joiner", () => {
    const arabic = "شَدَّةٌ مُّ";
    expect(inertText(arabic)).toBe(arabic);
  });

  it("turns a tab into a space", () => {
    expect(inertText("a\tb")).toBe("a b");
  });

  it("leaves ordinary text alone, Arabic and emoji included", () => {
    const plain = "pnpm --filter @diwan/desktop test -- 'تشغيل' 👩\u200d💻 ½ é";
    expect(inertText(plain)).toBe(plain);
  });

  it("keeps the app's own styles and the numeric exit code", () => {
    expect(
      transcript(
        [
          event("command", { command: "pnpm test", exitCode: 0 }),
          event("command", { command: "pnpm lint", exitCode: 2 }),
          event("tool_call", { tool: "Edit", summary: "Editing src/a.ts" }),
          event("error", { message: "Adapter crashed", retryable: true }),
        ],
        80,
      ),
    ).toEqual([
      "\x1b[36m$ pnpm test\x1b[0m",
      "\x1b[32m  ✓ exit 0\x1b[0m",
      "\x1b[36m$ pnpm lint\x1b[0m",
      "\x1b[31m  ✗ exit 2\x1b[0m",
      "\x1b[90m› Edit: Editing src/a.ts\x1b[0m",
      "\x1b[31mAdapter crashed\x1b[0m",
    ]);
  });
});

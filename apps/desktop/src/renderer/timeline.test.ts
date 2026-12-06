import { RunEvent } from "@diwan/contracts";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { displayText, inertText } from "./agent-text.js";
import { RunErrorText, timelineOf } from "./timeline.js";

const runId = "00000000-0000-4000-8000-000000000020";
const at = "2026-11-09T10:00:00.000Z";

function event(seq: number, type: RunEvent["type"], payload: Record<string, unknown>): RunEvent {
  return RunEvent.parse({ runId, seq, at, type, payload });
}

/** The tests' translate: the key itself, so only agent text can carry the characters. */
const t = (key: string) => key;

/** Bidi embeddings, overrides and isolates: they reorder text even inside a <bdi>. */
const REORDERING = /[\u202a-\u202e\u2066-\u2069]/;
const RLO = "\u202e";
const ATTACK = `cat notes${RLO}txt.exe\u202c \u2066x\u2069`;

describe("agent text on the run page cannot reorder itself (review R1)", () => {
  it("keeps bidi overrides and isolates out of every Timeline row", () => {
    const rows = timelineOf(
      [
        event(1, "activity", { summary: ATTACK }),
        event(2, "tool_call", { tool: ATTACK, summary: ATTACK }),
        event(3, "command", { command: ATTACK, exitCode: 0 }),
        event(4, "file_changed", { path: ATTACK, change: "modified", previousPath: null }),
        event(5, "question", { questionId: "00000000-0000-4000-8000-000000000070", text: ATTACK }),
        event(6, "error", { message: ATTACK, retryable: false }),
      ],
      t,
      "en",
    );
    expect(rows).toHaveLength(6);
    const html = renderToStaticMarkup(
      createElement(
        Fragment,
        null,
        rows.map((row) => createElement("p", { key: row.key }, row.title, row.detail)),
      ),
    );
    expect(html).not.toMatch(REORDERING);
    // What was there stays visible, in order.
    expect(html).toContain("cat notes\ufffdtxt.exe\ufffd \ufffdx\ufffd");
  });

  it("keeps them out of an error's Details", () => {
    const html = renderToStaticMarkup(
      createElement(RunErrorText, {
        payload: { message: ATTACK, retryable: false, code: null },
        t,
      }),
    );
    expect(html).not.toMatch(REORDERING);
  });
});

describe("displayText", () => {
  it("keeps the bidi marks, joiners and harakat Arabic needs", () => {
    const arabic = "تشغيل \u200fCI\u200f، شَدَّةٌ، می\u200cخواهم \u061c1 👩\u200d💻";
    expect(displayText(arabic)).toBe(arabic);
  });

  it("caps combining marks on one character", () => {
    expect(displayText(`a${"\u0301".repeat(9)}`)).toBe(`a${"\u0301".repeat(4)}\ufffd`); // Joiners between the marks do not reset the count (review N1).
    expect(displayText(`a${"\u0301\u200d".repeat(20)}b`)).toBe(
      `a${"\u0301\u200d".repeat(4)}\ufffdb`,
    );
    expect(displayText(`a${"\u0301\u200c".repeat(20)}`)).toBe(`a${"\u0301\u200c".repeat(4)}\ufffd`);
  });

  it.each([
    ["zero-width space", "\u200b"],
    ["word joiner", "\u2060"],
    ["byte order mark", "\ufeff"],
    ["soft hyphen", "\u00ad"],
    ["Mongolian vowel separator", "\u180e"],
    ["left-to-right mark", "\u200e"],
  ])("caps combining marks split by an invisible %s", (_name, separator) => {
    const marks = "\u0301\u0302\u0303\u0304";
    const capped = displayText(`a${(marks + separator).repeat(20)}b`);
    expect(capped).toBe(`a${marks}${separator}\ufffdb`);
    expect(inertText(`a${(marks + separator).repeat(20)}`)).not.toMatch(
      /(?:\p{M}[^\p{L}\p{N}\p{P}\p{S}\p{Zs}\ufffd]*){5}/u,
    );
  });

  it("counts a combining grapheme joiner as a mark", () => {
    expect(displayText(`a${"\u0301\u034f".repeat(20)}b`)).toBe(
      `a${"\u0301\u034f".repeat(2)}\ufffdb`,
    );
  });

  it("keeps emoji sequences whole: joiners, skin tones, variation selectors and flag tags", () => {
    const emoji =
      "👩🏽\u200d💻 👁\ufe0f\u200d🗨\ufe0f 👨\u200d👩\u200d👧\u200d👦 🏴\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}";
    expect(displayText(emoji)).toBe(emoji);
  });
});

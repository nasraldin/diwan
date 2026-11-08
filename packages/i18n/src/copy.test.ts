import { describe, expect, it } from "vitest";

import { type MessageKey, catalogs } from "./catalogs.js";
import { parse } from "./icu.test-helper.js";

/**
 * The checks from docs/19 §6 that a machine can make. They do not replace reading each
 * string aloud in both languages.
 */
const keys = Object.keys(catalogs.en) as MessageKey[];
const text = (locale: "en" | "ar", key: MessageKey): string => parse(locale, key).literals.join("");

/** Latin allowed inside Arabic (docs/19 §4): product names, platforms, code and examples of input. */
const allowedLatin = new Set([
  "Telegram",
  "WhatsApp",
  "GitHub",
  "GitLab",
  "argon2id",
  // docs/19 §4: platform names stay Latin ("جهاز Mac هذا").
  "Mac",
  "camelCase",
  "notifications.quietHours",
  "Asia/Dubai",
  "AJR",
  "AJR-142",
  "http://",
  "https://",
  "m",
  "h",
  "d",
  "30m",
  "a–f",
  "3f9a2c1",
  "ABCDE-FGHJK",
  "ABCD-EFGH-JKMN",
]);

const LRI = "\u2066";
const FSI = "\u2068";
const PDI = "\u2069";

/**
 * A placeholder whose value may be Latin or Arabic (a device name) is wrapped in a first-strong
 * isolate, U+2068 {name} U+2069, written straight around the ICU argument.
 */
const ISOLATED_PLACEHOLDER = /\u2068\{[A-Za-z]+\}\u2069/g;

/**
 * Latin, code or symbol runs in an Arabic string that are not wrapped in a left-to-right
 * isolate (U+2066 … U+2069). Without the isolate the bidi algorithm reorders them: `<50`
 * shows as `50<`, `09:30` can split around Arabic text. Plain numbers (24, 7) and sentence
 * punctuation need no isolate.
 */
export function unisolatedRuns(arabic: string): string[] {
  const outside = arabic.replaceAll(/\u2066[^\u2066\u2069]*\u2069/g, " ");
  const runs = outside.match(/[^\s\u0600-\u06FF«»()]+/g) ?? [];
  return runs.filter((run) => !/^[0-9]*[.…]*$/.test(run));
}

describe("unisolatedRuns", () => {
  it.each([
    "مثل <50.",
    "مثل 09:30.",
    "من Telegram",
    "بالحروف a–f",
    "الأرقام 0–9",
    "أوله https://",
    "مثل \u2066AJR\u2069 أو AJR-142.",
  ])("finds the bare run in %s", (arabic) => {
    expect(unisolatedRuns(arabic)).not.toEqual([]);
  });

  it.each([
    "مثل \u2066<50\u2069.",
    "بنظام 24 ساعة، مثل \u206609:30\u2069.",
    "من \u2066Telegram\u2069 أو \u2066WhatsApp\u2069",
    "(\u2066<\u2069 أو \u2066>=\u2069)، مثل \u2066<50\u2069.",
    "جارٍ التحقّق من الاتصال…",
    "3 مشاريع",
  ])("accepts %s", (arabic) => {
    expect(unisolatedRuns(arabic)).toEqual([]);
  });
});

describe("Arabic copy (docs/19 §4)", () => {
  describe.each(keys)("%s", (key) => {
    const raw = catalogs.ar[key];
    // The literals of `من ⁨{device}⁩` join to `من ⁨⁩`; drop the empty first-strong isolate.
    const ar = text("ar", key).replaceAll(`${FSI}${PDI}`, "");

    it("uses U+2068 only straight around a {placeholder}", () => {
      const placed = raw.match(ISOLATED_PLACEHOLDER)?.length ?? 0;
      expect(raw.split(FSI).length - 1, "every U+2068 wraps a {placeholder}").toBe(placed);
      expect(ar).not.toContain(FSI);
    });

    it("wraps every Latin, code or symbol run in U+2066 … U+2069", () => {
      expect(unisolatedRuns(ar)).toEqual([]);
    });

    it("uses well-formed isolates, each holding left-to-right text", () => {
      const isolates = ar.match(/\u2066[^\u2066\u2069]*\u2069/g) ?? [];
      expect(ar.split(LRI).length - 1, "one U+2066 per isolate").toBe(isolates.length);
      expect(ar.split(PDI).length - 1, "one U+2069 per isolate").toBe(isolates.length);
      for (const isolate of isolates) {
        expect(isolate.slice(1, -1).trim(), isolate).not.toBe("");
        expect(isolate, isolate).not.toMatch(/[\u0600-\u06FF]/);
      }
    });

    it("never joins an Arabic letter to an isolate", () => {
      expect(ar).not.toMatch(/[\u0621-\u064A]\u2066/);
      expect(ar).not.toMatch(/\u2069[\u0621-\u064A]/);
    });

    it("has no Latin beyond the allowed names", () => {
      const latin = (ar.match(/[0-9]*[A-Za-z][\w./:–-]*/g) ?? []).map((word) =>
        word.replace(/[.:]+$/, ""),
      );
      for (const word of latin) expect(allowedLatin, `“${word}”`).toContain(word);
    });

    it("never joins an Arabic letter to a Latin word", () => {
      expect(ar).not.toMatch(/[\u0600-\u06FF][A-Za-z]/);
      expect(ar).not.toMatch(/[A-Za-z][\u0600-\u06FF]/);
    });

    it("uses «» and Arabic punctuation, never English quotes or commas", () => {
      expect(ar).not.toMatch(/["“”]/);
      expect(ar).not.toMatch(/[\u0600-\u06FF],/);
      expect(ar).not.toMatch(/[\u0600-\u06FF]\?/);
    });

    it("uses Western digits", () => {
      expect(ar).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9]/);
    });

    it("avoids the calques in docs/19 §4", () => {
      expect(ar).not.toMatch(/(^|\s)قم\s?ب/);
      expect(ar).not.toMatch(/(^|\s)يتم(ّ)?\s/);
      expect(ar).not.toMatch(/الالتزام|كخيار|بدل\s/);
    });
  });
});

describe("English copy (docs/19 §3)", () => {
  describe.each(keys)("%s", (key) => {
    const en = text("en", key);

    it("uses curly quotes and apostrophes", () => {
      expect(en).not.toMatch(/['"]/);
    });

    it("avoids the words docs/19 lists", () => {
      expect(en).not.toMatch(
        /\b(invalid|oops|successfully|seamlessly|simply|utili[sz]e|leverage|functionality|kindly|in order to|please note|error occurred)\b/i,
      );
    });

    it("is British English", () => {
      expect(en).not.toMatch(/\b(color|customize|canceled|organize|behavior)\b/i);
    });
  });
});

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
]);

describe("Arabic copy (docs/19 §4)", () => {
  describe.each(keys)("%s", (key) => {
    const ar = text("ar", key);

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

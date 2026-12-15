import { describe, expect, it } from "vitest";

import { type MessageKey, catalogs } from "./catalogs.js";
import { parseMessage, renderVariant } from "./icu.js";

/**
 * The checks from docs/19 §6 that a machine can make. They do not replace reading each
 * string aloud in both languages.
 */
const keys = Object.keys(catalogs.en) as MessageKey[];
/** Every form of the message as plain text: placeholders left out, `#` as a digit. */
const text = (locale: "en" | "ar", key: MessageKey): string =>
  parseMessage(catalogs[locale][key])
    .variants.map((variant) => renderVariant(variant, { argument: () => "", pound: () => "1" }))
    .join("\n");

/** Latin allowed inside Arabic (docs/19 §4): product names, platforms, code and examples of input. */
const allowedLatin = new Set([
  "Telegram",
  "WhatsApp",
  "Git",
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
  // docs/19 §4: Apple feature names stay Latin.
  "Touch",
  "ID",
  // The version in the brand screens' footer.
  "v0.1",
  // docs/19 §4: product and platform names, the default branch and a file type (S12 first run).
  "iPad",
  "iPhone",
  "Tailscale",
  "Secure",
  "Enclave",
  "main",
  "CI",
  "txt",
]);

// Only the site catalogs mention these agent, installer and processor names.
const siteLatin = new Set([
  ...allowedLatin,
  "Claude",
  "Code",
  "Codex",
  // Desktop platforms, package formats and processor names on the downloads page.
  "Apple",
  "silicon",
  "macOS",
  "Windows",
  "x64",
  "Arm64",
  "Arm",
  "Debian",
  "Ubuntu",
  "AppImage",
]);

const LRI = "\u2066";
const FSI = "\u2068";
const PDI = "\u2069";

/**
 * A placeholder whose value may be Latin or Arabic (a device name) is wrapped in a first-strong
 * isolate, U+2068 {name} U+2069, written straight around the ICU argument.
 */
const ISOLATED_PLACEHOLDER = /\u2068\{[A-Za-z]+\}\u2069/g;

// Latin, code and symbol runs left outside U+2066 … U+2069 are found by validateCatalog
// (`unisolatedRun`, docs/21 §5), which catalogs.test.ts runs on both built-in catalogs.
describe("Arabic copy (docs/19 §4)", () => {
  describe.each(keys)("%s", (key) => {
    const raw = catalogs.ar[key];
    // The literals of `من \u2068{device}\u2069` join to `من \u2068\u2069`; drop the empty first-strong isolate.
    const ar = text("ar", key).replaceAll(`${FSI}${PDI}`, "");

    it("uses U+2068 only straight around a {placeholder}", () => {
      const placed = raw.match(ISOLATED_PLACEHOLDER)?.length ?? 0;
      expect(raw.split(FSI).length - 1, "every U+2068 wraps a {placeholder}").toBe(placed);
      expect(ar).not.toContain(FSI);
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
      const names = key.startsWith("site.") ? siteLatin : allowedLatin;
      for (const word of latin) expect(names, `“${word}”`).toContain(word);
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
      expect(ar).not.toMatch(/الالتزام|كخيار|بدل\s|الشحن|يحتاجني/);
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
        /\b(invalid|oops|successfully|seamlessly|simply|powerful|utili[sz]e|leverage|functionality|kindly|in order to|please note|error occurred)\b/i,
      );
    });

    it("is not one of the button labels docs/19 §3 rules out", () => {
      expect(en.trim()).not.toMatch(/^(ok|okay|submit|yes)$/i);
      expect(en).not.toMatch(/\bclick here\b/i);
    });

    it("is British English", () => {
      expect(en).not.toMatch(/\b(color|customize|canceled|organize|behavior)\b/i);
    });
  });
});

import { describe, expect, it } from "vitest";

import { type Locale, catalogs, isMessageKey, locales } from "./catalogs.js";
import { type CatalogContext, catalogContext } from "./context.js";
import { MAX_VARIANTS, parseMessage } from "./icu.js";
import {
  type CatalogReport,
  MAX_MESSAGE_LENGTH,
  MAX_PACK_BYTES,
  type Messages,
  type ValidateCatalogOptions,
  catalogErrorCodes,
  canonicalTag,
  catalogWarningCodes,
  textDirection,
  unisolatedRuns,
  validateCatalog,
} from "./validate.js";

const LRI = "\u2066";
const FSI = "\u2068";
const PDI = "\u2069";

const en = catalogs.en as Messages;
const ar = catalogs.ar as Messages;
const fromEnglish: ValidateCatalogOptions = { base: { tag: "en", messages: en } };

/** Validates one message as custom text or a pack entry. */
const check = (
  tag: string,
  key: string,
  text: string,
  options: Partial<ValidateCatalogOptions> = {},
): CatalogReport => validateCatalog(tag, { [key]: text }, { ...fromEnglish, ...options });

const codes = (report: CatalogReport): { errors: string[]; warnings: string[] } => ({
  errors: report.errors.map((issue) => issue.code),
  warnings: report.warnings.map((issue) => issue.code),
});

describe("built-in catalogs (docs/21 §5)", () => {
  it("English passes with no errors and no warnings", () => {
    expect(validateCatalog("en", en, fromEnglish)).toEqual({ errors: [], warnings: [] });
  });

  it("Arabic passes with no errors and no warnings", () => {
    expect(validateCatalog("ar", ar, fromEnglish)).toEqual({ errors: [], warnings: [] });
  });

  it("English also passes against Arabic as its source", () => {
    expect(validateCatalog("en", en, { base: { tag: "ar", messages: ar } }).errors).toEqual([]);
  });
});

describe("issues", () => {
  it("each reason is a catalog key, textCheck.<code>, with text in both languages", () => {
    for (const code of [...catalogErrorCodes, ...catalogWarningCodes]) {
      const key = `textCheck.${code}`;
      expect(isMessageKey(key), key).toBe(true);
      for (const locale of locales)
        expect((catalogs[locale] as Messages)[key], `${locale} ${key}`).toBeTruthy();
    }
  });

  it("carry the key, the code, the reason and the parameters for the reason", () => {
    expect(check("ar", "count.task", "{count, plural, other {# مهمة}}").errors[0]).toEqual({
      key: "count.task",
      code: "formMissing",
      reason: "textCheck.formMissing",
      params: { form: "zero", argument: "{count}" },
    });
  });

  it.each(["AR", "Ar", "aR"])(
    "reads the tag %s as ar: BCP 47 tags ignore case (RFC 5646 §2.1.1)",
    (tag) => {
      const deny = { "approval.deny": "موافقة" };
      expect(validateCatalog(tag, deny, fromEnglish)).toEqual(
        validateCatalog("ar", deny, fromEnglish),
      );
      expect(codes(validateCatalog(tag, deny, fromEnglish)).errors).toEqual([
        "protectedDuplicate",
        "protectedDuplicate",
      ]);
      // The built-in Arabic glossary and its forms are found too.
      expect(check(tag, "notificationAction.openDevices", "عرض الأجهزة المتصلة").warnings).toEqual(
        [],
      );
    },
  );

  it("reads the base tag without case: EN custom text in en is not “same as source”", () => {
    const report = validateCatalog(
      "en",
      { "nav.home": "Home" },
      {
        base: { tag: "EN", messages: en },
      },
    );
    expect(report.warnings).toEqual([]);
  });

  it("a regional tag such as AR-eg is a pack (ar-EG), not the built-in Arabic", () => {
    // Canonical case, Arabic plural rules and direction, but no built-in Arabic text under it:
    // labels it doesn't have fall back to its base.
    const report = validateCatalog(
      "AR-eg",
      { "count.task": "{count, plural, one {مهمة} other {# مهام}}" },
      fromEnglish,
    );
    expect(report.errors.map((issue) => issue.params?.["form"])).toEqual([
      "zero",
      "two",
      "few",
      "many",
    ]);
    expect(codes(validateCatalog("AR-eg", { "nav.home": "Home" }, fromEnglish)).warnings).toContain(
      "unisolatedRun",
    );
  });

  it("canonicalTag fixes case and rejects what isn't a tag", () => {
    expect(canonicalTag("AR")).toBe("ar");
    expect(canonicalTag("AR-eg")).toBe("ar-EG");
    expect(canonicalTag("pt-br")).toBe("pt-BR");
    expect(() => canonicalTag("not a tag")).toThrow(RangeError);
  });

  it("throws on a tag that is not BCP 47", () => {
    expect(() => validateCatalog("not a tag", {}, fromEnglish)).toThrow(RangeError);
  });
});

describe("errors (block publish and import)", () => {
  it("unknownKey: a key the source does not have", () => {
    expect(codes(check("fr", "nav.nowhere", "Nulle part")).errors).toEqual(["unknownKey"]);
  });

  it.each([
    ["an unclosed brace", "{count, plural, one {# tâche} other {# tâches}"],
    ["a misspelt keyword", "{count, plurl, one {# tâche} other {# tâches}}"],
    ["a duplicate form", "{count, plural, one {a} one {b} other {c}}"],
    ["a decimal exact value", "{count, plural, =1.5 {a} one {b} other {c}}"],
  ])("invalidIcu: %s", (_label, text) => {
    const report = check("fr", "count.task", text);
    expect(codes(report).errors).toEqual(["invalidIcu"]);
    expect(report.errors[0]?.params).toHaveProperty("position");
  });

  it.each([
    ["a number format", "{count, number} tâches", "number"],
    ["a date", "Le {count, date, short}", "date"],
    ["a time", "À {count, time}", "time"],
    ["an ordinal", "{count, selectordinal, one {#re} other {#e}}", "selectordinal"],
    ["an offset", "{count, plural, offset:1 one {a} many {b} other {c}}", "offset"],
    [
      "a word that is not a CLDR category",
      "{count, plural, one {a} lots {b} many {c} other {d}}",
      "pluralSelector",
    ],
    [
      "a negative exact value",
      "{count, plural, =-1 {a} one {b} many {c} other {d}}",
      "pluralSelector",
    ],
    [
      "an exact value with a leading zero",
      "{count, plural, =01 {a} one {b} many {c} other {d}}",
      "pluralSelector",
    ],
    [
      "an exact value with a plus sign",
      "{count, plural, =+1 {a} one {b} many {c} other {d}}",
      "pluralSelector",
    ],
    [
      "offset:0, which parses like no offset",
      "{count, plural, offset:0 one {a} many {b} other {c}}",
      "offset",
    ],
  ])("unsupportedIcu: %s", (_label, text, feature) => {
    const report = check("fr", "count.task", text);
    expect(codes(report).errors).toEqual(["unsupportedIcu"]);
    expect(report.errors[0]?.params).toEqual({ features: feature });
  });

  it("unsupportedIcu: more combinations of forms than every client formats cheaply", () => {
    // Two-form selects in a row multiply: 2^10 = 1024 combinations is the limit, 2^11 is over.
    const selects = (count: number): string =>
      Array.from({ length: count }, (_, n) => `{s${String(n)}, select, a {x} other {y}}`).join(" ");
    expect(parseMessage(selects(10)).variants).toHaveLength(MAX_VARIANTS);
    expect(parseMessage(selects(11)).unsupported).toEqual(["tooManyVariants"]);
    expect(
      codes(
        check("fr", "nav.home", selects(11), {
          base: { tag: "en", messages: { ...en, "nav.home": selects(11) } },
        }),
      ).errors,
    ).toEqual(["unsupportedIcu"]);
  });

  it("accepts the subset: arguments, cardinal plural with categories and =N, select, #", () => {
    const text =
      "{count, plural, =0 {Aucune tâche} one {# tâche pour {name}} many {# tâches} other {{kind, select, bug {# bogues} other {# tâches}}}}";
    const report = validateCatalog(
      "fr",
      { "count.task": text },
      { base: { tag: "en", messages: { ...en, "count.task": "{count} {name} {kind}" } } },
    );
    expect(report.errors).toEqual([]);
  });

  it("argumentMissing: a placeholder of the source is not used", () => {
    const report = check("fr", "notification.auth.new_device.title", "Nouvelle connexion");
    expect(report.errors).toEqual([
      {
        key: "notification.auth.new_device.title",
        code: "argumentMissing",
        reason: "textCheck.argumentMissing",
        params: { argument: "{device}" },
      },
    ]);
  });

  it("argumentUnknown: a misspelt placeholder", () => {
    const report = check(
      "fr",
      "notification.auth.new_device.title",
      "Nouvelle connexion sur {devise}",
    );
    expect(codes(report).errors).toEqual(["argumentMissing", "argumentUnknown"]);
    expect(report.errors[1]?.params).toEqual({ argument: "{devise}" });
  });

  it("formMissing: a plural lacks a category Intl.PluralRules requires", () => {
    // Arabic needs zero, one, two, few, many and other; `=0` does not stand in for `zero`.
    const report = check(
      "ar",
      "count.task",
      "{count, plural, =0 {لا مهام} one {مهمة واحدة} other {# مهمة}}",
    );
    expect(report.errors.map((issue) => issue.params?.["form"])).toEqual([
      "zero",
      "two",
      "few",
      "many",
    ]);
  });

  it("formMissing: a plural or a select lacks other", () => {
    expect(check("en", "count.task", "{count, plural, one {# task}}").errors[0]?.params).toEqual({
      form: "other",
      argument: "{count}",
    });
    const select = check("fr", "nav.home", "{x, select, a {Accueil}}", {
      base: { tag: "en", messages: { ...en, "nav.home": "{x}" } },
    });
    expect(select.errors.map((issue) => [issue.code, issue.params?.["form"]])).toEqual([
      ["formMissing", "other"],
    ]);
  });

  it("formMissing follows the language: French needs many, Japanese only other", () => {
    expect(
      check("fr", "count.task", "{count, plural, one {# tâche} other {# tâches}}").errors[0]
        ?.params,
    ).toEqual({
      form: "many",
      argument: "{count}",
    });
    expect(check("ja", "count.task", "{count, plural, other {#件のタスク}}").errors).toEqual([]);
  });

  it.each(["<b>Tâche</b>", "Tâche</a>", "Tâche <!-- note -->", "<script>x</script>", "<é>"])(
    "markup: %s",
    (text) => {
      expect(codes(check("fr", "nav.home", text)).errors).toEqual(["markup"]);
    },
  );

  it.each(["moins de <50", "<= 3", "< 10", "a <=b", "x<3"])("not markup: %s", (text) => {
    expect(codes(check("fr", "nav.home", text)).errors).toEqual([]);
  });

  it.each(["202A", "202B", "202C", "202D", "202E"])("bidiOverride: U+%s", (hex) => {
    const char = String.fromCodePoint(Number.parseInt(hex, 16));
    expect(codes(check("fr", "nav.home", `Acc${char}ueil`)).errors).toEqual(["bidiOverride"]);
  });

  it("allows ZWNJ and ZWJ (Persian needs them) and balanced isolates", () => {
    expect(check("fa", "nav.home", "می\u200Cخواهم").errors).toEqual([]);
    expect(check("fa", "nav.home", "a\u200Db").errors).toEqual([]);
    expect(
      check("fa", "nav.home", `خانه ${LRI}Home${PDI} ${FSI}x${LRI}y${PDI}${PDI}`).errors,
    ).toEqual([]);
  });

  it.each([
    ["an opener with no close", `${LRI}Home`],
    ["a close with no opener", `Home${PDI}`],
    ["closed before opened", `${PDI}Home${LRI}`],
    [
      "unbalanced in one plural form only",
      `{count, plural, one {${LRI}#} many {#} other {#${PDI}}}`,
    ],
  ])("isolateUnbalanced: %s", (_label, text) => {
    const key = text.includes("plural") ? "count.task" : "nav.home";
    expect(codes(check("fr", key, text)).errors).toContain("isolateUnbalanced");
  });

  it.each([
    ["nothing", ""],
    ["spaces", "   "],
    ["only invisible marks", `${LRI}${PDI}`],
    ["an empty plural form", "{count, plural, one {} many {#} other {# tâches}}"],
  ])("empty: %s", (_label, text) => {
    const key = text.includes("plural") ? "count.task" : "nav.home";
    expect(codes(check("fr", key, text)).errors).toContain("empty");
  });

  it("a placeholder alone is not empty", () => {
    expect(check("fr", "notification.auth.new_device.title", "{device}").errors).toEqual([]);
  });

  it("tooLong: more than 1,000 characters", () => {
    expect(check("fr", "nav.home", "é".repeat(MAX_MESSAGE_LENGTH)).errors).toEqual([]);
    expect(check("fr", "nav.home", "é".repeat(MAX_MESSAGE_LENGTH + 1)).errors).toEqual([
      { key: "nav.home", code: "tooLong", reason: "textCheck.tooLong", params: { max: 1000 } },
    ]);
  });

  it("packTooLarge: the whole pack over 2 MB", () => {
    // 1,100 messages of 999 “é” (2 bytes each in UTF-8) are about 2.2 MB.
    const big = Object.fromEntries(
      Array.from({ length: 1100 }, (_, n) => [`x.${String(n)}`, "é".repeat(999)]),
    );
    expect(new TextEncoder().encode(JSON.stringify(big)).length).toBeGreaterThan(MAX_PACK_BYTES);
    const report = validateCatalog("fr", big, fromEnglish);
    expect(report.errors.filter((issue) => issue.code === "packTooLarge")).toEqual([
      expect.objectContaining({
        key: null,
        code: "packTooLarge",
        reason: "textCheck.packTooLarge",
      }),
    ]);
    expect(codes(validateCatalog("fr", { "nav.home": "Accueil" }, fromEnglish)).errors).toEqual([]);
  });

  describe("protected keys (docs/21 §9)", () => {
    it("protectedEmpty: a safety label is empty", () => {
      expect(codes(check("fr", "approval.deny", " ")).errors).toEqual(["protectedEmpty"]);
    });

    it("protectedDuplicate: Deny reads the same as Approve", () => {
      const report = check("en", "approval.deny", "Approve", {
        base: { tag: "en", messages: en },
        resolved: en,
      });
      expect(report.errors).toEqual([
        {
          key: "approval.approve",
          code: "protectedDuplicate",
          reason: "textCheck.protectedDuplicate",
          params: { other: "approval.deny" },
        },
        {
          key: "approval.deny",
          code: "protectedDuplicate",
          reason: "textCheck.protectedDuplicate",
          params: { other: "approval.approve" },
        },
      ]);
    });

    it("compares labels without case, spacing or invisible marks", () => {
      expect(
        codes(check("en", "approval.deny", ` approve${LRI}${PDI} `, { resolved: en })).errors,
      ).toContain("protectedDuplicate");
    });

    it("runs on the resolved bundle: a draft clashes with published custom text", () => {
      // Published custom text made Deny read «إيقاف»; a draft that sets Approve to the same
      // text clashes with it, though the draft alone holds no duplicate.
      const resolved = { ...ar, "approval.deny": "إيقاف" };
      const report = check("ar", "approval.approve", "إيقاف", { resolved });
      expect(report.errors.map((issue) => [issue.key, issue.code])).toEqual([
        ["approval.approve", "protectedDuplicate"],
        ["approval.deny", "protectedDuplicate"],
      ]);
    });

    it("a label equal to one in another group is fine (status and severity both say Needs you)", () => {
      expect(validateCatalog("en", en, fromEnglish).errors).toEqual([]);
      expect(en["status.needs_you"]).toBe(en["severity.needs_you"]);
    });

    it.each([
      ["a full-width compatibility form", "\uFF21\uFF50\uFF50\uFF52\uFF4F\uFF56\uFF45"],
      ["Cyrillic look-alike letters", "Аррrоvе"],
      ["a combining mark", "Approve\u0301"],
      ["a Hangul filler inside", "Appr\u3164ove"],
    ])("protectedDuplicate: Deny looks like Approve through %s", (_label, text) => {
      expect(codes(check("en", "approval.deny", text, { resolved: en })).errors).toContain(
        "protectedDuplicate",
      );
    });

    it("protectedDuplicate: a capital I for l, rn for m and 0 for o", () => {
      const resolved = { ...en, "approval.approve": "Allow model" };
      expect(codes(check("en", "approval.deny", "AIIow rnodel", { resolved })).errors).toContain(
        "protectedDuplicate",
      );
      expect(codes(check("en", "approval.deny", "Allow m0del", { resolved })).errors).toContain(
        "protectedDuplicate",
      );
    });

    it("protectedDuplicate: look-alike Arabic letter forms (ى/ي, ة/ه, hamza, tatweel, Persian ی)", () => {
      // Published: Deny reads «إلغاء». Each draft for Approve only looks the same.
      const resolved = { ...ar, "approval.deny": "إلغاء" };
      for (const text of ["الغاء", "إلـغـاء", "إلغاء\u200C", "\u0625\u0644\u063A\u0627\u0621"]) {
        expect(codes(check("ar", "approval.approve", text, { resolved })).errors, text).toContain(
          "protectedDuplicate",
        );
      }
      const pause = { ...ar, "status.paused": "منتهى" };
      expect(codes(check("ar", "status.done", "منتهي", { resolved: pause })).errors).toContain(
        "protectedDuplicate",
      );
    });

    it("look-alike folding does not merge labels that read differently", () => {
      expect(validateCatalog("ar", ar, fromEnglish).errors).toEqual([]);
      expect(check("en", "approval.deny", "Decline", { resolved: en }).errors).toEqual([]);
    });

    it.each([
      ["Hangul fillers", "\u115F\u1160\u3164\uFFA0"],
      ["the braille blank", "\u2800"],
      ["the Mongolian vowel separator and a zero-width space", "\u180E\u200B"],
      ["combining marks alone", "\u034F\uFE0F"],
      ["no-break and ideographic spaces", "\u00A0\u3000"],
    ])("protectedEmpty: a safety label of only %s", (_label, text) => {
      expect(codes(check("en", "approval.deny", text, { resolved: en })).errors).toContain(
        "protectedEmpty",
      );
    });

    it("empty: invisible fillers are empty for every message, not only protected ones", () => {
      expect(codes(check("fr", "nav.home", "\u3164\u2800")).errors).toEqual(["empty"]);
    });

    it("protectedDuplicate compares rendered forms, not ICU source", () => {
      // Different source, same text on screen: a select whose every form reads “Approve”.
      const select = "{x, select, a {Approve} other {Approve}}";
      const report = validateCatalog(
        "en",
        { "approval.deny": select },
        {
          base: { tag: "en", messages: { ...en, "approval.deny": "{x}" } },
          resolved: en,
        },
      );
      expect(codes(report).errors).toContain("protectedDuplicate");
      // Same rendering, written with an ICU-quoted apostrophe: “Don't” in both.
      const quoted = { ...en, "approval.deny": "Don''t", "approval.approve": "Don't" };
      expect(codes(validateCatalog("en", {}, { ...fromEnglish, resolved: quoted })).errors).toEqual(
        ["protectedDuplicate", "protectedDuplicate"],
      );
    });

    it("protectedDuplicate: one plural form of a label matches another label", () => {
      const resolved = { ...en, "approval.deny": "{n, plural, one {Approve} other {Deny all}}" };
      const report = validateCatalog(
        "en",
        {},
        {
          base: { tag: "en", messages: { ...en, "approval.deny": "{n}" } },
          resolved,
        },
      );
      expect(report.errors.map((issue) => [issue.key, issue.code])).toEqual([
        ["approval.approve", "protectedDuplicate"],
        ["approval.deny", "protectedDuplicate"],
      ]);
    });

    it("a protected label in the resolved text that can't be rendered is an error, not compared raw", () => {
      const broken = { ...en, "approval.deny": "{n, plural, one {Deny" };
      expect(codes(validateCatalog("en", {}, { ...fromEnglish, resolved: broken })).errors).toEqual(
        ["invalidIcu"],
      );
      const unsupported = { ...en, "approval.deny": "{n, number}" };
      expect(
        codes(validateCatalog("en", {}, { ...fromEnglish, resolved: unsupported })).errors,
      ).toEqual(["unsupportedIcu"]);
    });

    it("without resolved, compares with the built-in labels: Deny set to Approve is refused", () => {
      const report = validateCatalog("en", { "approval.deny": "Approve" }, fromEnglish);
      expect(codes(report).errors).toEqual(["protectedDuplicate", "protectedDuplicate"]);
      const arabic = validateCatalog("ar", { "approval.deny": "موافقة" }, fromEnglish);
      expect(codes(arabic).errors).toEqual(["protectedDuplicate", "protectedDuplicate"]);
    });

    it("without resolved, a pack falls back to its base for labels it doesn't have yet", () => {
      // A French pack with only Deny, written as the base's Approve: the screen would show
      // “Approve” (fallback) next to “Approve”.
      const report = validateCatalog("fr", { "approval.deny": "Approve" }, fromEnglish);
      expect(codes(report).errors).toContain("protectedDuplicate");
    });

    it("a protected label with no text anywhere is protectedEmpty, never skipped", () => {
      const context: CatalogContext = {
        "nav.home": { protected: true, group: "nav" },
        "nav.ghost": { protected: true, group: "nav" },
      };
      const report = validateCatalog("en", { "nav.home": "Home" }, { ...fromEnglish, context });
      expect(report.errors.map((issue) => [issue.key, issue.code])).toEqual([
        ["nav.ghost", "protectedEmpty"],
      ]);
    });

    it.each([
      ["Greek capital eta", "risk.low", "\u0397igh"],
      ["Greek capital nu", "mode.off", "\u039Dotify"],
      ["Greek capitals alpha, tau, omicron", "mode.off", "\u0391u\u03A4\u039F"],
      ["Cyrillic capitals", "mode.off", "\u0410\u0405k"],
    ])("protectedDuplicate: %s look like Latin capitals", (_label, key, text) => {
      expect(codes(check("en", key, text, { resolved: en })).errors).toContain(
        "protectedDuplicate",
      );
    });

    it("uses the context it is given", () => {
      const context: CatalogContext = {
        "nav.home": { protected: true, group: "nav" },
        "nav.board": { protected: true, group: "nav" },
      };
      const report = validateCatalog(
        "en",
        { "nav.home": "Board" },
        { ...fromEnglish, context, resolved: en },
      );
      expect(codes(report).errors).toEqual(["protectedDuplicate", "protectedDuplicate"]);
    });
  });
});

describe("warnings (never block)", () => {
  it("sameAsSource: the text is the source text", () => {
    expect(codes(check("fr", "nav.home", "Home")).warnings).toEqual(["sameAsSource"]);
  });

  it("sameAsSource does not apply to custom text in the source language itself", () => {
    expect(check("en", "nav.home", "Home").warnings).toEqual([]);
  });

  it("overMaxLength: longer than maxLength in context.json, with sample values", () => {
    const context: CatalogContext = {
      "nav.home": { maxLength: 8 },
      "notification.auth.new_device.title": { maxLength: 30, args: { device: "MacBook Pro" } },
      "count.task": { maxLength: 9, args: { count: 1234 } },
    };
    const options = { context };
    expect(check("fr", "nav.home", "Accueil", options).warnings).toEqual([]);
    expect(check("fr", "nav.home", "Page d’accueil", options).warnings).toEqual([
      {
        key: "nav.home",
        code: "overMaxLength",
        reason: "textCheck.overMaxLength",
        params: { max: 8, length: 14 },
      },
    ]);
    // “Nouvelle connexion sur MacBook Pro” is 34 characters with the sample device.
    expect(
      codes(
        check(
          "fr",
          "notification.auth.new_device.title",
          "Nouvelle connexion sur {device}",
          options,
        ),
      ).warnings,
    ).toEqual(["overMaxLength"]);
    // `#` is the sample count formatted for the language, with its grouping: 12 characters.
    const plural = check(
      "fr",
      "count.task",
      "{count, plural, =0 {Aucune} one {# tâche} many {# tâches} other {# tâches}}",
      options,
    );
    const grouped = `${new Intl.NumberFormat("fr").format(1234)} tâches`;
    expect(grouped).toHaveLength(12);
    expect(plural.warnings).toEqual([
      {
        key: "count.task",
        code: "overMaxLength",
        reason: "textCheck.overMaxLength",
        params: { max: 9, length: 12 },
      },
    ]);
    // Grouped (12) is over 11; ungrouped “1234 tâches” (11) would not be.
    const eleven: CatalogContext = { "count.task": { maxLength: 11, args: { count: 1234 } } };
    expect(
      codes(
        check(
          "fr",
          "count.task",
          "{count, plural, =0 {Aucune} one {# tâche} many {# tâches} other {# tâches}}",
          { context: eleven },
        ),
      ).warnings,
    ).toEqual(["overMaxLength"]);
  });

  it("overMaxLength does not count characters the empty check treats as invisible", () => {
    const context: CatalogContext = { "nav.home": { maxLength: 3 } };
    for (const invisible of ["\u034F", "\uFE0F", "\u3164", "\u2800", "\u115F"]) {
      expect(check("fr", "nav.home", `Acc${invisible}`, { context }).warnings, invisible).toEqual(
        [],
      );
    }
    // Spaces take room, so they count.
    expect(codes(check("fr", "nav.home", "Ac c", { context })).warnings).toEqual(["overMaxLength"]);
  });

  it("overMaxLength does not count invisible isolates", () => {
    const context: CatalogContext = { "nav.home": { maxLength: 4 } };
    expect(check("ar", "nav.home", `${LRI}Home${PDI}`, { context }).warnings).toEqual([]);
  });

  describe("glossaryTerm", () => {
    it("the English source uses a glossary term and the translation does not", () => {
      // “Sign in again on this device.”: Arabic must use «جهاز متصل», the glossary’s Device.
      const text = "تعذّر على ديوان قراءة مفتاح هذه الآلة. سجّل الدخول من جديد عليها.";
      expect(check("ar", "validation.deviceKey", text).warnings).toEqual([
        {
          key: "validation.deviceKey",
          code: "glossaryTerm",
          reason: "textCheck.glossaryTerm",
          params: { term: "Device", translation: "جهاز متصل" },
        },
      ]);
    });

    it("uses the pack’s own glossary translation", () => {
      const resolved = { "glossary.task": "Tâche", "glossary.project": "Projet" };
      expect(
        check(
          "fr",
          "count.task",
          "{count, plural, one {# travail} many {# travaux} other {# travaux}}",
          { resolved },
        ).warnings,
      ).toEqual([
        expect.objectContaining({
          code: "glossaryTerm",
          params: { term: "Task", translation: "Tâche" },
        }),
      ]);
      expect(
        check(
          "fr",
          "count.task",
          "{count, plural, =0 {Aucune tâche} one {# tâche} many {# tâches} other {# tâches}}",
          { resolved },
        ).warnings,
      ).toEqual([]);
    });

    it("matches Arabic with the article, attached letters and ة/ت folded", () => {
      // «جلستك» and «لهذه الجلسة» both use «جلسة».
      expect(check("ar", "error.unauthorized", ar["error.unauthorized"] ?? "").warnings).toEqual(
        [],
      );
      expect(
        check("ar", "validation.accessToken", ar["validation.accessToken"] ?? "").warnings,
      ).toEqual([]);
    });

    it("accepts other forms of a term from context.json (an Arabic broken plural)", () => {
      expect(catalogContext["glossary.device"]?.forms?.["ar"]).toContain("الأجهزة المتصلة");
      expect(check("ar", "notificationAction.openDevices", "عرض الأجهزة المتصلة").warnings).toEqual(
        [],
      );
      expect(
        codes(check("ar", "notificationAction.openDevices", "عرض الأجهزة", { context: {} }))
          .warnings,
      ).toEqual(["glossaryTerm"]);
    });

    it("skips a term the message uses in another sense (unrelatedTerms)", () => {
      expect(catalogContext["error.session_locked"]?.unrelatedTerms).toEqual(["glossary.locked"]);
      const text = ar["error.session_locked"] ?? "";
      expect(codes(check("ar", "error.session_locked", text, { context: {} })).warnings).toEqual([
        "glossaryTerm",
      ]);
      expect(check("ar", "error.session_locked", text).warnings).toEqual([]);
    });

    it("does not run on English, which is where the terms come from", () => {
      expect(
        check("en", "validation.deviceKey", "Sign in again on this computer.").warnings,
      ).toEqual([]);
    });
  });

  describe("unisolatedRun (right-to-left languages)", () => {
    it("warns for a Latin, code or symbol run left bare, in Arabic, Hebrew and Persian", () => {
      expect(
        check("ar", "validation.clockTime", "اكتب الوقت بنظام 24 ساعة، مثل 09:30.").warnings,
      ).toEqual([
        {
          key: "validation.clockTime",
          code: "unisolatedRun",
          reason: "textCheck.unisolatedRun",
          params: { run: "09:30." },
        },
      ]);
      expect(codes(check("he", "nav.home", "בית Diwan")).warnings).toEqual(["unisolatedRun"]);
      expect(codes(check("fa", "nav.home", "خانه Diwan")).warnings).toEqual(["unisolatedRun"]);
    });

    it("accepts isolated runs, numbers, punctuation and placeholders", () => {
      expect(
        check("ar", "validation.clockTime", ar["validation.clockTime"] ?? "").warnings,
      ).toEqual([]);
      expect(check("he", "nav.home", `בית ${LRI}Diwan${PDI} 24`).warnings).toEqual([]);
      expect(
        check("ar", "notification.auth.new_device.title", `تسجيل دخول جديد من ${FSI}{device}${PDI}`)
          .warnings,
      ).toEqual([]);
    });

    it("does not run on left-to-right languages", () => {
      expect(
        check("fr", "validation.clockTime", "Saisissez une heure sur 24 heures, comme 09:30.")
          .warnings,
      ).toEqual([]);
    });

    it.each([
      "مثل <50.",
      "مثل 09:30.",
      "من Telegram",
      "بالحروف a–f",
      "الأرقام 0–9",
      "أوله https://",
      `مثل ${LRI}AJR${PDI} أو AJR-142.`,
    ])("unisolatedRuns finds the bare run in %s", (text) => {
      expect(unisolatedRuns(text)).not.toEqual([]);
    });

    it.each([
      `مثل ${LRI}<50${PDI}.`,
      `بنظام 24 ساعة، مثل ${LRI}09:30${PDI}.`,
      `من ${LRI}Telegram${PDI} أو ${LRI}WhatsApp${PDI}`,
      `(${LRI}<${PDI} أو ${LRI}>=${PDI})، مثل ${LRI}<50${PDI}.`,
      "جارٍ التحقّق من الاتصال…",
      "3 مشاريع",
    ])("unisolatedRuns accepts %s", (text) => {
      expect(unisolatedRuns(text)).toEqual([]);
    });
  });

  describe("endPunctuation", () => {
    it("a sentence that loses its full stop, or a helper that gains one", () => {
      expect(
        codes(check("fr", "validation.clockTime", "Saisissez une heure sur 24 heures, comme 09:30"))
          .warnings,
      ).toEqual(["endPunctuation"]);
      // Setting descriptions are one-line helpers with no full stop (docs/19 §3).
      expect(
        codes(
          check(
            "fr",
            "settings.notifications.quietHours.description",
            "Seules les notifications critiques passent.",
          ),
        ).warnings,
      ).toEqual(["endPunctuation"]);
    });

    it("treats the punctuation of other scripts as the same mark", () => {
      expect(check("ar", "validation.issue.custom", "تحقّق من هذه القيمة.").warnings).toEqual([]);
      expect(check("ja", "validation.issue.custom", "この値を確認してください。").warnings).toEqual(
        [],
      );
      expect(check("ar", "error.not_found", "أين هو؟").warnings.map((issue) => issue.code)).toEqual(
        ["endPunctuation"],
      );
    });

    it("looks through closing quotes and isolates", () => {
      expect(check("fr", "validation.issue.custom", "Vérifiez « cette valeur ».").warnings).toEqual(
        [],
      );
      expect(check("ar", "validation.issue.custom", `تحقّق من ${LRI}x.${PDI}`).warnings).toEqual(
        [],
      );
    });
  });
});

describe("textDirection", () => {
  it.each([
    ["ar", "rtl"],
    ["he", "rtl"],
    ["fa", "rtl"],
    ["ur", "rtl"],
    ["en", "ltr"],
    ["fr", "ltr"],
    ["pt-BR", "ltr"],
  ] as const)("%s is %s", (tag, dir) => {
    expect(textDirection(tag)).toBe(dir);
  });

  it("agrees with direction() for the built-in languages", async () => {
    const { direction } = await import("./locale.js");
    for (const locale of locales as readonly Locale[])
      expect(textDirection(locale)).toBe(direction(locale));
  });
});

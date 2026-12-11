import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, it } from "vitest";

import { type Locale, type MessageKey, catalogs, isMessageKey } from "./catalogs.js";
import { ELEMENT, parseMessage, pluralOptionSources } from "./icu.js";
import { validateCatalog } from "./validate.js";

const keys = Object.keys(catalogs.en) as MessageKey[];
/** For each plural argument, its sorted selectors. */
const plurals = (locale: Locale, key: MessageKey): Record<string, string[]> =>
  Object.fromEntries(
    parseMessage(catalogs[locale][key]).plurals.map((plural) => [
      plural.argument,
      [...plural.selectors].sort(),
    ]),
  );

describe("catalogs", () => {
  it("English and Arabic have exactly the same keys", () => {
    expect(Object.keys(catalogs.ar).sort()).toEqual([...keys].sort());
  });

  // Empty text, ICU syntax and the subset, arguments, plural forms, markup, bidi, length,
  // protected labels, glossary terms, isolates and end punctuation: docs/21 §5, one validator.
  it.each([
    ["en", "en"],
    ["ar", "en"],
  ] as const)(
    "%s passes validateCatalog (source %s) with no errors and no warnings",
    (tag, base) => {
      expect(
        validateCatalog(tag, catalogs[tag], { base: { tag: base, messages: catalogs[base] } }),
      ).toEqual({ errors: [], warnings: [] });
    },
  );

  it("uses flat dotted keys", () => {
    for (const key of keys) expect(key).toMatch(/^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9_]*)+$/);
  });

  it("isMessageKey knows the catalog keys and nothing else", () => {
    expect(isMessageKey("glossary.workspace")).toBe(true);
    expect(isMessageKey("glossary.nothing")).toBe(false);
  });

  // Settings / first-run build labels as appearance.theme.${mode}; missing keys show as raw IDs.
  it.each(["system", "light", "dark"] as const)(
    "appearance.theme.%s has English and Arabic labels",
    (mode) => {
      const key = `appearance.theme.${mode}`;
      expect(isMessageKey(key), key).toBe(true);
      expect(catalogs.en[key as MessageKey].trim()).toBeTruthy();
      expect(catalogs.ar[key as MessageKey].trim()).toBeTruthy();
      expect(catalogs.en[key as MessageKey]).not.toBe(key);
    },
  );

  it("is frozen", () => {
    expect(Object.isFrozen(catalogs)).toBe(true);
    expect(Object.isFrozen(catalogs.ar)).toBe(true);
  });

  it("reads the ICU structure (parser element kinds)", () => {
    const ast = new IntlMessageFormat("a {n} {n, plural, other {#}}", "en").getAst();
    expect(ast.map((element) => element.type)).toEqual([
      ELEMENT.literal,
      ELEMENT.argument,
      ELEMENT.literal,
      ELEMENT.plural,
    ]);
  });

  describe.each(keys)("%s", (key) => {
    it("uses the same arguments as plurals in both languages", () => {
      expect(Object.keys(plurals("ar", key)).sort()).toEqual(
        Object.keys(plurals("en", key)).sort(),
      );
    });

    it("has every plural form: six in Arabic, one/other (and =0) in English", () => {
      for (const selectors of Object.values(plurals("ar", key))) {
        expect(selectors).toEqual(["few", "many", "one", "other", "two", "zero"]);
      }
      for (const selectors of Object.values(plurals("en", key))) {
        expect(selectors).toEqual(expect.arrayContaining(["one", "other"]));
        expect(selectors.every((selector) => ["=0", "one", "other"].includes(selector))).toBe(true);
      }
    });
  });
});

describe("editable plural options", () => {
  it("preserves nested placeholders, quoted braces, and empty options", () => {
    const message = "{count, plural, =0 {} one {{name} has # item} other {# items '{in review}'}}";
    expect(pluralOptionSources(message, "count")).toEqual({
      "=0": "",
      one: "{name} has # item",
      other: "# items '{in review}'",
    });
  });

  it("keeps invalid and unrelated messages out of the plural fields", () => {
    expect(pluralOptionSources("{count, plural, one {broken}", "count")).toBeNull();
    expect(pluralOptionSources("{other, plural, other {#}}", "count")).toBeNull();
  });
});

import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, it } from "vitest";

import { type MessageKey, catalogs, isMessageKey, locales } from "./catalogs.js";
import { TYPE_FOR_TEST, parse } from "./icu.test-helper.js";

const keys = Object.keys(catalogs.en) as MessageKey[];

describe("catalogs", () => {
  it("English and Arabic have exactly the same keys", () => {
    expect(Object.keys(catalogs.ar).sort()).toEqual([...keys].sort());
  });

  it("has no empty message", () => {
    for (const locale of locales) {
      for (const key of keys) expect(catalogs[locale][key].trim(), `${locale} ${key}`).not.toBe("");
    }
  });

  it("uses flat dotted keys", () => {
    for (const key of keys) expect(key).toMatch(/^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9_]*)+$/);
  });

  it("isMessageKey knows the catalog keys and nothing else", () => {
    expect(isMessageKey("glossary.workspace")).toBe(true);
    expect(isMessageKey("glossary.nothing")).toBe(false);
  });

  it("is frozen", () => {
    expect(Object.isFrozen(catalogs)).toBe(true);
    expect(Object.isFrozen(catalogs.ar)).toBe(true);
  });

  it("reads the ICU structure (parser element kinds)", () => {
    const ast = new IntlMessageFormat("a {n} {n, plural, other {#}}", "en").getAst();
    expect(ast.map((element) => element.type)).toEqual([
      TYPE_FOR_TEST.literal,
      TYPE_FOR_TEST.argument,
      TYPE_FOR_TEST.literal,
      TYPE_FOR_TEST.plural,
    ]);
  });

  describe.each(keys)("%s", (key) => {
    it("parses as ICU in both languages, with the same arguments", () => {
      const en = parse("en", key);
      const ar = parse("ar", key);
      expect(ar.arguments).toEqual(en.arguments);
      expect(Object.keys(ar.plurals)).toEqual(Object.keys(en.plurals));
    });

    it("has every plural form: six in Arabic, one/other (and =0) in English", () => {
      for (const selectors of Object.values(parse("ar", key).plurals)) {
        expect(selectors).toEqual(["few", "many", "one", "other", "two", "zero"]);
      }
      for (const selectors of Object.values(parse("en", key).plurals)) {
        expect(selectors).toEqual(expect.arrayContaining(["one", "other"]));
        expect(selectors.every((selector) => ["=0", "one", "other"].includes(selector))).toBe(true);
      }
    });
  });
});

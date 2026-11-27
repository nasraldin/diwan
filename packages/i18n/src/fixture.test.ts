import { brand } from "@repo/contracts/brand";
import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, it } from "vitest";

import { type Locale, type MessageKey, catalogs, locales } from "./catalogs.js";
import { catalogContext } from "./context.js";
import { createI18n } from "./create.js";
import { parseMessage } from "./icu.js";
import { intlLocale } from "./locale.js";

/**
 * The shared format fixture, `packages/i18n/fixtures/icu-format.json` (docs/21 §8.1). Any
 * formatter of the ICU subset (the Swift `DiwanI18n`, DIW-516) must give `expected` for every
 * case, and the CLDR plural category for every sample. This test writes it from the TypeScript
 * runtime; regenerate with `pnpm --filter @repo/i18n fixture` and commit the result.
 */
const FIXTURE = "../fixtures/icu-format.json";

type Args = Record<string, string | number>;

interface Case {
  id: string;
  locale: string;
  message: string;
  args: Args;
  expected: string;
}

/** Counts every plural is tried with: each Arabic form, grouping, and the =0 exact value. */
const PLURAL_COUNTS = [0, 1, 2, 3, 10, 11, 99, 100, 101, 102, 103, 111, 1234];
/** Numbers whose CLDR plural category the fixture records, integers and decimals. */
const PLURAL_SAMPLES = [
  0, 1, 2, 3, 4, 5, 6, 10, 11, 12, 19, 20, 21, 22, 99, 100, 101, 102, 103, 110, 111, 199, 200, 1000,
  1001, 1002, 1003, 1011, 1100, 0.5, 1.5, 2.5,
];

/** Edge cases of the subset that the catalogs don't (yet) use, one feature each. */
const SYNTAX: readonly { id: string; locale: Locale; message: string; args: Args }[] = [
  {
    id: "exact value wins over its category",
    locale: "en",
    message: "{n, plural, =1 {exactly one} one {category one} other {# other}}",
    args: { n: 1 },
  },
  {
    id: "exact value with no matching value falls to the category",
    locale: "en",
    message: "{n, plural, =5 {five} one {# one} other {# other}}",
    args: { n: 4 },
  },
  {
    id: "an exact value of a large number",
    locale: "ar",
    message:
      "{n, plural, =100 {مئة بالضبط} zero {#} one {#} two {#} few {#} many {#} other {# أخرى}}",
    args: { n: 100 },
  },
  {
    id: "select picks its option",
    locale: "en",
    message: "{kind, select, bug {A bug} other {A task}}",
    args: { kind: "bug" },
  },
  {
    id: "select falls back to other",
    locale: "en",
    message: "{kind, select, bug {A bug} other {A task}}",
    args: { kind: "epic" },
  },
  {
    id: "# is the number only directly in a plural form, not in a select inside it",
    locale: "en",
    message:
      "{n, plural, one {{kind, select, bug {# bug} other {# item}}} other {{kind, select, bug {# bugs} other {# items}}}}",
    args: { n: 1234, kind: "bug" },
  },
  {
    id: "a plural inside a select",
    locale: "ar",
    message:
      "{kind, select, bug {{n, plural, zero {لا أخطاء} one {خطأ واحد} two {خطآن} few {# أخطاء} many {# خطأً} other {# خطأ}}} other {عنصر}}",
    args: { kind: "bug", n: 11 },
  },
  {
    id: "a plain number argument is not grouped, # is",
    locale: "en",
    message: "{n} and {n, plural, one {#} other {#}}",
    args: { n: 1234 },
  },
  { id: "# outside a plural is text", locale: "en", message: "Item # {n}", args: { n: 7 } },
  {
    id: "spaces inside an argument",
    locale: "en",
    message: "Hello { name }",
    args: { name: "Nasr" },
  },
  {
    id: "the same argument twice",
    locale: "en",
    message: "{a}, {b} and {a}",
    args: { a: "x", b: "y" },
  },
  {
    id: "a lone apostrophe is text",
    locale: "en",
    message: "it's {name}'s",
    args: { name: "Nasr" },
  },
  { id: "two apostrophes are one", locale: "en", message: "it''s", args: {} },
  {
    id: "an apostrophe quotes braces",
    locale: "en",
    message: "'{name}' is {name}",
    args: { name: "x" },
  },
  {
    id: "an apostrophe quotes # in a plural",
    locale: "en",
    message: "{n, plural, one {'#'#} other {'#'#}}",
    args: { n: 3 },
  },
  {
    id: "isolates around an argument are kept",
    locale: "ar",
    message: "من ⁨{device}⁩ عند ⁦09:30⁩",
    args: { device: "MacBook Pro" },
  },
  { id: "a < before a digit is text", locale: "en", message: "Like <50 or <= 3", args: {} },
  { id: "an apostrophe quotes < and >", locale: "en", message: "'<'50 and '>'9", args: {} },
  {
    id: "an apostrophe before other punctuation is text",
    locale: "en",
    message: "'|' and 'a'",
    args: {},
  },
  { id: "an apostrophe before # outside a plural is text", locale: "en", message: "'#'", args: {} },
  { id: "an unclosed quote runs to the end", locale: "en", message: "a '{b} c", args: {} },
  { id: "two apostrophes inside a quote are one", locale: "en", message: "'{it''s}'", args: {} },
  {
    id: "an exact value is matched as written, =10 is not =1",
    locale: "en",
    message: "{n, plural, =1 {one exactly} =10 {ten exactly} one {# one} other {# other}}",
    args: { n: 10 },
  },
];

/** Every combination of each plural argument's counts, other arguments at their sample. */
function argumentSets(key: MessageKey, locale: Locale): Args[] {
  const structure = parseMessage(catalogs.en[key]);
  const samples: Args = { ...catalogContext[key]?.args };
  if (structure.arguments.includes("brand")) samples["brand"] = brand.name[locale];
  const plurals = [...new Set(structure.plurals.map((plural) => plural.argument))];
  let sets: Args[] = [samples];
  for (const argument of plurals) {
    sets = sets.flatMap((set) => PLURAL_COUNTS.map((count) => ({ ...set, [argument]: count })));
  }
  return sets;
}

async function buildFixture(): Promise<string> {
  const cases: Case[] = [];
  for (const locale of locales) {
    const i18n = await createI18n(locale);
    for (const key of Object.keys(catalogs.en) as MessageKey[]) {
      const message = catalogs[locale][key];
      for (const args of argumentSets(key, locale)) {
        const expected = i18n.t(key, args);
        // What the apps show (i18next with the ICU plugin) is plain intl-messageformat.
        expect(expected, `${locale} ${key}`).toBe(
          new IntlMessageFormat(message, intlLocale(locale)).format(args),
        );
        const counts = Object.entries(args)
          .filter(([name]) => typeof args[name] === "number")
          .map(([name, value]) => `${name}=${String(value)}`);
        cases.push({
          id: [locale, key, ...counts].join(" "),
          locale: intlLocale(locale),
          message,
          args,
          expected,
        });
      }
    }
  }
  for (const { id, locale, message, args } of SYNTAX) {
    cases.push({
      id: `${locale} syntax: ${id}`,
      locale: intlLocale(locale),
      message,
      args,
      expected: String(new IntlMessageFormat(message, intlLocale(locale)).format(args)),
    });
  }

  const pluralRules = Object.fromEntries(
    locales.map((locale) => {
      const rules = new Intl.PluralRules(intlLocale(locale));
      return [
        intlLocale(locale),
        {
          categories: rules.resolvedOptions().pluralCategories,
          samples: PLURAL_SAMPLES.map((n) => ({ n, category: rules.select(n) })),
        },
      ];
    }),
  );

  const fixture = {
    description:
      "Shared ICU-subset format fixture (docs/21 §3, §8.1). Every formatter of Moca Studio messages must turn `message` with `args`, in `locale`, into `expected`, and must give each plural sample its CLDR category. `#` is the plural number formatted with the locale's grouping; a plain {argument} is its value as text. Generated by packages/i18n/src/fixture.test.ts; regenerate with `pnpm --filter @repo/i18n fixture`.",
    cldr: process.versions["cldr"],
    pluralRules,
    cases,
  };
  return `${JSON.stringify(fixture, null, 2)}\n`;
}

describe("format fixture", () => {
  it("matches the committed fixtures/icu-format.json", async () => {
    await expect(await buildFixture()).toMatchFileSnapshot(FIXTURE);
  });

  it("uses only the ICU subset in its syntax cases", () => {
    for (const { id, message } of SYNTAX) expect(parseMessage(message).unsupported, id).toEqual([]);
  });

  it("has a sample for every argument of every built-in message (context.json)", () => {
    for (const key of Object.keys(catalogs.en) as MessageKey[]) {
      for (const argument of parseMessage(catalogs.en[key]).arguments) {
        if (argument === "brand") continue;
        expect(catalogContext[key]?.args?.[argument], `${key} {${argument}}`).toBeDefined();
      }
    }
  });
});

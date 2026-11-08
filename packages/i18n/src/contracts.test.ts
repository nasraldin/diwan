import {
  ApiErrorCode,
  type Locale as ContractLocale,
  Severity,
  StatusBadge,
  ValidationMessage,
  settingsCatalog,
} from "@diwan/contracts";
import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import { type Locale, catalogs, isMessageKey, locales } from "./catalogs.js";
import { issueCodes, validationMessageKey } from "./validation.js";

/** Asserts a key has non-empty text in English and Arabic. */
const expectText = (key: string): void => {
  expect(isMessageKey(key), `${key} is missing from the catalogs`).toBe(true);
  for (const locale of locales) {
    const text = (catalogs[locale] as Record<string, string>)[key];
    expect(text?.trim(), `${locale} ${key}`).toBeTruthy();
  }
};

describe("@diwan/contracts keys have text in English and Arabic", () => {
  it.each(Object.values(ValidationMessage))("ValidationMessage %s", (key) => {
    expectText(key);
  });

  it.each(
    [...settingsCatalog.values()].flatMap((setting) => [setting.labelKey, setting.descriptionKey]),
  )("setting %s", (key) => {
    expectText(key);
  });

  it.each(ApiErrorCode.options)("API error %s", (code) => {
    expectText(`error.${code}`);
  });

  it.each(StatusBadge.options)("status %s", (status) => {
    expectText(`status.${status}`);
  });

  it.each(Severity.options)("severity %s has a label and a group label", (severity) => {
    expectText(`severity.${severity}`);
    expectText(`severityGroup.${severity}`);
  });

  it.each([...settingsCatalog.values()].map((setting) => setting.descriptionKey))(
    "%s is a one-line helper without a full stop (docs/19 §3)",
    (key) => {
      for (const locale of locales) {
        const text = (catalogs[locale] as Record<string, string>)[key] ?? "";
        expect(text, `${locale} ${key}`).not.toMatch(/[.。]$/);
      }
    },
  );

  it.each(issueCodes)("generic message for Zod issue code %s", (code) => {
    expectText(`validation.issue.${code}`);
  });

  it("covers every issue code Zod can raise", () => {
    // Zod's issue union, as a type. expectTypeOf does nothing under `vitest run`; this is
    // enforced by `pnpm typecheck`, which includes the tests: a new Zod code fails there.
    type ZodCode = z.core.$ZodIssue["code"];
    expectTypeOf<(typeof issueCodes)[number]>().toEqualTypeOf<ZodCode>();
  });

  it("has no settings.* or validation.* key left over from a removed contract", () => {
    const contractKeys = new Set<string>([
      ...Object.values(ValidationMessage),
      ...[...settingsCatalog.values()].flatMap((setting) => [
        setting.labelKey,
        setting.descriptionKey,
      ]),
    ]);
    const catalogKeys = Object.keys(catalogs.en).filter(
      (key) =>
        key.startsWith("settings.") ||
        (key.startsWith("validation.") && !key.startsWith("validation.issue.")),
    );
    for (const key of catalogKeys) expect(contractKeys.has(key), key).toBe(true);
  });

  it("has no error.* or status.* key left over from a removed code", () => {
    const codes = new Set<string>([
      ...ApiErrorCode.options.map((code) => `error.${code}`),
      ...StatusBadge.options.map((status) => `status.${status}`),
    ]);
    const catalogKeys = Object.keys(catalogs.en).filter(
      (key) => key.startsWith("error.") || key.startsWith("status."),
    );
    for (const key of catalogKeys) expect(codes.has(key), key).toBe(true);
  });

  it("has the same locales as the API", () => {
    expectTypeOf<Locale>().toEqualTypeOf<ContractLocale>();
  });
});

describe("validationMessageKey", () => {
  it("uses the key a contracts schema put in the issue", () => {
    const issue = z
      .object({ at: z.string().regex(/^\d\d:\d\d$/, ValidationMessage.clockTime) })
      .safeParse({
        at: "9am",
      }).error?.issues[0];
    expect(issue).toBeDefined();
    if (issue !== undefined) expect(validationMessageKey(issue)).toBe("validation.clockTime");
  });

  it("falls back to the generic message for Zod's own English text", () => {
    const issue = z.string().min(3).safeParse("a").error?.issues[0];
    expect(issue).toBeDefined();
    if (issue !== undefined) expect(validationMessageKey(issue)).toBe("validation.issue.too_small");
  });

  it("never returns a key that is not in the catalogs", () => {
    expect(validationMessageKey({ code: "custom", message: "validation.unknown" })).toBe(
      "validation.issue.custom",
    );
    expect(validationMessageKey({ code: "brand_new_code" })).toBe("validation.issue.custom");
    expect(validationMessageKey({ code: "custom", message: "glossary.task" })).toBe(
      "validation.issue.custom",
    );
  });
});

import { describe, expect, it } from "vitest";

import { createI18n } from "./index.js";

import manifest from "../package.json" with { type: "json" };

describe("@repo/i18n smoke", () => {
  it("loads its entry module", async () => {
    await expect(import("./index.js")).resolves.toBeTypeOf("object");
  });

  it.each([
    ["en", "Moca Studio"],
    ["ar", "موكا استوديو"],
  ] as const)(
    "uses the localized brand in %s without caller-supplied values",
    async (locale, name) => {
      const i18n = await createI18n(locale);
      expect(i18n.t("firstRun.chrome.brand")).toBe(name);
      expect(i18n.t("firstRun.welcome.overline")).toContain(name);
    },
  );

  it("is a private ES module package named after its folder", () => {
    expect(manifest).toMatchObject({ name: "@repo/i18n", private: true, type: "module" });
  });
});

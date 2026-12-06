import { describe, expect, it } from "vitest";

import { createI18n } from "./index.js";

import manifest from "../package.json" with { type: "json" };

describe("@diwan/i18n smoke", () => {
  it("loads its entry module", async () => {
    await expect(import("./index.js")).resolves.toBeTypeOf("object");
  });

  it.each([
    ["en", "Diwan"],
    ["ar", "ديوان"],
  ] as const)(
    "uses the localized brand in %s without caller-supplied values",
    async (locale, name) => {
      const i18n = await createI18n(locale);
      expect(i18n.t("firstRun.chrome.brand")).toBe(name);
      expect(i18n.t("firstRun.welcome.overline")).toContain(name);
    },
  );

  it("is a private ES module package named after its folder", () => {
    expect(manifest).toMatchObject({ name: "@diwan/i18n", private: true, type: "module" });
  });

  it("uses the same Arabic brand in both parts of the Keychain recovery message", async () => {
    const i18n = await createI18n("ar");
    const message = i18n.t("controlPlane.error.secret_key_unreadable", { brand: "مثال" });
    expect(message.split("مثال")).toHaveLength(3);
  });
});

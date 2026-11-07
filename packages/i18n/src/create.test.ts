import { describe, expect, it } from "vitest";

import { createI18n } from "./create.js";
import { direction, intlLocale } from "./locale.js";

describe("createI18n", () => {
  it("reads flat keys in each language", async () => {
    const en = await createI18n("en");
    const ar = await createI18n("ar");
    expect(en.t("settings.notifications.quietHours.label")).toBe("Quiet hours");
    expect(ar.t("settings.notifications.quietHours.label")).toBe("ساعات الهدوء");
    expect(ar.dir()).toBe("rtl");
  });

  it.each([
    [0, "لا مشاريع"],
    [1, "مشروع واحد"],
    [2, "مشروعان"],
    [3, "3 مشاريع"],
    [10, "10 مشاريع"],
    [11, "11 مشروعًا"],
    [99, "99 مشروعًا"],
    [100, "100 مشروع"],
    [103, "103 مشاريع"],
    [111, "111 مشروعًا"],
  ])("Arabic plural for %i: %s", async (count, expected) => {
    const ar = await createI18n("ar");
    expect(ar.t("count.project", { count })).toBe(expected);
  });

  it.each([
    [0, "No runs"],
    [1, "1 run"],
    [2, "2 runs"],
  ])("English plural for %i: %s", async (count, expected) => {
    const en = await createI18n("en");
    expect(en.t("count.run", { count })).toBe(expected);
  });

  it("matches Figma’s run counts (sidebar machines)", async () => {
    const ar = await createI18n("ar");
    expect(ar.t("count.run", { count: 1 })).toBe("تشغيل واحد");
    expect(ar.t("count.run", { count: 2 })).toBe("تشغيلان");
  });

  it("writes numbers with Western digits in Arabic", async () => {
    const ar = await createI18n("ar");
    expect(ar.t("count.task", { count: 1234 })).toBe("1,234 مهمة");
  });

  it("never falls back to English on an Arabic screen", async () => {
    const ar = await createI18n("ar");
    expect(ar.options.fallbackLng).toBe(false);
    ar.addResource("en", "translation", "test.englishOnly", "English only");
    expect(ar.t("test.englishOnly")).toBe("test.englishOnly");
  });

  it("shows the key, not ICU source, when a plural has no value", async () => {
    const ar = await createI18n("ar");
    expect(ar.t("count.project")).toBe("count.project");
  });

  it("lets an app add resources without touching the shared catalogs", async () => {
    const en = await createI18n("en");
    en.addResource("en", "translation", "nav.home", "Changed");
    expect(en.t("nav.home")).toBe("Changed");
    expect((await createI18n("en")).t("nav.home")).toBe("Home");
  });

  it("instances are independent", async () => {
    const en = await createI18n("en");
    const ar = await createI18n("ar");
    expect(en.t("nav.home")).toBe("Home");
    expect(ar.t("nav.home")).toBe("الرئيسية");
  });
});

describe("locale helpers", () => {
  it("direction", () => {
    expect(direction("en")).toBe("ltr");
    expect(direction("ar")).toBe("rtl");
  });

  it("intlLocale: British English and Arabic with Western digits", () => {
    expect(new Intl.NumberFormat(intlLocale("ar")).format(2026)).toBe("2,026");
    expect(
      new Intl.DateTimeFormat(intlLocale("en"), { timeStyle: "short", timeZone: "UTC" }).format(0),
    ).toBe("00:00");
  });
});

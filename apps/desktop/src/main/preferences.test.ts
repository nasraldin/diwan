import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { PreferencesStore, defaultLocale } from "./preferences.js";

const folder = () => mkdtemp(join(tmpdir(), "diwan-prefs-"));

describe("PreferencesStore", () => {
  it("starts in the Mac's language, Arabic or English", () => {
    expect(defaultLocale(["ar-AE", "en-GB"])).toBe("ar");
    expect(defaultLocale(["ar"])).toBe("ar");
    expect(defaultLocale(["en-GB", "ar"])).toBe("en");
    expect(defaultLocale(["fr-FR"])).toBe("en");
    expect(defaultLocale([])).toBe("en");
  });

  it("remembers the language across restarts", async () => {
    const dir = await folder();
    const first = new PreferencesStore(dir, ["en-GB"]);
    expect((await first.get()).locale).toBe("en");
    await first.setLocale("ar");
    expect(JSON.parse(await readFile(join(dir, "preferences.json"), "utf8"))).toEqual({
      version: 1,
      locale: "ar",
    });
    expect((await new PreferencesStore(dir, ["en-GB"]).get()).locale).toBe("ar");
  });

  it("falls back to the defaults when the file is damaged, and refuses an unknown language", async () => {
    const dir = await folder();
    await writeFile(join(dir, "preferences.json"), "{ not json");
    const store = new PreferencesStore(dir, ["ar"]);
    expect((await store.get()).locale).toBe("ar");
    await expect(store.setLocale("fr" as "en")).rejects.toThrow();
  });
});

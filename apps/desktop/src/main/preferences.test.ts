import { mkdir, mkdtemp, readdir, readFile, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { CODE_FONTS, TERMINAL_FONTS, UI_AR_FONTS, UI_EN_FONTS } from "@diwan/tokens";
import { describe, expect, it } from "vitest";

import { PreferencesStore, defaultLocale } from "./preferences.js";
import {
  CodeFontPreference,
  TerminalFontPreference,
  UiArFontPreference,
  UiEnFontPreference,
} from "./preferences-schema.js";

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
      connection: null,
      layout: "conversation",
      firstRun: null,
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

  it("reads a file from before first run existed (DIW-113): no connection yet", async () => {
    const dir = await folder();
    await writeFile(join(dir, "preferences.json"), JSON.stringify({ version: 1, locale: "ar" }));
    expect(await new PreferencesStore(dir, ["en"]).get()).toEqual({
      version: 1,
      locale: "ar",
      connection: null,
      layout: "conversation",
      firstRun: null,
    });
  });

  it("remembers where Diwan runs and the layout, and refuses a server URL that is not http(s)", async () => {
    const dir = await folder();
    const store = new PreferencesStore(dir, ["en"]);
    await store.setConnection({ kind: "server", url: "https://diwan.tailnet.example" });
    await store.setLayout("step-by-step");
    const again = await new PreferencesStore(dir, ["en"]).get();
    expect(again.connection).toEqual({ kind: "server", url: "https://diwan.tailnet.example" });
    expect(again.layout).toBe("step-by-step");
    await expect(store.setConnection({ kind: "server", url: "file:///etc" })).rejects.toThrow();
    await store.setConnection({ kind: "this_mac" });
    expect((await store.get()).connection).toEqual({ kind: "this_mac" });
  });

  it("remembers the interface, code and terminal fonts, and refuses a font that is not offered", async () => {
    const dir = await folder();
    const store = new PreferencesStore(dir, ["en"]);
    const defaults = await store.setUiPreferences({});
    expect(defaults.ui).toMatchObject({
      fontUiEn: "readex-pro",
      fontUiAr: "readex-pro",
      fontCode: "ibm-plex-mono",
      fontTerminal: "caskaydia-cove",
    });
    await store.setUiPreferences({
      fontUiEn: "inter",
      fontUiAr: "tajawal",
      fontCode: "jetbrains-mono",
      fontTerminal: "fira-code",
    });
    const again = await new PreferencesStore(dir, ["en"]).get();
    expect(again.ui).toMatchObject({
      fontUiEn: "inter",
      fontUiAr: "tajawal",
      fontCode: "jetbrains-mono",
      fontTerminal: "fira-code",
    });
    await expect(store.setUiPreferences({ fontUiEn: "comic-sans" as "inter" })).rejects.toThrow();
    await expect(store.setUiPreferences({ fontUiAr: "inter" as "tajawal" })).rejects.toThrow();
  });

  it("preserves simultaneous appearance and terminal changes after reopening the file", async () => {
    const dir = await folder();
    const store = new PreferencesStore(dir, ["en"]);
    await Promise.all([
      store.setUiPreferences({ theme: "dark" }),
      store.setUiPreferences({ fontTerminal: "fira-code" }),
      store.setUiPreferences({ terminalFontSize: 18 }),
      store.setLocale("ar"),
    ]);

    const expected = {
      locale: "ar",
      ui: { theme: "dark", fontTerminal: "fira-code", terminalFontSize: 18 },
    };
    expect(await store.get()).toMatchObject(expected);
    expect(await new PreferencesStore(dir, ["en"]).get()).toMatchObject(expected);
    expect(await readdir(dir)).toEqual(["preferences.json"]);
  });

  it("keeps the last saved settings and cleans the temporary file when replacement fails", async () => {
    const dir = await folder();
    const store = new PreferencesStore(dir, ["en"]);
    await store.get();
    await mkdir(store.file);
    await expect(store.setUiPreferences({ theme: "dark" })).rejects.toThrow();
    expect((await store.get()).ui).toBeUndefined();
    expect(await readdir(dir)).toEqual(["preferences.json"]);
    await rmdir(store.file);
    await store.setUiPreferences({ terminalFontSize: 18 });
    expect((await new PreferencesStore(dir, ["en"]).get()).ui).toMatchObject({
      theme: "system",
      terminalFontSize: 18,
    });
  });

  it("matches the font lists exported by @diwan/tokens without importing it at runtime", () => {
    expect(UiEnFontPreference.options).toEqual(UI_EN_FONTS);
    expect(UiArFontPreference.options).toEqual(UI_AR_FONTS);
    expect(CodeFontPreference.options).toEqual(CODE_FONTS);
    expect(TerminalFontPreference.options).toEqual(TERMINAL_FONTS);
  });
});

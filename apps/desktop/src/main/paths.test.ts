import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import { CONTROL_PLANE_CHANNELS } from "./channels.js";
import { resolveDataDir, vendorRoot } from "./paths.js";

describe("resolveDataDir", () => {
  const appData = "/Users/layla/Library/Application Support";

  it("is ~/Library/Application Support/Diwan for the packaged app (docs/17 A2)", () => {
    expect(resolveDataDir({}, { appData, packaged: true })).toBe(`${appData}/Diwan`);
  });

  it("keeps runs from source away from the real data", () => {
    expect(resolveDataDir({}, { appData, packaged: false })).toBe(`${appData}/Diwan Dev`);
  });

  it("follows DIWAN_DATA_DIR, which must be absolute", () => {
    expect(resolveDataDir({ DIWAN_DATA_DIR: "/tmp/fresh" }, { appData, packaged: true })).toBe(
      "/tmp/fresh",
    );
    expect(() =>
      resolveDataDir({ DIWAN_DATA_DIR: "fresh" }, { appData, packaged: true }),
    ).toThrow();
    expect(resolveDataDir({ DIWAN_DATA_DIR: "" }, { appData, packaged: true })).toBe(
      `${appData}/Diwan`,
    );
  });
});

describe("vendorRoot", () => {
  it("is in the app's resources when packaged, apps/desktop/vendor from source", () => {
    const where = { resourcesPath: "/App/Contents/Resources", appPath: "/repo/apps/desktop" };
    expect(vendorRoot({ ...where, packaged: true })).toBe("/App/Contents/Resources/vendor");
    expect(vendorRoot({ ...where, packaged: false })).toBe("/repo/apps/desktop/vendor");
  });
});

describe("preload channels", () => {
  it("are the ones the main process answers on", async () => {
    const preload = await readFile(new URL("./preload.cts", import.meta.url), "utf8");
    for (const [name, channel] of Object.entries(CONTROL_PLANE_CHANNELS)) {
      expect(preload, name).toContain(`${name}: "${channel}"`);
    }
  });
});

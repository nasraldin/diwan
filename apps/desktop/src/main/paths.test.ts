import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import {
  CONNECTION_CHANNELS,
  CONTROL_PLANE_CHANNELS,
  PREFERENCES_CHANNELS,
  SESSION_CHANNELS,
  WINDOW_CHANNELS,
} from "./channels.js";
import { resolveDataDir, unpackedPath, vendorRoot } from "./paths.js";

describe("resolveDataDir", () => {
  const appData = "/Users/layla/Library/Application Support";

  it("is ~/Library/Application Support/Moca Studio for the packaged app (docs/17 A2)", () => {
    expect(resolveDataDir({}, { appData, packaged: true })).toBe(`${appData}/Moca Studio`);
  });

  it("keeps runs from source away from the real data", () => {
    expect(resolveDataDir({}, { appData, packaged: false })).toBe(`${appData}/Moca Studio Dev`);
  });

  it("follows APP_DATA_DIR, which must be absolute", () => {
    expect(resolveDataDir({ APP_DATA_DIR: "/tmp/fresh" }, { appData, packaged: true })).toBe(
      "/tmp/fresh",
    );
    expect(() => resolveDataDir({ APP_DATA_DIR: "fresh" }, { appData, packaged: true })).toThrow();
    expect(resolveDataDir({ APP_DATA_DIR: "" }, { appData, packaged: true })).toBe(
      `${appData}/Moca Studio`,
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
    for (const [name, channel] of Object.entries({
      ...CONTROL_PLANE_CHANNELS,
      ...PREFERENCES_CHANNELS,
      ...WINDOW_CHANNELS,
      ...CONNECTION_CHANNELS,
      ...SESSION_CHANNELS,
    })) {
      expect(preload, name).toContain(`${name}: "${channel}"`);
    }
  });
});

describe("unpackedPath", () => {
  const resources = "/Applications/Moca Studio.app/Contents/Resources";

  it("points a file inside app.asar at its unpacked copy, which other programs can run", () => {
    expect(unpackedPath(`${resources}/app.asar/dist/control-plane/guard.js`)).toBe(
      `${resources}/app.asar.unpacked/dist/control-plane/guard.js`,
    );
  });

  it("leaves paths from a run from source alone, and maps only the asar folder itself", () => {
    const source = "/Users/layla/diwan/apps/desktop/dist/control-plane/guard.js";
    expect(unpackedPath(source)).toBe(source);
    expect(unpackedPath(`${resources}/app.asar.unpacked/x.js`)).toBe(
      `${resources}/app.asar.unpacked/x.js`,
    );
    expect(unpackedPath(`${resources}/app.asarx/x.js`)).toBe(`${resources}/app.asarx/x.js`);
  });
});

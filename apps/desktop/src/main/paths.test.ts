import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import {
  CONNECTION_CHANNELS,
  CONTROL_PLANE_CHANNELS,
  PREFERENCES_CHANNELS,
  SESSION_CHANNELS,
  WINDOW_CHANNELS,
} from "./channels.js";
import { resolveDataDir } from "./paths.js";

describe("resolveDataDir", () => {
  const appData = "/Users/layla/Library/Application Support";

  it("is ~/Library/Application Support/Diwan for the packaged app (docs/17 A2)", () => {
    expect(resolveDataDir({}, { appData, packaged: true })).toBe(`${appData}/Diwan`);
  });

  it("keeps runs from source away from the real data", () => {
    expect(resolveDataDir({}, { appData, packaged: false })).toBe(`${appData}/Diwan Dev`);
  });

  it("follows APP_DATA_DIR, which must be absolute", () => {
    expect(resolveDataDir({ APP_DATA_DIR: "/tmp/fresh" }, { appData, packaged: true })).toBe(
      "/tmp/fresh",
    );
    expect(() => resolveDataDir({ APP_DATA_DIR: "fresh" }, { appData, packaged: true })).toThrow();
    expect(resolveDataDir({ APP_DATA_DIR: "" }, { appData, packaged: true })).toBe(
      `${appData}/Diwan`,
    );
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

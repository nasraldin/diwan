import { statSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { collectAboutInfo } from "./about-window.js";

vi.mock("electron", () => ({}));

afterEach(() => vi.unstubAllEnvs());

describe("About build metadata", () => {
  const getVersion = () => "0.1.0";

  it("reports the packaged executable timestamp and the configured commit", () => {
    vi.stubEnv("DIWAN_COMMIT", "  2e11a4762cfadb754c867325465bb36973a214e0  ");

    expect(collectAboutInfo({ isPackaged: true, getVersion })).toMatchObject({
      version: "0.1.0",
      commit: "2e11a4762cfadb754c867325465bb36973a214e0",
      builtAt: statSync(process.execPath).mtime,
    });
  });

  it("reads the checkout metadata when the developer commit override is blank", () => {
    vi.stubEnv("DIWAN_COMMIT", " ");

    const { commit, builtAt } = collectAboutInfo({ isPackaged: false, getVersion });
    expect(commit).toMatch(/^[0-9a-f]{40}$/u);
    expect(builtAt).toBeInstanceOf(Date);
    expect(builtAt?.getTime()).toBeLessThanOrEqual(Date.now());
  });
});

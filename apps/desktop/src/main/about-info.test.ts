import { describe, expect, it } from "vitest";

import { aboutInfo, formatBuildDate, versionInfoText } from "./about-info.js";

const sample = aboutInfo({
  version: "0.1.0",
  commit: "2e11a4762cfadb754c867325465bb36973a214e0",
  builtAt: new Date("2026-12-04T06:42:09.644Z"),
  versions: {
    electron: "43.8.9",
    chrome: "150.0.7871.250",
    node: "24.22.1",
    v8: "15.0.245.31-electron.0",
  },
  platform: "darwin",
  arch: "arm64",
  osType: "Darwin",
  osRelease: "27.2.0",
});

describe("versionInfoText", () => {
  it("writes one fact per line in the order other Electron apps use", () => {
    expect(versionInfoText(sample)).toBe(
      [
        "Version: 0.1.0",
        "Commit: 2e11a4762cfadb754c867325465bb36973a214e0",
        "Date: 2026-12-04T06:42:09.644Z",
        "Electron: 43.8.9",
        "Chromium: 150.0.7871.250",
        "Node.js: 24.22.1",
        "V8: 15.0.245.31-electron.0",
        "OS: Darwin arm64 27.2.0",
        "",
      ].join("\n"),
    );
  });

  it("omits Commit and Date when they are not known", () => {
    const text = versionInfoText(
      aboutInfo({
        version: "0.0.0",
        versions: { electron: "1", chrome: "2", node: "3", v8: "4" },
        platform: "darwin",
        arch: "arm64",
        osType: "Darwin",
        osRelease: "27.2.0",
      }),
    );
    expect(text).toBe(
      [
        "Version: 0.0.0",
        "Electron: 1",
        "Chromium: 2",
        "Node.js: 3",
        "V8: 4",
        "OS: Darwin arm64 27.2.0",
        "",
      ].join("\n"),
    );
  });
});

describe("formatBuildDate", () => {
  it("shows the absolute time and how long ago in the page's language", () => {
    const builtAt = new Date("2026-12-04T06:42:09.644Z");
    const now = new Date("2026-12-07T10:42:09.644Z");
    expect(formatBuildDate(builtAt, now, "en-GB")).toMatch(/4.*Dec.*2026/);
    expect(formatBuildDate(builtAt, now, "en-GB")).toContain("3 days ago");
    expect(formatBuildDate(builtAt, now, "ar")).toMatch(/يوم|أيام/);
  });
});

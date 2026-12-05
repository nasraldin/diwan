import { describe, expect, it } from "vitest";

import { type SignOptions, entitlementsFor, withEntitlementsPerFile } from "./entitlements.js";

const app = "/out/mac-arm64/Diwan.app";
const resources = `${app}/Contents/Resources`;
const files = {
  app,
  helper: `${app}/Contents/Frameworks/Diwan Helper (Renderer).app`,
  framework: `${app}/Contents/Frameworks/Electron Framework.framework/Versions/A/Electron Framework`,
  crashpad: `${app}/Contents/Frameworks/Electron Framework.framework/Versions/A/Helpers/chrome_crashpad_handler`,
  node: `${resources}/appnode`,
};

describe("entitlementsFor", () => {
  it("never gives a Developer ID build disable-library-validation", () => {
    const chosen = Object.values(files).map((file) => entitlementsFor(file, { adHoc: false }));
    expect(chosen.filter((each) => each.endsWith(".adhoc"))).toEqual([]);
  });

  it("gives JIT only to what runs V8: the app and its helpers", () => {
    const of = (file: string) => entitlementsFor(file, { adHoc: false });
    expect([of(files.app), of(files.helper)]).toEqual(["jit", "jit"]);
    expect(of(files.node)).toBe("none");
    expect(of(files.framework)).toBe("none");
    expect(of(files.crashpad)).toBe("none");
  });

  it("an ad-hoc build lifts library validation only for the app and its helpers", () => {
    const of = (file: string) => entitlementsFor(file, { adHoc: true });
    expect(of(files.app)).toBe("jit.adhoc");
    expect(of(files.helper)).toBe("jit.adhoc");
    expect(of(files.node)).toBe("none");
    expect(of(files.crashpad)).toBe("none");
  });
});

describe("withEntitlementsPerFile", () => {
  it("keeps electron-builder's per-file options and swaps in each file's own plist", async () => {
    const seen: SignOptions[] = [];
    const sign = withEntitlementsPerFile(
      (options) => {
        seen.push(options);
        return Promise.resolve();
      },
      { adHoc: false, plistDir: "/plists" },
    );
    await sign({
      app,
      optionsForFile: () => ({ hardenedRuntime: true, entitlements: "/default.plist" }),
    });
    const perFile = seen[0]?.optionsForFile;
    expect(seen[0]?.["app"]).toBe(app);
    expect(perFile?.(files.node)).toEqual({
      hardenedRuntime: true,
      entitlements: "/plists/none.plist",
    });
    expect(perFile?.(files.app)).toEqual({
      hardenedRuntime: true,
      entitlements: "/plists/jit.plist",
    });
  });
});

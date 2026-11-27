import { describe, expect, it } from "vitest";

import { type SignOptions, entitlementsFor, withEntitlementsPerFile } from "./entitlements.js";

const app = "/out/mac-arm64/Moca Studio.app";
const resources = `${app}/Contents/Resources`;
const files = {
  app,
  helper: `${app}/Contents/Frameworks/Moca Studio Helper (Renderer).app`,
  framework: `${app}/Contents/Frameworks/Electron Framework.framework/Versions/A/Electron Framework`,
  crashpad: `${app}/Contents/Frameworks/Electron Framework.framework/Versions/A/Helpers/chrome_crashpad_handler`,
  node: `${resources}/vendor/node/26.13.0/darwin-arm64/node`,
  temporal: `${resources}/vendor/temporal/1.10.0/darwin-arm64/temporal`,
  postgres: `${resources}/app.asar.unpacked/node_modules/@embedded-postgres/darwin-arm64/native/bin/postgres`,
  initdb: `${resources}/app.asar.unpacked/node_modules/@embedded-postgres/darwin-arm64/native/bin/initdb`,
  libpq: `${resources}/app.asar.unpacked/node_modules/@embedded-postgres/darwin-arm64/native/lib/libpq.5.dylib`,
};

describe("entitlementsFor", () => {
  it("never gives a Developer ID build disable-library-validation", () => {
    const chosen = Object.values(files).map((file) => entitlementsFor(file, { adHoc: false }));
    expect(chosen.filter((each) => each.endsWith(".adhoc"))).toEqual([]);
  });

  it("gives JIT only to what runs V8: the app, its helpers and the vendored Node.js", () => {
    const of = (file: string) => entitlementsFor(file, { adHoc: false });
    expect([of(files.app), of(files.helper), of(files.node)]).toEqual(["jit", "jit", "jit"]);
    for (const file of [
      files.framework,
      files.crashpad,
      files.temporal,
      files.postgres,
      files.libpq,
    ]) {
      expect(of(file)).toBe("none");
    }
  });

  it("an ad-hoc build lifts library validation only where libraries signed alongside load", () => {
    const of = (file: string) => entitlementsFor(file, { adHoc: true });
    expect(of(files.app)).toBe("jit.adhoc");
    expect(of(files.helper)).toBe("jit.adhoc");
    expect(of(files.postgres)).toBe("library-validation.adhoc");
    expect(of(files.initdb)).toBe("library-validation.adhoc");
    // Static or system-only programs keep library validation even ad-hoc.
    expect(of(files.node)).toBe("jit");
    expect(of(files.temporal)).toBe("none");
    expect(of(files.crashpad)).toBe("none");
    expect(of(files.libpq)).toBe("none");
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
      entitlements: "/plists/jit.plist",
    });
    expect(perFile?.(files.temporal)).toEqual({
      hardenedRuntime: true,
      entitlements: "/plists/none.plist",
    });
  });
});

import { describe, expect, it } from "vitest";

import { postgresPackage } from "./postgres.js";

describe("postgresPackage", () => {
  it("uses the package for this OS and CPU on macOS and Linux", () => {
    expect(postgresPackage("darwin", "arm64")).toEqual({
      name: "@embedded-postgres/darwin-arm64",
      suffix: "",
    });
    expect(postgresPackage("linux", "x64")).toEqual({
      name: "@embedded-postgres/linux-x64",
      suffix: "",
    });
  });

  it("uses the windows-x64 package and .exe programs on Windows, on Arm too (emulated)", () => {
    for (const cpu of ["x64", "arm64"]) {
      expect(postgresPackage("win32", cpu)).toEqual({
        name: "@embedded-postgres/windows-x64",
        suffix: ".exe",
      });
    }
  });
});

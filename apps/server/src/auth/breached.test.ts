import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { isBreached } from "./breached.js";

describe("breached-password list", () => {
  const text = readFileSync(
    new URL("../../data/breached-passwords.sha256.txt", import.meta.url),
    "utf8",
  );
  const lines = text.split("\n").filter((l) => l !== "");
  const data = lines.filter((l) => !l.startsWith("#"));

  it("keeps the TypeScript list byte-identical to the reviewed Go data", () => {
    expect(
      text ===
        readFileSync(
          new URL(
            "../../../../node/internal/auth/data/breached-passwords.sha256.txt",
            import.meta.url,
          ),
          "utf8",
        ),
    ).toBe(true);
  });

  it("the data file has 1,212 unique sorted SHA-256 lines and the credit header", () => {
    expect(text).toContain("CC BY 4.0");
    expect(data).toHaveLength(1212);
    expect(new Set(data).size).toBe(1212);
    expect(data.every((l) => /^[0-9A-F]{64}$/.test(l))).toBe(true);
    // Code-unit order, as the build script writes it (the lines are unique, as checked above).
    expect(data.every((line, index) => index === 0 || (data[index - 1] ?? "") < line)).toBe(true);
  });

  it("finds a listed password and not an unlisted one", () => {
    expect(isBreached("q1w2e3r4t5y6")).toBe(true);
    expect(isBreached("j7Kd-92pQx_Lm4Zr")).toBe(false);
  });
});

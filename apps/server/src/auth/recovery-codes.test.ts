import { describe, expect, it } from "vitest";

import { hashRecoveryCode, newRecoveryCodes, normaliseRecoveryCode } from "./recovery-codes.js";

describe("recovery codes", () => {
  it("10 distinct codes in XXXXX-XXXXX Crockford", () => {
    const codes = newRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
  });

  it("normalises `abcde fghjk`, `ABCDE-FGHJK` and `abcdefghjk` to the same code", () => {
    expect(normaliseRecoveryCode("abcde fghjk")).toBe("ABCDE-FGHJK");
    expect(normaliseRecoveryCode("ABCDE-FGHJK")).toBe("ABCDE-FGHJK");
    expect(normaliseRecoveryCode("abcdefghjk")).toBe("ABCDE-FGHJK");
  });

  it("maps O to 0 and I/L to 1", () => {
    expect(normaliseRecoveryCode("oilOI-Lab12")).toBe("01101-1AB12");
  });

  it("refuses U and wrong length", () => {
    expect(normaliseRecoveryCode("ABCDU-FGHJK")).toBeNull();
    expect(normaliseRecoveryCode("ABCD-FGHJK")).toBeNull();
    expect(normaliseRecoveryCode("ABCDE-FGHJKM")).toBeNull();
    expect(normaliseRecoveryCode("")).toBeNull();
  });

  it("hash is 64 hex characters", () => {
    expect(hashRecoveryCode("ABCDE-FGHJK")).toMatch(/^[0-9a-f]{64}$/);
  });
});

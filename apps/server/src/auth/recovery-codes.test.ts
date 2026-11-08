import { describe, expect, it } from "vitest";

import {
  deriveRecoveryCodeKey,
  hashRecoveryCode,
  newRecoveryCodes,
  normaliseRecoveryCode,
} from "./recovery-codes.js";

// Bytes 0x00…0x1f; the expected values below come from `openssl kdf … HKDF` and
// `openssl dgst -sha256 -mac HMAC`, not from this code.
const SECRET_KEY = Buffer.from(Array.from({ length: 32 }, (_, i) => i));
const RECOVERY_KEY = "b2aa3032a1cecd1273bc686ed9fb5eead3acca459a0202ec7b7a458e2e075d3c";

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

  it("the key is HKDF-SHA256(secret key, no salt, info diwan:recovery-code), 32 bytes", () => {
    expect(deriveRecoveryCodeKey(SECRET_KEY).toString("hex")).toBe(RECOVERY_KEY);
  });

  it("the hash is HMAC-SHA256(key, code) hex, not a plain SHA-256", () => {
    const key = Buffer.from(RECOVERY_KEY, "hex");
    expect(hashRecoveryCode("ABCDE-FGHJK", key)).toBe(
      "36c3f6e4d418809b468eb4171c479ce530d5114c4de9bfe67d90497014243647",
    );
    expect(hashRecoveryCode("ABCDE-FGHJK", key)).not.toBe(
      "0592e34dc28f5ca5490a4ce1b4f9dc56b3cad990eaac8cebba3de9703d6ce695",
    );
    expect(hashRecoveryCode("ABCDE-FGHJK", deriveRecoveryCodeKey(Buffer.alloc(32)))).not.toBe(
      hashRecoveryCode("ABCDE-FGHJK", key),
    );
  });
});

import { describe, expect, it } from "vitest";

import { base32Encode, newTotpSecret, otpauthUri, totpCode, verifyTotp } from "./totp.js";

const secret = Buffer.from("12345678901234567890");
const step = (t: number): number => Math.floor(t / 30);

describe("totp", () => {
  it("RFC 6238 SHA-1 vectors", () => {
    const vectors: [number, string][] = [
      [59, "94287082"],
      [1111111109, "07081804"],
      [1111111111, "14050471"],
      [1234567890, "89005924"],
      [2000000000, "69279037"],
    ];
    for (const [t, eight] of vectors) {
      expect(totpCode(secret, step(t))).toBe(eight.slice(-6));
    }
  });

  it("accepts ±1 step and refuses ±2", () => {
    const now = new Date(1111111109 * 1000);
    const s = step(1111111109);
    expect(verifyTotp(secret, totpCode(secret, s), now, null)).toBe(s);
    expect(verifyTotp(secret, totpCode(secret, s - 1), now, null)).toBe(s - 1);
    expect(verifyTotp(secret, totpCode(secret, s + 1), now, null)).toBe(s + 1);
    expect(verifyTotp(secret, totpCode(secret, s - 2), now, null)).toBeNull();
    expect(verifyTotp(secret, totpCode(secret, s + 2), now, null)).toBeNull();
  });

  it("refuses a step already used", () => {
    const now = new Date(1111111109 * 1000);
    const s = step(1111111109);
    expect(verifyTotp(secret, totpCode(secret, s), now, s)).toBeNull();
    expect(verifyTotp(secret, totpCode(secret, s - 1), now, s)).toBeNull();
    expect(verifyTotp(secret, totpCode(secret, s + 1), now, s)).toBe(s + 1);
  });

  it("refuses a malformed code", () => {
    const now = new Date(1111111109 * 1000);
    expect(verifyTotp(secret, "12345", now, null)).toBeNull();
    expect(verifyTotp(secret, "abcdef", now, null)).toBeNull();
  });

  it("base32 RFC 4648 vectors", () => {
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(base32Encode(Buffer.from("f"))).toBe("MY");
    expect(base32Encode(Buffer.from("fo"))).toBe("MZXQ");
    expect(base32Encode(Buffer.from(""))).toBe("");
  });

  it("a new secret is 20 bytes, 32 base32 characters", () => {
    const s = newTotpSecret();
    expect(s).toHaveLength(20);
    expect(base32Encode(s)).toMatch(/^[A-Z2-7]{32}$/);
  });

  it("builds the otpauth URI with the label encoded", () => {
    expect(otpauthUri("MZXW6YTBOI", "a+b@example.com")).toBe(
      "otpauth://totp/Moca%20Studio:a%2Bb%40example.com?secret=MZXW6YTBOI&issuer=Moca%20Studio&algorithm=SHA1&digits=6&period=30",
    );
  });
});

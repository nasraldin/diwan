import { describe, expect, it } from "vitest";

import { checkPassword, hashPassword, verifyPassword } from "./password.js";

describe("password hashing", () => {
  it("hash is a PHC argon2id string", async () => {
    const phc = await hashPassword("correct horse battery");
    expect(phc).toMatch(
      /^\$argon2id\$v=19\$m=65536,t=3,p=4\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/,
    );
  });

  it("verify accepts the password and refuses another", async () => {
    const phc = await hashPassword("correct horse battery");
    expect(await verifyPassword("correct horse battery", phc)).toBe(true);
    expect(await verifyPassword("correct horse batterz", phc)).toBe(false);
  });

  it("refuses a malformed PHC string", async () => {
    expect(await verifyPassword("correct horse battery", "nonsense")).toBe(false);
  });

  it("a password signs in whether typed as NFC or NFD", async () => {
    const password = "كلمةسرّطويلةé1";
    const phc = await hashPassword(password.normalize("NFD"));
    expect(await verifyPassword(password.normalize("NFC"), phc)).toBe(true);
  });
});

describe("checkPassword", () => {
  it("11 code points is too_short (Arabic counted by code point)", () => {
    expect(Array.from("أبجدهوزحطيك")).toHaveLength(11);
    expect(checkPassword("أبجدهوزحطيك")).toBe("too_short");
  });

  it("12 code points is long enough", () => {
    expect(checkPassword("أبجدهوزحطيكل")).toBe("ok");
  });

  it("q1w2e3r4t5y6 is breached", () => {
    expect(checkPassword("q1w2e3r4t5y6")).toBe("breached");
  });

  it("1,025 characters is too_long, 1,024 is not", () => {
    expect(checkPassword("a".repeat(1025))).toBe("too_long");
    expect(checkPassword("xK9#" + "a".repeat(1020))).toBe("ok");
  });

  it("a random 16-char string is ok", () => {
    expect(checkPassword("j7Kd-92pQx_Lm4Zr")).toBe("ok");
  });
});

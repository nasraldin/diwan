import { describe, expect, it } from "vitest";

import { hashToken, newToken } from "./tokens.js";

describe("tokens", () => {
  it.each([
    ["access", "dwa_"],
    ["refresh", "dwr_"],
    ["device", "dwd_"],
  ] as const)("a %s token starts with %s and is 47 characters", (kind, prefix) => {
    const token = newToken(kind);
    expect(token.startsWith(prefix)).toBe(true);
    expect(token).toHaveLength(47);
    expect(token).toMatch(new RegExp(`^${prefix}[A-Za-z0-9_-]{43}$`));
  });

  it("tokens are unique", () => {
    expect(newToken("access")).not.toBe(newToken("access"));
  });

  it("hash is 64 lowercase hex characters and stable", () => {
    const token = newToken("refresh");
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

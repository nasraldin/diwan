import { createHash, randomBytes } from "node:crypto";

const PREFIX = { access: "dwa_", refresh: "dwr_", device: "dwd_", enrollment: "dwe_" } as const;

export type TokenKind = keyof typeof PREFIX;

/** 32 random bytes as base64url with the kind's prefix: 47 characters in all. */
export function newToken(kind: TokenKind): string {
  return PREFIX[kind] + randomBytes(32).toString("base64url");
}

/** Tokens are stored only as this SHA-256 hex. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

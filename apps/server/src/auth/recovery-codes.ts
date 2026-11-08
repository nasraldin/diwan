import { createHash, randomBytes } from "node:crypto";

// Crockford base32: no I, L, O or U.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_COUNT = 10;
const CODE_CHARS = 10;

function newCode(): string {
  const bytes = randomBytes(CODE_CHARS);
  let chars = "";
  for (const byte of bytes) chars += ALPHABET.charAt(byte & 31);
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

/** Ten distinct codes of 50 bits each, as XXXXX-XXXXX. */
export function newRecoveryCodes(): string[] {
  const codes = new Set<string>();
  while (codes.size < CODE_COUNT) codes.add(newCode());
  return [...codes];
}

/** Accepts any case, spaces and hyphens; O reads as 0 and I or L as 1. Returns null if invalid. */
export function normaliseRecoveryCode(input: string): string | null {
  const chars = input.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (!new RegExp(`^[${ALPHABET}]{${String(CODE_CHARS)}}$`).test(chars)) return null;
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

export function hashRecoveryCode(normalised: string): string {
  return createHash("sha256").update(normalised, "utf8").digest("hex");
}

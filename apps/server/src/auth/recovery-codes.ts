import { createHmac, hkdfSync, randomBytes } from "node:crypto";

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
  const chars = input
    .toUpperCase()
    .replaceAll(/[\s-]/g, "")
    .replaceAll("O", "0")
    .replaceAll(/[IL]/g, "1");
  if (!new RegExp(`^[${ALPHABET}]{${String(CODE_CHARS)}}$`).test(chars)) return null;
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

const KEY_INFO = "diwan:recovery-code";
const KEY_BYTES = 32;

/**
 * The key recovery codes are hashed under: HKDF-SHA256 of the server secret key, no salt,
 * info `diwan:recovery-code`, 32 bytes. Derived once at start (docs/14 §3).
 */
export function deriveRecoveryCodeKey(secretKey: Buffer): Buffer {
  return Buffer.from(hkdfSync("sha256", secretKey, Buffer.alloc(0), KEY_INFO, KEY_BYTES));
}

/**
 * HMAC-SHA256 of a normalised code under {@link deriveRecoveryCodeKey}, as hex. Keyed, so the
 * stored hashes of 50-bit codes cannot be searched without the server secret key.
 */
export function hashRecoveryCode(normalised: string, key: Buffer): string {
  return createHmac("sha256", key).update(normalised, "utf8").digest("hex");
}

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Crockford base32: no I, L, O or U. 32 symbols, so `byte & 31` is uniform.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const GROUPS = 3;
const GROUP_CHARS = 4;
const CODE_CHARS = GROUPS * GROUP_CHARS;
const CODE = new RegExp(`^[${ALPHABET}]{${String(CODE_CHARS)}}$`);

/** A setup code is accepted for 60 minutes after the server prints it. */
export const SETUP_CODE_TTL_MS = 60 * 60_000;

const grouped = (chars: string): string =>
  Array.from({ length: GROUPS }, (_, group) =>
    chars.slice(group * GROUP_CHARS, (group + 1) * GROUP_CHARS),
  ).join("-");

/**
 * Accepts any case, spaces and hyphens; O reads as 0 and I or L as 1 (as recovery codes do).
 * Returns `XXXX-XXXX-XXXX`, or null when it cannot be a setup code.
 */
export function normaliseSetupCode(input: string): string | null {
  const chars = input
    .toUpperCase()
    .replaceAll(/[\s-]/g, "")
    .replaceAll("O", "0")
    .replaceAll(/[IL]/g, "1");
  return CODE.test(chars) ? grouped(chars) : null;
}

const hash = (normalised: string): Buffer =>
  createHash("sha256").update(normalised, "utf8").digest();

export interface SetupCodeOptions {
  /** The clock the expiry is measured on. */
  now: () => Date;
  /** Shows the code to the operator (stderr in Compose, the app's window embedded). */
  onSetupCode?: ((code: string, expiresAt: Date) => void) | undefined;
}

/**
 * The first-run setup code (docs/14): proof that whoever creates the owner from a client that
 * is not local can read the server's output. One per server start, made only while there is no
 * owner, valid for 60 minutes and once. The server keeps only its hash, in memory.
 */
export class SetupCode {
  readonly expiresAt: Date;
  private readonly hash: Buffer;
  private used = false;

  private constructor(codeHash: Buffer, expiresAt: Date) {
    this.hash = codeHash;
    this.expiresAt = expiresAt;
  }

  /** Makes a new code and hands it to `onSetupCode`, once. The plain code is not kept. */
  static create(options: SetupCodeOptions): SetupCode {
    const bytes = randomBytes(CODE_CHARS);
    let chars = "";
    for (const byte of bytes) chars += ALPHABET.charAt(byte & 31);
    const code = grouped(chars);
    const expiresAt = new Date(options.now().getTime() + SETUP_CODE_TTL_MS);
    const setup = new SetupCode(hash(code), expiresAt);
    options.onSetupCode?.(code, expiresAt);
    return setup;
  }

  /** Not used yet and not expired. */
  active(now: Date): boolean {
    return !this.used && now.getTime() < this.expiresAt.getTime();
  }

  /** The input is this code and it is still active; does not use it up. */
  matches(input: string, now: Date): boolean {
    if (!this.active(now)) return false;
    const normalised = normaliseSetupCode(input);
    return normalised !== null && timingSafeEqual(hash(normalised), this.hash);
  }

  /** Like {@link matches}, and uses the code up when it matches. */
  consume(input: string, now: Date): boolean {
    if (!this.matches(input, now)) return false;
    this.used = true;
    return true;
  }

  /** Keeps the hash out of any serialisation. */
  toJSON(): { expiresAt: string; used: boolean } {
    return { expiresAt: this.expiresAt.toISOString(), used: this.used };
  }
}

import { argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

import { isBreached } from "./breached.js";

const argon2Async = promisify(argon2);

const MEMORY = 65536;
const PASSES = 3;
const PARALLELISM = 4;
const SALT_BYTES = 16;
const TAG_BYTES = 32;

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 1024;

const PHC = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

function derive(password: string, salt: Buffer, tagLength: number): Promise<Buffer> {
  return argon2Async("argon2id", {
    message: password.normalize("NFC"),
    nonce: salt,
    parallelism: PARALLELISM,
    tagLength,
    memory: MEMORY,
    passes: PASSES,
  });
}

const b64 = (bytes: Buffer): string => bytes.toString("base64").replaceAll("=", "");

/** Hashes the NFC form of the password as an argon2id PHC string. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const tag = await derive(password, salt, TAG_BYTES);
  return `$argon2id$v=19$m=${String(MEMORY)},t=${String(PASSES)},p=${String(PARALLELISM)}$${b64(salt)}$${b64(tag)}`;
}

/** Recomputes the hash with the stored parameters; false for a wrong password or a malformed string. */
export async function verifyPassword(password: string, phc: string): Promise<boolean> {
  const match = PHC.exec(phc);
  if (!match) return false;
  const [, m, t, p, saltB64, tagB64] = match;
  if (
    m !== String(MEMORY) ||
    t !== String(PASSES) ||
    p !== String(PARALLELISM) ||
    saltB64 === undefined ||
    tagB64 === undefined
  ) {
    return false;
  }
  const salt = Buffer.from(saltB64, "base64");
  const expected = Buffer.from(tagB64, "base64");
  if (salt.length !== SALT_BYTES || expected.length !== TAG_BYTES) return false;
  const actual = await derive(password, salt, expected.length);
  return timingSafeEqual(actual, expected);
}

export type PasswordCheck = "ok" | "too_short" | "too_long" | "breached";

/** Length is counted in Unicode code points after NFC. */
export function checkPassword(password: string): PasswordCheck {
  const normalised = password.normalize("NFC");
  const length = Array.from(normalised).length;
  if (length < MIN_PASSWORD_LENGTH) return "too_short";
  if (length > MAX_PASSWORD_LENGTH) return "too_long";
  return isBreached(normalised) ? "breached" : "ok";
}

import { randomBytes } from "node:crypto";
import { link, readFile, rm, writeFile } from "node:fs/promises";

import { writeFileAtomic } from "./files.js";
import { ControlPlaneFailure } from "./status.js";

/** Length of the server secret key (AES-256), as in @diwan/server. */
export const SECRET_KEY_BYTES = 32;

/**
 * Encrypts small secrets with a key the OS keeps for this app. The desktop app implements it
 * with Electron's `safeStorage`, whose key lives in the macOS Keychain (docs/14 §1).
 */
export interface KeyProtector {
  /** Whether real OS protection is available (never a plain-text fallback). */
  isAvailable(): Promise<boolean>;
  encrypt(plainText: string): Promise<Buffer>;
  /** `shouldReEncrypt`: the OS rotated its key; store a fresh encryption. */
  decrypt(encrypted: Buffer): Promise<{ plainText: string; shouldReEncrypt: boolean }>;
}

function decodeKey(text: string): Buffer | null {
  const key = Buffer.from(text, "base64");
  return key.length === SECRET_KEY_BYTES && key.toString("base64") === text ? key : null;
}

async function readKey(path: string, protector: KeyProtector): Promise<Buffer | null> {
  let encrypted: Buffer;
  try {
    encrypted = await readFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new ControlPlaneFailure("secret_key_unreadable", null, "cannot read the key file", {
      cause: error,
    });
  }
  let decrypted: { plainText: string; shouldReEncrypt: boolean };
  try {
    decrypted = await protector.decrypt(encrypted);
  } catch (error) {
    throw new ControlPlaneFailure(
      "secret_key_unreadable",
      null,
      "the Keychain cannot decrypt the key file",
      { cause: error },
    );
  }
  const key = decodeKey(decrypted.plainText);
  if (key === null) {
    throw new ControlPlaneFailure("secret_key_unreadable", null, "the key file holds no valid key");
  }
  if (decrypted.shouldReEncrypt) {
    await writeFileAtomic(path, await protector.encrypt(decrypted.plainText));
  }
  return key;
}

/**
 * The server secret key that encrypts secrets at rest (docs/14 §3). Made once, on the first
 * run, and stored only encrypted by the {@link KeyProtector}. A key file that exists but cannot
 * be decrypted is an error, never a reason to make a new key: that would lose every secret the
 * old key encrypted. The key is never logged.
 */
export async function loadOrCreateSecretKey(
  path: string,
  protector: KeyProtector,
): Promise<Buffer> {
  let available: boolean;
  try {
    available = await protector.isAvailable();
  } catch (error) {
    throw new ControlPlaneFailure("secret_key_unavailable", null, "Keychain check failed", {
      cause: error,
    });
  }
  if (!available) {
    throw new ControlPlaneFailure("secret_key_unavailable", null, "no OS key protection");
  }
  const existing = await readKey(path, protector);
  if (existing !== null) return existing;

  const key = randomBytes(SECRET_KEY_BYTES);
  let encrypted: Buffer;
  try {
    encrypted = await protector.encrypt(key.toString("base64"));
  } catch (error) {
    throw new ControlPlaneFailure("secret_key_unavailable", null, "the Keychain cannot encrypt", {
      cause: error,
    });
  }
  // Write aside, then link into place: link fails if another process made the key first.
  const temporary = `${path}.${randomBytes(6).toString("hex")}.new`;
  await writeFile(temporary, encrypted, { mode: 0o600 });
  try {
    await link(temporary, path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    const winner = await readKey(path, protector);
    if (winner === null) throw error;
    return winner;
  } finally {
    await rm(temporary, { force: true });
  }
  return key;
}

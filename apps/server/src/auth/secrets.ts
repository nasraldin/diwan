import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import { SECRET_KEY_BYTES } from "../config.js";
import type { Database, Executor } from "../db/client.js";
import { secrets } from "../db/schema.js";

/** What a stored secret is for; part of the AAD, so a value cannot be moved to another use. */
export type SecretPurpose = "totp" | "totp_pending" | "code_host";

const ALGORITHM = "aes-256-gcm";
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

/**
 * Secrets the server must read back (TOTP secrets, code host tokens), encrypted at rest with
 * AES-256-GCM under the server secret key (docs/14 §3). Each value gets a random 12-byte nonce;
 * the 16-byte tag is appended to the ciphertext; the AAD is `diwan:<purpose>:<id>`.
 */
export class SecretStore {
  /** The first 16 hex characters of SHA-256(key): which key a row was written with. */
  readonly keyId: string;
  private readonly db: Database;
  private readonly key: Buffer;

  constructor(db: Database, key: Buffer) {
    if (key.length !== SECRET_KEY_BYTES) {
      throw new Error(`The secret key must be ${String(SECRET_KEY_BYTES)} bytes`);
    }
    this.db = db;
    this.key = key;
    this.keyId = createHash("sha256").update(key).digest("hex").slice(0, 16);
  }

  /** Encrypts and stores `plaintext`; returns the new secret's id. */
  async put(purpose: SecretPurpose, plaintext: Buffer, tx: Executor = this.db): Promise<string> {
    const id = randomUUID();
    const nonce = randomBytes(NONCE_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, nonce, { authTagLength: TAG_BYTES });
    cipher.setAAD(aad(purpose, id));
    const ciphertext = Buffer.concat([
      cipher.update(plaintext),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
    await tx.insert(secrets).values({ id, purpose, keyId: this.keyId, nonce, ciphertext });
    return id;
  }

  /** Reads and decrypts a secret. Throws if it is missing or cannot be decrypted with this key. */
  async get(id: string, tx: Executor = this.db): Promise<Buffer> {
    const [row] = await tx.select().from(secrets).where(eq(secrets.id, id));
    if (row === undefined) throw new Error(`Secret ${id} not found`);
    const sealed = row.ciphertext;
    try {
      const decipher = createDecipheriv(ALGORITHM, this.key, row.nonce, {
        authTagLength: TAG_BYTES,
      });
      decipher.setAAD(aad(row.purpose, id));
      decipher.setAuthTag(sealed.subarray(sealed.length - TAG_BYTES));
      return Buffer.concat([
        decipher.update(sealed.subarray(0, sealed.length - TAG_BYTES)),
        decipher.final(),
      ]);
    } catch (error) {
      const which =
        row.keyId === this.keyId
          ? ""
          : ` (written with key ${row.keyId}, this key is ${this.keyId})`;
      throw new Error(`Secret ${id} cannot be decrypted${which}`, { cause: error });
    }
  }

  async delete(id: string, tx: Executor = this.db): Promise<void> {
    await tx.delete(secrets).where(eq(secrets.id, id));
  }
}

function aad(purpose: string, id: string): Buffer {
  return Buffer.from(`diwan:${purpose}:${id}`, "utf8");
}

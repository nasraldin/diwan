import { randomBytes } from "node:crypto";

import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase, testLogger, type TestDatabase } from "../../test/database.js";
import { createDatabase, createPool } from "../db/client.js";
import { runMigrations } from "../db/migrate.js";
import { SecretStore } from "./secrets.js";
import { base32Encode } from "./totp.js";

let database: TestDatabase;
let pool: pg.Pool;
let store: SecretStore;
const key = randomBytes(32);

beforeAll(async () => {
  database = await createTestDatabase();
  pool = createPool(database.url, testLogger);
  await runMigrations(pool, testLogger);
  store = new SecretStore(createDatabase(pool), key);
});

afterAll(async () => {
  await pool.end();
  await database.drop();
});

async function storedRow(id: string) {
  const result = await pool.query<{
    purpose: string;
    key_id: string;
    nonce: Buffer;
    ciphertext: Buffer;
  }>("SELECT purpose, key_id, nonce, ciphertext FROM secrets WHERE id = $1", [id]);
  const row = result.rows[0];
  if (row === undefined) throw new Error(`no secret ${id}`);
  return row;
}

describe("SecretStore", () => {
  it("round-trips", async () => {
    const plaintext = randomBytes(20);
    const id = await store.put("totp", plaintext);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await store.get(id)).toEqual(plaintext);

    const row = await storedRow(id);
    expect(row.purpose).toBe("totp");
    expect(row.key_id).toBe(store.keyId);
    expect(store.keyId).toMatch(/^[0-9a-f]{16}$/);
    expect(row.nonce).toHaveLength(12);
    // Ciphertext plus the 16-byte GCM tag.
    expect(row.ciphertext).toHaveLength(plaintext.length + 16);
  });

  it("stored ciphertext contains neither the plaintext nor its base32", async () => {
    const plaintext = Buffer.from("JBSWY3DPEHPK3PXP-a-totp-secret");
    const id = await store.put("totp_pending", plaintext);
    const row = await storedRow(id);
    const stored = Buffer.concat([row.nonce, row.ciphertext]);
    expect(stored.includes(plaintext)).toBe(false);
    expect(stored.includes(Buffer.from(base32Encode(plaintext)))).toBe(false);
    expect(stored.toString("latin1")).not.toContain(base32Encode(plaintext));
  });

  it("another key cannot read it", async () => {
    const id = await store.put("code_host", Buffer.from("ghp_example"));
    const other = new SecretStore(createDatabase(pool), randomBytes(32));
    expect(other.keyId).not.toBe(store.keyId);
    await expect(other.get(id)).rejects.toThrow(/cannot be decrypted/);
  });

  it("refuses a value moved to another purpose (the AAD binds purpose and id)", async () => {
    const id = await store.put("totp_pending", Buffer.from("pending"));
    await pool.query("UPDATE secrets SET purpose = 'totp' WHERE id = $1", [id]);
    await expect(store.get(id)).rejects.toThrow(/cannot be decrypted/);
  });

  it("two puts of the same value differ", async () => {
    const plaintext = Buffer.from("same value");
    const [a, b] = await Promise.all([store.put("totp", plaintext), store.put("totp", plaintext)]);
    const [rowA, rowB] = await Promise.all([storedRow(a), storedRow(b)]);
    expect(rowA.nonce.equals(rowB.nonce)).toBe(false);
    expect(rowA.ciphertext.equals(rowB.ciphertext)).toBe(false);
  });

  it("deletes, after which get fails", async () => {
    const id = await store.put("totp", Buffer.from("gone soon"));
    await store.delete(id);
    await expect(store.get(id)).rejects.toThrow(/not found/);
  });

  it("refuses a key that is not 32 bytes", () => {
    expect(() => new SecretStore(createDatabase(pool), randomBytes(16))).toThrow(/32 bytes/);
  });
});

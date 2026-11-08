import { readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { MemoryKeyProtector, emptyDataDir } from "../../test/helpers.js";
import { type KeyProtector, loadOrCreateSecretKey } from "./secret-key.js";

const keyFile = async () => join(await emptyDataDir(), "secret-key.bin");

describe("loadOrCreateSecretKey", () => {
  it("makes a 32-byte key once, stores it only encrypted and owner-only, and reuses it", async () => {
    const path = await keyFile();
    const protector = new MemoryKeyProtector();
    const key = await loadOrCreateSecretKey(path, protector);
    expect(key).toHaveLength(32);
    const stored = await readFile(path);
    expect(stored.toString("latin1")).not.toContain(key.toString("base64"));
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect(await loadOrCreateSecretKey(path, protector)).toEqual(key);
  });

  it("refuses with secret_key_unavailable when the OS cannot protect it", async () => {
    const protector = new MemoryKeyProtector();
    protector.available = false;
    await expect(loadOrCreateSecretKey(await keyFile(), protector)).rejects.toMatchObject({
      code: "secret_key_unavailable",
    });
  });

  it("never replaces a key it cannot decrypt (another Keychain key, a damaged file)", async () => {
    const path = await keyFile();
    await loadOrCreateSecretKey(path, new MemoryKeyProtector());
    const before = await readFile(path);
    await expect(loadOrCreateSecretKey(path, new MemoryKeyProtector())).rejects.toMatchObject({
      code: "secret_key_unreadable",
    });
    expect(await readFile(path)).toEqual(before);
  });

  it("refuses a file that decrypts to something that is not a key", async () => {
    const path = await keyFile();
    const protector = new MemoryKeyProtector();
    await writeFile(path, await protector.encrypt("not-a-key"));
    await expect(loadOrCreateSecretKey(path, protector)).rejects.toMatchObject({
      code: "secret_key_unreadable",
    });
  });

  it("re-encrypts when the OS rotated its key", async () => {
    const path = await keyFile();
    const inner = new MemoryKeyProtector();
    const key = await loadOrCreateSecretKey(path, inner);
    const before = await readFile(path);
    const rotating: KeyProtector = {
      isAvailable: () => inner.isAvailable(),
      encrypt: (text) => inner.encrypt(text),
      decrypt: async (data) => ({ ...(await inner.decrypt(data)), shouldReEncrypt: true }),
    };
    expect(await loadOrCreateSecretKey(path, rotating)).toEqual(key);
    expect(await readFile(path)).not.toEqual(before);
    expect(await loadOrCreateSecretKey(path, inner)).toEqual(key);
  });

  it("gives every concurrent caller the same key", async () => {
    const path = await keyFile();
    const protector = new MemoryKeyProtector();
    const keys = await Promise.all(
      Array.from({ length: 8 }, () => loadOrCreateSecretKey(path, protector)),
    );
    for (const key of keys) expect(key).toEqual(keys[0]);
  });
});

import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  FileKeyStore,
  KeyStoreError,
  type KeyStore,
  MacKeychain,
  openKeyStore,
} from "./keystore.js";

const folders: string[] = [];
afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })),
  );
});

async function folder(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "diwan-keys-"));
  folders.push(path);
  return path;
}

async function roundTrip(store: KeyStore) {
  const value = 'MC4CAQAwBQYDK2VwBCIEI+secret/value="quoted" \nnext';
  expect(await store.get("key-test")).toBeNull();
  await store.set("key-test", value);
  expect(await store.get("key-test")).toBe(value);
  await store.set("key-test", "replaced");
  expect(await store.get("key-test")).toBe("replaced");
  await store.delete("key-test");
  expect(await store.get("key-test")).toBeNull();
  await expect(store.set("bad name; rm -rf", "x")).rejects.toThrow(KeyStoreError);
}

describe("FileKeyStore", () => {
  it("removes an incomplete write when the final key file cannot be replaced", async () => {
    const path = await folder();
    const store = new FileKeyStore(path);
    const account = "key-test";
    const keyFile = `${Buffer.from(account).toString("base64url")}.key`;
    await mkdir(join(path, keyFile));

    await expect(store.set(account, "new value")).rejects.toThrow();

    expect(await readdir(path)).toEqual([keyFile]);
    expect((await stat(join(path, keyFile))).isDirectory()).toBe(true);
  });

  it("stores values in files only the user can read", async () => {
    const path = await folder();
    const store = new FileKeyStore(join(path, "keys"));
    await roundTrip(store);
    await store.set("key-test", "value");
    const [file] = await readdir(join(path, "keys"));
    expect((await stat(join(path, "keys", file ?? ""))).mode & 0o777).toBe(0o600);
    expect((await stat(join(path, "keys"))).mode & 0o777).toBe(0o700);
  });
});

describe.skipIf(process.platform !== "darwin")("MacKeychain", () => {
  it("round-trips through a real (throwaway) keychain, the secret never in arguments", async () => {
    const path = join(await folder(), "test.keychain-db");
    execFileSync("security", ["create-keychain", "-p", "test", path]);
    try {
      execFileSync("security", ["unlock-keychain", "-p", "test", path]);
      const identity = new MacKeychain("dev.diwan.test.identity", path);
      const provider = new MacKeychain("dev.diwan.test.provider", path);
      await roundTrip(identity);
      await identity.set("shared-account", "runner identity");
      await provider.set("shared-account", "provider credential");

      await identity.delete("shared-account");

      expect(await identity.get("shared-account")).toBeNull();
      expect(await provider.get("shared-account")).toBe("provider credential");
    } finally {
      execFileSync("security", ["delete-keychain", path]);
    }
  });
});

describe("openKeyStore", () => {
  it("uses the OS keychain unless the file store is chosen", () => {
    expect(openKeyStore("keychain", "svc", "/tmp/x", "darwin")).toBeInstanceOf(MacKeychain);
    expect(openKeyStore("file", "svc", "/tmp/x", "darwin")).toBeInstanceOf(FileKeyStore);
    expect(() => openKeyStore("keychain", "svc", "/tmp/x", "win32")).toThrow(KeyStoreError);
  });
});

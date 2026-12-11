import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { runProgram } from "./program.js";

/**
 * Where the runner keeps secrets on its machine (docs/14 §1): its own private key and the
 * provider keys a run needs. Values never leave the machine and are never logged.
 */
export interface KeyStore {
  readonly kind: "keychain" | "file";
  /** The value, or null when there is none. */
  get(account: string): Promise<string | null>;
  set(account: string, value: string): Promise<void>;
  delete(account: string): Promise<void>;
}

/** A key store could not be used (no keychain tool, keychain locked, …). */
export class KeyStoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KeyStoreError";
  }
}

const ACCOUNT = /^[A-Za-z0-9._:/@-]{1,200}$/;

function checkAccount(account: string): void {
  if (!ACCOUNT.test(account)) throw new KeyStoreError(`Unusable key name: ${account}`);
}

/** Values are stored as base64, so no quoting or newline can change the command they are in. */
const encode = (value: string) => Buffer.from(value, "utf8").toString("base64");
const decode = (value: string) => Buffer.from(value.trim(), "base64").toString("utf8");

/**
 * The macOS Keychain through `security`. Writing goes through `security -i` on stdin, so the
 * secret never appears in a process's arguments (visible to `ps`).
 */
export class MacKeychain implements KeyStore {
  readonly kind = "keychain" as const;
  private readonly service: string;
  /** A keychain file instead of the user's default one (tests use a throwaway keychain). */
  private readonly keychain: string | undefined;

  constructor(service: string, keychain?: string) {
    this.service = service;
    this.keychain = keychain;
  }

  async get(account: string): Promise<string | null> {
    checkAccount(account);
    const result = await runProgram("security", [
      "find-generic-password",
      "-a",
      account,
      "-s",
      this.service,
      "-w",
      ...(this.keychain === undefined ? [] : [this.keychain]),
    ]);
    if (result.missing) throw new KeyStoreError("The macOS security tool is missing");
    // 44: the item could not be found.
    if (result.code === 44) return null;
    if (result.code !== 0) throw new KeyStoreError(`Keychain read failed: ${result.stderr.trim()}`);
    return decode(result.stdout);
  }

  async set(account: string, value: string): Promise<void> {
    checkAccount(account);
    const target = this.keychain === undefined ? "" : ` "${this.keychain.replaceAll('"', "")}"`;
    const command = `add-generic-password -U -a "${account}" -s "${this.service}" -l "Diwan runner" -w "${encode(value)}"${target}\n`;
    const result = await runProgram("security", ["-i"], { input: command });
    if (result.missing) throw new KeyStoreError("The macOS security tool is missing");
    // `security -i` reports a failed command on stderr but still exits 0.
    if (result.code !== 0 || /error|fail/i.test(result.stderr)) {
      throw new KeyStoreError(`Keychain write failed: ${result.stderr.trim()}`);
    }
  }

  async delete(account: string): Promise<void> {
    checkAccount(account);
    const result = await runProgram("security", [
      "delete-generic-password",
      "-a",
      account,
      "-s",
      this.service,
      ...(this.keychain === undefined ? [] : [this.keychain]),
    ]);
    if (result.code !== 0 && result.code !== 44) {
      throw new KeyStoreError(`Keychain delete failed: ${result.stderr.trim()}`);
    }
  }
}

/** The Secret Service (GNOME Keyring, KWallet) through `secret-tool`, which reads values on stdin. */
export class SecretServiceKeychain implements KeyStore {
  readonly kind = "keychain" as const;
  private readonly service: string;

  constructor(service: string) {
    this.service = service;
  }

  async get(account: string): Promise<string | null> {
    checkAccount(account);
    const result = await runProgram("secret-tool", [
      "lookup",
      "service",
      this.service,
      "account",
      account,
    ]);
    if (result.missing)
      throw new KeyStoreError("secret-tool is not installed (package libsecret-tools)");
    if (result.code !== 0 || result.stdout.trim() === "") return null;
    return decode(result.stdout);
  }

  async set(account: string, value: string): Promise<void> {
    checkAccount(account);
    const result = await runProgram(
      "secret-tool",
      ["store", "--label=Diwan runner", "service", this.service, "account", account],
      { input: encode(value) },
    );
    if (result.missing)
      throw new KeyStoreError("secret-tool is not installed (package libsecret-tools)");
    if (result.code !== 0) throw new KeyStoreError(`Keyring write failed: ${result.stderr.trim()}`);
  }

  async delete(account: string): Promise<void> {
    checkAccount(account);
    await runProgram("secret-tool", ["clear", "service", this.service, "account", account]);
  }
}

/**
 * Files readable only by this user (0600 in a 0700 folder). Only for a headless server with no
 * keychain, and only when chosen explicitly (`--key-store file`): anyone who can read the user's
 * files can read these.
 */
export class FileKeyStore implements KeyStore {
  readonly kind = "file" as const;
  private readonly folder: string;

  constructor(folder: string) {
    this.folder = folder;
  }

  private path(account: string): string {
    checkAccount(account);
    return join(this.folder, `${Buffer.from(account, "utf8").toString("base64url")}.key`);
  }

  async get(account: string): Promise<string | null> {
    const text = await readFile(this.path(account), "utf8").catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    });
    return text === null ? null : decode(text);
  }

  async set(account: string, value: string): Promise<void> {
    await mkdir(this.folder, { recursive: true, mode: 0o700 });
    const target = this.path(account);
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, encode(value), { mode: 0o600 });
      await rename(temporary, target);
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async delete(account: string): Promise<void> {
    await rm(this.path(account), { force: true });
  }
}

/** Service names in the keychain. */
export const KEYCHAIN_SERVICE = {
  /** The runner's own Ed25519 private key. */
  identity: "dev.diwan.runner",
  /** Provider keys runs need (C3 stores them here; `RunSpec.secrets` names them). */
  secrets: "dev.diwan.secrets",
} as const;

/** The OS keychain of this platform, or the file store when chosen explicitly. */
export function openKeyStore(
  kind: "keychain" | "file",
  service: string,
  fileFolder: string,
  platform: NodeJS.Platform = process.platform,
): KeyStore {
  if (kind === "file") return new FileKeyStore(join(fileFolder, service));
  if (platform === "darwin") return new MacKeychain(service);
  if (platform === "linux") return new SecretServiceKeychain(service);
  throw new KeyStoreError(
    `No keychain support on ${platform}; use --key-store file on a machine only you can sign in to`,
  );
}

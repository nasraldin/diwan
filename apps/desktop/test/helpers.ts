import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { inject } from "vitest";

import {
  EmbeddedControlPlane,
  type EmbeddedControlPlaneOptions,
} from "../src/control-plane/control-plane.js";
import type { KeyProtector } from "../src/control-plane/secret-key.js";
import type { ControlPlaneStatus } from "../src/control-plane/status.js";

/**
 * Stands in for the Keychain in Node tests (Electron's safeStorage needs Electron; the e2e
 * test uses the real one): AES-256-GCM under a key held in memory.
 */
export class MemoryKeyProtector implements KeyProtector {
  readonly key: Buffer;
  available = true;

  constructor(key: Buffer = randomBytes(32)) {
    this.key = key;
  }

  isAvailable(): Promise<boolean> {
    return Promise.resolve(this.available);
  }

  encrypt(plainText: string): Promise<Buffer> {
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, nonce);
    const body = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
    return Promise.resolve(Buffer.concat([nonce, cipher.getAuthTag(), body]));
  }

  decrypt(encrypted: Buffer): Promise<{ plainText: string; shouldReEncrypt: boolean }> {
    const decipher = createDecipheriv("aes-256-gcm", this.key, encrypted.subarray(0, 12));
    decipher.setAuthTag(encrypted.subarray(12, 28));
    const plainText = Buffer.concat([
      decipher.update(encrypted.subarray(28)),
      decipher.final(),
    ]).toString("utf8");
    return Promise.resolve({ plainText, shouldReEncrypt: false });
  }
}

/**
 * A new, empty folder under this run's test root, which global teardown cleans up, processes
 * included (real path: macOS /var is a symlink, and commands show real paths).
 */
export async function emptyDataDir(): Promise<string> {
  return realpathSync(await mkdtemp(join(inject("testRoot"), "cp-")));
}

export const GUARD_SOURCE = fileURLToPath(
  new URL("../src/control-plane/guard.ts", import.meta.url),
);

/** A control plane on `dataDir` the way the app builds one, with Node tests' runtime. */
export function testControlPlane(
  dataDir: string,
  overrides: Partial<EmbeddedControlPlaneOptions> = {},
): EmbeddedControlPlane {
  return new EmbeddedControlPlane({
    dataDir,
    runtime: { nodePath: process.execPath, guardPath: GUARD_SOURCE },
    temporalPath: inject("temporalPath"),
    embeddedEntry: fileURLToPath(import.meta.resolve("@diwan/server/embedded")),
    keyProtector: new MemoryKeyProtector(),
    logLevel: "debug",
    timing: {
      healthIntervalMs: 250,
      unhealthyAfter: 2,
      backoff: { initialMs: 100, maxMs: 1_000 },
    },
    ...overrides,
  });
}

/** Resolves with the first status for which `predicate` holds. */
export function waitForStatus(
  controlPlane: EmbeddedControlPlane,
  predicate: (status: ControlPlaneStatus) => boolean,
  timeoutMs = 90_000,
): Promise<ControlPlaneStatus> {
  return new Promise((resolve, reject) => {
    const current = controlPlane.status();
    if (predicate(current)) {
      resolve(current);
      return;
    }
    const timer = setTimeout(() => {
      unsubscribe();
      reject(new Error(`status not reached; last: ${JSON.stringify(controlPlane.status())}`));
    }, timeoutMs);
    const unsubscribe = controlPlane.subscribe((status) => {
      if (!predicate(status)) return;
      clearTimeout(timer);
      unsubscribe();
      resolve(status);
    });
  });
}

/** Every log file's text, joined (to prove what never reaches them). */
export async function allLogs(dataDir: string): Promise<string> {
  const dir = join(dataDir, "logs");
  const names = await readdir(dir);
  const texts = await Promise.all(names.map((name) => readFile(join(dir, name), "utf8")));
  return texts.join("\n");
}

export interface ProcessLine {
  pid: number;
  command: string;
}

/** Every process whose command line mentions `text` (a data folder): ours, by construction. */
export async function processesMentioning(text: string): Promise<ProcessLine[]> {
  const { execFile } = await import("node:child_process");
  const stdout = await new Promise<string>((resolve, reject) => {
    execFile(
      "ps",
      ["-ax", "-o", "pid=,command="],
      { maxBuffer: 16 * 1024 * 1024 },
      (error, out) => {
        if (error === null) resolve(out);
        else reject(new Error("ps failed", { cause: error }));
      },
    );
  });
  return stdout
    .split("\n")
    .map((line) => /^\s*(\d+)\s+(.*)$/.exec(line))
    .filter((match) => match !== null)
    .map((match) => ({ pid: Number(match[1]), command: match[2] ?? "" }))
    .filter((each) => each.command.includes(text) && each.pid !== process.pid);
}

/** Polls until `check` passes. */
export async function eventually<T>(
  check: () => Promise<T | undefined | false>,
  timeoutMs = 30_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value !== undefined && value !== false) return value;
    if (Date.now() > deadline) throw new Error("condition not met in time");
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

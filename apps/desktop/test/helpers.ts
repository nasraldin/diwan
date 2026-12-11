import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { copyFile, link, mkdir, mkdtemp, readdir, readFile, realpath } from "node:fs/promises";
import { realpathSync } from "node:fs";
import { basename, join } from "node:path";

import { inject } from "vitest";

import type { KeyProtector } from "../src/main/key-protector.js";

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

/** A fresh data folder for the real app. The node chooses its own port. */
export async function emptyAppDataDir(): Promise<string> {
  const dataDir = await emptyDataDir();
  const postgresArchive = process.env["APP_E2E_POSTGRES_ARCHIVE"];
  if (postgresArchive !== undefined) {
    const cache = join(dataDir, "node", "data", "cache");
    await mkdir(cache, { recursive: true });
    const source = await realpath(postgresArchive);
    const destination = join(cache, basename(postgresArchive));
    // The node only reads a verified archive. If replacement is needed it verifies a new
    // file and renames it into place. The extracted binaries and databases are per fixture.
    try {
      await link(source, destination);
    } catch (error) {
      if (!(error instanceof Error) || !("code" in error) || error.code !== "EXDEV") throw error;
      await copyFile(source, destination);
    }
  }
  return dataDir;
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

/** One `ps -o pid=,command=` line: leading spaces, pid, then the rest of the command. */
export function parsePsLine(line: string): ProcessLine | null {
  const trimmed = line.trimStart();
  if (trimmed === "") return null;
  const breakAt = trimmed.search(/\s/);
  if (breakAt <= 0) return null;
  const pid = Number(trimmed.slice(0, breakAt));
  if (!Number.isInteger(pid) || pid <= 0) return null;
  return { pid, command: trimmed.slice(breakAt).trimStart() };
}

/** Every process whose command line mentions `text` (a data folder): ours, by construction. */
export async function processesMentioning(text: string): Promise<ProcessLine[]> {
  const { execFile } = await import("node:child_process");
  const windows = process.platform === "win32";
  const command = windows ? "powershell.exe" : "/bin/ps";
  const args = windows
    ? [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        'Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:APP_TEST_PROCESS_ROOT) } | ForEach-Object { "$($_.ProcessId) $($_.CommandLine)" }',
      ]
    : ["-ax", "-o", "pid=,command="];
  const stdout = await new Promise<string>((resolve, reject) => {
    execFile(
      command,
      args,
      {
        maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, APP_TEST_PROCESS_ROOT: text },
      },
      (error, out) => {
        if (error === null) resolve(out);
        else reject(new Error("process inventory failed", { cause: error }));
      },
    );
  });
  return stdout
    .split("\n")
    .map(parsePsLine)
    .filter((each) => each !== null)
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

/** A native program that accepts any arguments and waits until signalled. */
export async function buildWaiter(dir: string): Promise<string> {
  const { execFile } = await import("node:child_process");
  const { writeFile } = await import("node:fs/promises");
  const source = join(dir, "waiter.c");
  const program = join(dir, "waiter");
  await writeFile(source, "#include <unistd.h>\nint main(void) { for (;;) pause(); }\n");
  await new Promise<void>((resolve, reject) => {
    execFile("cc", ["-O0", "-o", program, source], (error) => {
      if (error === null) resolve();
      else reject(new Error("cannot build the waiter", { cause: error }));
    });
  });
  return program;
}

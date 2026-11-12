import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { inject } from "vitest";

import {
  EmbeddedControlPlane,
  type EmbeddedControlPlaneOptions,
} from "../src/control-plane/control-plane.js";
import { dataLayout } from "../src/control-plane/layout.js";
import { freePort } from "../src/control-plane/processes.js";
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

/**
 * {@link emptyDataDir} for the real app (the e2e tests): its API port is recorded up front as
 * one the OS has free, so the app keeps that port instead of preferring 4310. Parallel runs
 * (other checkouts, the integration tests) then never compete for one fixed port, which would
 * move the API to another port between a test's two launches.
 *
 * So no e2e test exercises the first-run preference for 4310 itself: the preference rule is
 * covered by state.test.ts ("uses the preferred port when free, and another when it is taken")
 * and the 4310 default only by reading `PREFERRED_SERVER_PORT`.
 */
export async function emptyAppDataDir(): Promise<string> {
  const dataDir = await emptyDataDir();
  const layout = dataLayout(dataDir);
  await mkdir(layout.controlPlane, { recursive: true, mode: 0o700 });
  const state = { ports: { server: await freePort() } };
  await writeFile(layout.stateFile, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  return dataDir;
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
    // Any free port, never the app's fixed 4310: test runs (and other checkouts' runs, and the
    // app itself) start control planes side by side.
    preferredServerPort: null,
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
  const stdout = await new Promise<string>((resolve, reject) => {
    execFile(
      "/bin/ps",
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
  let result: T | undefined;
  const step = async (): Promise<boolean> => {
    const value = await check();
    if (value !== undefined && value !== false) {
      result = value;
      return false;
    }
    if (Date.now() > deadline) throw new Error("condition not met in time");
    await new Promise((resolve) => setTimeout(resolve, 200));
    return true;
  };
  const __poll_step = (): Promise<void> =>
    step().then((again) => (again ? __poll_step() : undefined));
  await __poll_step();
  return result as T;
}

/**
 * Builds a stand-in for initdb: a tiny native program, so `ps` shows exactly the argv it was
 * started with (a shell script would show `/bin/sh <script> …`). While `<program>.slow` exists
 * it creates the PGDATA folder its `--pgdata=` names (a first run that started) and then waits
 * forever; otherwise it runs `realInitdb` with the same arguments.
 */
export async function buildInitdbStandIn(dir: string, realInitdb: string): Promise<string> {
  const { execFile } = await import("node:child_process");
  const { writeFile } = await import("node:fs/promises");
  const source = join(dir, "initdb-stand-in.c");
  const program = join(dir, "initdb-stand-in");
  await writeFile(
    source,
    String.raw`#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
int main(int argc, char **argv) {
  char flag[4096];
  snprintf(flag, sizeof flag, "%s.slow", argv[0]);
  if (access(flag, F_OK) == 0) {
    for (int i = 1; i < argc; i++) {
      if (strncmp(argv[i], "--pgdata=", 9) == 0) {
        char version[4096];
        mkdir(argv[i] + 9, 0700);
        snprintf(version, sizeof version, "%s/PG_VERSION", argv[i] + 9);
        FILE *file = fopen(version, "w");
        if (file != NULL) { fputs("18\n", file); fclose(file); }
      }
    }
    for (;;) pause();
  }
  argv[0] = ${JSON.stringify(realInitdb)};
  execv(argv[0], argv);
  return 127;
}
`,
  );
  await new Promise<void>((resolve, reject) => {
    execFile("cc", ["-O0", "-o", program, source], (error) => {
      if (error === null) resolve();
      else reject(new Error("cannot build the initdb stand-in", { cause: error }));
    });
  });
  await writeFile(`${program}.slow`, "");
  return program;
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

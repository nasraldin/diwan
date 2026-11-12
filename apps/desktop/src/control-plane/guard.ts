#!/usr/bin/env node
/**
 * Runs one native program (Postgres, initdb, the Temporal dev server) on behalf of the control
 * plane, and makes sure it never outlives the app: when the parent's IPC channel closes — the
 * app quit, crashed or was killed with SIGKILL — or when this guard gets SIGTERM/SIGINT, it sends
 * the program its stop signal, then SIGKILL after the grace period, and exits with the program.
 *
 * Usage: node guard.js [--record <file>] <stop signal> <grace ms> <program> [args…]
 *
 * Right after the spawn the guard reads the program's start time (`ps -o lstart=`) and reports
 * `{ pid, startedAt }` to the app. With --record it first publishes `{ pid, startedAt, command }`
 * to <file> atomically (temporary file in the same folder, fsync, rename), so a later start can
 * find the program if the app and this guard both die. If either step fails, the guard stops
 * the program and exits non-zero: it never leaves a program it cannot account for. The guard
 * never deletes the record; the app that owns it does (each guard gets its own path).
 *
 * Self-contained (only `node:` imports, erasable TypeScript), so tests can run the source file
 * directly with Node's type stripping.
 */
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { closeSync, fsyncSync, openSync, renameSync, rmSync, writeSync } from "node:fs";
import { constants } from "node:os";
import { dirname } from "node:path";

/** Exit code when the start time could not be read or the record could not be published. */
const IDENTITY_FAILED = 70;
/** Exit code when the IPC channel to the app failed (the app died while we were reporting). */
const IPC_FAILED = 71;

const argv = process.argv.slice(2);
const record = argv[0] === "--record" ? argv[1] : undefined;
const [stopSignalArg, graceArg, program, ...args] = record === undefined ? argv : argv.slice(2);
const signals = constants.signals as Record<string, number | undefined>;

if (
  (argv[0] === "--record" && record === undefined) ||
  stopSignalArg === undefined ||
  signals[stopSignalArg] === undefined ||
  graceArg === undefined ||
  !/^\d+$/.test(graceArg) ||
  program === undefined
) {
  process.stderr.write(
    "usage: guard [--record <file>] <stop signal> <grace ms> <program> [args…]\n",
  );
  process.exit(64);
}

const stopSignal = stopSignalArg as NodeJS.Signals;
const graceMs = Number(graceArg);

/** The program, once spawned; the stop handlers below exist before it does. */
const running: { child?: ChildProcess } = {};
let stopping = false;
let killTimer: NodeJS.Timeout | undefined;
let forcedExitCode: number | undefined;

const childRunning = (): boolean =>
  running.child?.exitCode === null && running.child.signalCode === null;

/** Stops the program (stop signal, then SIGKILL); this guard exits when it has. */
const stop = (): void => {
  if (stopping) return;
  stopping = true;
  const { child } = running;
  // Nothing spawned (a signal before the spawn): leave now.
  if (child === undefined) process.exit(forcedExitCode ?? 0);
  // Exited already: its exit handler set the code, which must not be replaced here.
  if (!childRunning()) return;
  child.kill(stopSignal);
  killTimer = setTimeout(() => child.kill("SIGKILL"), graceMs);
};

/** Any IPC failure (EPIPE, ERR_IPC_CHANNEL_CLOSED): the app is gone; stop like on disconnect. */
const ipcFailed = (): void => {
  forcedExitCode ??= IPC_FAILED;
  stop();
};

// Installed before anything can throw: whatever happens next, the program gets stopped.
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
process.on("disconnect", stop);
// An asynchronous IPC write error is emitted on `process`; unhandled it would crash the guard
// and leave the program running.
process.on("error", ipcFailed);

/** Sends to the app if the channel is open; a failure stops the program instead of crashing. */
const report = (message: object): void => {
  if (process.send === undefined) return; // Started without an IPC channel (tests, manual runs).
  if (!process.connected) {
    ipcFailed();
    return;
  }
  try {
    process.send(message, undefined, {}, (error: Error | null) => {
      if (error !== null) ipcFailed();
    });
  } catch {
    ipcFailed();
  }
};

/** Writes `body` to `file` so readers see the whole record or none: temp, fsync, rename. */
function publish(file: string, body: string): void {
  const temporary = `${file}.${String(process.pid)}.tmp`;
  try {
    const fd = openSync(temporary, "wx", 0o600);
    try {
      writeSync(fd, body);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temporary, file);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
  try {
    const folder = openSync(dirname(file), "r");
    try {
      fsyncSync(folder);
    } finally {
      closeSync(folder);
    }
  } catch {
    // The rename is done; syncing the folder only makes it durable sooner.
  }
}

const child = spawn(program, args, { stdio: ["ignore", "inherit", "inherit"] });
running.child = child;
child.once("error", (error: NodeJS.ErrnoException) => {
  process.stderr.write(`guard: cannot start ${program}: ${error.code ?? error.message}\n`);
  process.exit(127);
});
child.once("exit", (code, signal) => {
  if (killTimer !== undefined) clearTimeout(killTimer);
  // The record is never removed here: only the app that owns it removes it, after this guard
  // exits. With the app gone, the next start's recovery reads it, sees the program is gone and
  // removes it; deleting it here could hit a newer guard's record (R12).
  process.exitCode = forcedExitCode ?? code ?? 128 + (signal === null ? 0 : (signals[signal] ?? 0));
  // Closing the channel lets this process end once the output is flushed.
  if (process.connected) process.disconnect?.();
});

const pid = child.pid;
if (pid !== undefined) {
  try {
    const startedAt = execFileSync("/bin/ps", ["-o", "lstart=", "-p", String(pid)], {
      env: { PATH: "/bin:/usr/bin", LC_ALL: "C" },
      encoding: "utf8",
    }).trim();
    if (startedAt === "") throw new Error("no start time");
    if (record !== undefined) {
      publish(record, JSON.stringify({ pid, startedAt, command: [program, ...args].join(" ") }));
    }
    report({ type: "spawned", pid, startedAt });
  } catch (error) {
    process.stderr.write(
      `guard: cannot record ${program}: ${(error as NodeJS.ErrnoException).code ?? String(error)}\n`,
    );
    forcedExitCode = IDENTITY_FAILED;
    stop();
  }
}

#!/usr/bin/env node
/**
 * Runs one native program (Postgres, the Temporal dev server) on behalf of the control plane,
 * and makes sure it never outlives the app: when the parent's IPC channel closes — the app quit,
 * crashed or was killed with SIGKILL — or when this guard gets SIGTERM/SIGINT, it sends the
 * program its stop signal, then SIGKILL after the grace period, and exits with the program.
 *
 * Usage: node guard.js [--record <file>] <stop signal> <grace ms> <program> [args…]
 *
 * With --record, the program's pid is written to <file> synchronously, right after the spawn,
 * so it is on disk before anything else can happen (the app then adds its start time).
 *
 * Self-contained (only `node:` imports, erasable TypeScript), so tests can run the source file
 * directly with Node's type stripping.
 */
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { constants } from "node:os";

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
  process.stderr.write("usage: guard <stop signal> <grace ms> <program> [args…]\n");
  process.exit(64);
}

const stopSignal = stopSignalArg as NodeJS.Signals;
const graceMs = Number(graceArg);

const child = spawn(program, args, { stdio: ["ignore", "inherit", "inherit"] });
if (record !== undefined && child.pid !== undefined) {
  writeFileSync(record, JSON.stringify({ pid: child.pid }), { mode: 0o600 });
}
let stopping = false;
let killTimer: NodeJS.Timeout | undefined;

const stop = (): void => {
  if (stopping) return;
  stopping = true;
  child.kill(stopSignal);
  killTimer = setTimeout(() => child.kill("SIGKILL"), graceMs);
};

child.once("spawn", () => {
  process.send?.({ type: "spawned", pid: child.pid });
});
child.once("error", (error: NodeJS.ErrnoException) => {
  process.stderr.write(`guard: cannot start ${program}: ${error.code ?? error.message}\n`);
  process.exit(127);
});
child.once("exit", (code, signal) => {
  if (killTimer !== undefined) clearTimeout(killTimer);
  process.exitCode = code ?? 128 + (signal === null ? 0 : (signals[signal] ?? 0));
  // Closing the channel lets this process end once the output is flushed.
  if (process.connected) process.disconnect?.();
});

process.on("SIGTERM", stop);
process.on("SIGINT", stop);
process.on("disconnect", stop);

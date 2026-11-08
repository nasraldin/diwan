import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";

import { writeFileAtomic } from "./files.js";
import { type ProcessIdentity, startTimeOf, terminateIdentified } from "./processes.js";
import type { RotatingLog } from "./rotating-log.js";

export interface ExitInfo {
  code: number | null;
  signal: NodeJS.Signals | null;
}

export interface Runtime {
  /** The Node.js binary that runs the guard and the API server (vendored in the app). */
  nodePath: string;
  /** `guard.js` (or its `.ts` source under Node's type stripping, in tests). */
  guardPath: string;
}

export interface GuardedOptions extends Runtime {
  program: string;
  args: readonly string[];
  /** What stops the program cleanly (Postgres: SIGINT, fast shutdown). */
  stopSignal: NodeJS.Signals;
  /** How long a clean stop may take before SIGKILL. */
  graceMs: number;
  env: NodeJS.ProcessEnv;
  /** Gets the program's stdout and stderr. */
  log: RotatingLog;
  /**
   * The argument (whole words) that ties this run to its data folder, e.g. `-D <pgdata>`; with
   * the program and start time it identifies the process before any signal is sent to it.
   */
  marker: string | null;
  /**
   * A file that holds the program's pid from the moment it is spawned (the guard writes it
   * synchronously), then its start time too, so a later start can find it if both the app and
   * the guard were killed. Removed once the program has exited.
   */
  record?: string;
}

export interface GuardedProcess {
  /** The program's own pid, once it started. */
  readonly pid: Promise<number>;
  /** The guard's pid. */
  readonly guardPid: Promise<number>;
  /** Who the program is (pid, start time, program, marker), once it started. */
  readonly identity: Promise<ProcessIdentity>;
  readonly exited: Promise<ExitInfo>;
  /** Whether it has exited. */
  readonly done: boolean;
  /** Stops cleanly through the guard; SIGKILLs both if that takes too long. */
  stop(): Promise<ExitInfo>;
}

/**
 * Starts a program under the guard (./guard.ts): if this process dies, even by SIGKILL, the
 * guard sees its IPC channel close and stops the program, so no Postgres or Temporal outlives
 * the app.
 */
export function spawnGuarded(options: GuardedOptions): GuardedProcess {
  const guard = spawn(
    options.nodePath,
    [
      options.guardPath,
      ...(options.record === undefined ? [] : ["--record", options.record]),
      options.stopSignal,
      String(options.graceMs),
      options.program,
      ...options.args,
    ],
    { stdio: ["ignore", "pipe", "pipe", "ipc"], env: options.env },
  );
  guard.stdout?.on("data", (chunk: Buffer) => options.log.write(chunk));
  guard.stderr?.on("data", (chunk: Buffer) => options.log.write(chunk));

  let done = false;
  let identity: Promise<ProcessIdentity> | undefined;
  /**
   * The guard is gone. Normally its program went first; if the guard itself was killed, the
   * program is still running with nobody watching it, so stop it from here (after checking the
   * pid still belongs to it). `exited` resolves only once the program is gone too.
   */
  const reapProgram = async (): Promise<void> => {
    if (identity === undefined) return;
    // Checked against the identity before every signal: a reused pid is never touched.
    await terminateIdentified(await identity, [[options.stopSignal, options.graceMs]]);
  };
  const exited = new Promise<ExitInfo>((resolve) => {
    const finish = (info: ExitInfo) => {
      void reapProgram()
        .catch(() => undefined)
        .then(async () => {
          if (options.record !== undefined) await rm(options.record, { force: true });
        })
        .catch(() => undefined)
        .then(() => {
          done = true;
          resolve(info);
        });
    };
    guard.once("exit", (code, signal) => {
      finish({ code, signal });
    });
    guard.once("error", () => {
      finish({ code: 127, signal: null });
    });
  });
  const pid = new Promise<number>((resolve, reject) => {
    guard.on("message", (message: unknown) => {
      const { type, pid: spawned } = (message ?? {}) as { type?: unknown; pid?: unknown };
      if (type === "spawned" && typeof spawned === "number") {
        identity = startTimeOf(spawned).then(async (startedAt) => {
          const known = {
            pid: spawned,
            program: options.program,
            marker: options.marker,
            startedAt,
          };
          if (options.record !== undefined) {
            await writeFileAtomic(options.record, JSON.stringify(known)).catch(() => undefined);
          }
          return known;
        });
        resolve(spawned);
      }
    });
    void exited.then(() => {
      reject(new Error(`${options.program} exited before it started`));
    });
  });
  // Callers that only await `exited` must not see an unhandled rejection.
  pid.catch(() => undefined);

  return {
    pid,
    identity: pid.then(() => identity ?? Promise.reject(new Error("not started"))),
    guardPid: Promise.resolve(guard.pid ?? -1),
    exited,
    get done() {
      return done;
    },
    async stop() {
      if (done) return exited;
      guard.kill("SIGTERM");
      const timeout = new Promise<null>((resolve) => {
        setTimeout(() => {
          resolve(null);
        }, options.graceMs + 5_000).unref();
      });
      const result = await Promise.race([exited, timeout]);
      if (result !== null) return result;
      if (identity !== undefined) await terminateIdentified(await identity, []);
      guard.kill("SIGKILL");
      return exited;
    },
  };
}

/** The environment for native children: no Electron or Node switches leak into them. */
export function childEnvironment(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LC_ALL: "C" };
  for (const name of ["HOME", "TMPDIR", "USER"]) {
    const value = process.env[name];
    if (value !== undefined) env[name] = value;
  }
  return { ...env, ...extra };
}

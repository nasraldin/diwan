import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { join } from "node:path";

import { type ProcessIdentity, commandLine, terminateIdentified } from "./processes.js";
import { ControlPlaneFailure } from "./status.js";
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
   * Where the guard publishes its record (pid, start time, exact command line) right after the
   * spawn, so a later start can find the program if both the app and the guard were killed. Each
   * guard gets its own file, `<dir>/<name>.<random id>.json`, so no two guards ever share one;
   * this app removes it after the guard has exited, and the guard never does.
   */
  record?: { dir: string; name: string };
}

export interface GuardedProcess {
  /** The program's own pid, once it started. */
  readonly pid: Promise<number>;
  /** The guard's pid. */
  readonly guardPid: Promise<number>;
  /** This guard's own record file, when it has one. */
  readonly recordPath: string | undefined;
  /** Who the program is (pid, exact command line, start time), once it started. */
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
  const recordPath =
    options.record === undefined
      ? undefined
      : join(options.record.dir, `${options.record.name}.${randomUUID()}.json`);
  const guard = spawn(
    options.nodePath,
    [
      options.guardPath,
      ...(recordPath === undefined ? [] : ["--record", recordPath]),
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
  let identity: ProcessIdentity | undefined;
  /**
   * The guard is gone. Normally its program went first; if the guard itself was killed, the
   * program is still running with nobody watching it, so stop it from here (after checking the
   * pid still belongs to it). `exited` resolves only once the program is gone too.
   */
  const reapProgram = async (): Promise<void> => {
    if (identity === undefined) return;
    // Checked against the identity before every signal: a reused pid is never touched.
    await terminateIdentified(identity, [[options.stopSignal, options.graceMs]]);
  };
  const exited = new Promise<ExitInfo>((resolve) => {
    const finish = (info: ExitInfo) => {
      void reapProgram()
        .catch(() => undefined)
        .then(async () => {
          // Ours alone (a unique path), and the guard has exited: safe to remove.
          if (recordPath !== undefined) await rm(recordPath, { force: true });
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
  const command = commandLine(options.program, options.args);
  const started = new Promise<ProcessIdentity>((resolve, reject) => {
    guard.on("message", (message: unknown) => {
      const { type, pid: spawned, startedAt } = (message ?? {}) as Record<string, unknown>;
      if (type === "spawned" && typeof spawned === "number" && typeof startedAt === "string") {
        // The guard read the start time itself, before reporting: the identity is complete.
        identity = { pid: spawned, command, startedAt };
        resolve(identity);
      }
    });
    void exited.then(() => {
      reject(
        new ControlPlaneFailure(
          "start_failed",
          null,
          `${options.program} exited before it started`,
        ),
      );
    });
  });
  // A program that cannot start surfaces once, through `exited` and the caller's own start
  // error; these derived promises must never become unhandled rejections.
  started.catch(() => undefined);
  const pid = started.then((known) => known.pid);
  pid.catch(() => undefined);

  return {
    recordPath,
    pid,
    identity: started,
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
      if (identity !== undefined) await terminateIdentified(identity, []);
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

import { spawn } from "node:child_process";

import { isAlive, terminate } from "./processes.js";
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
}

export interface GuardedProcess {
  /** The program's own pid, once it started. */
  readonly pid: Promise<number>;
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
  let childPid: number | undefined;
  const exited = new Promise<ExitInfo>((resolve) => {
    guard.once("exit", (code, signal) => {
      done = true;
      resolve({ code, signal });
    });
    guard.once("error", () => {
      done = true;
      resolve({ code: 127, signal: null });
    });
  });
  const pid = new Promise<number>((resolve, reject) => {
    guard.on("message", (message: unknown) => {
      const { type, pid: spawned } = (message ?? {}) as { type?: unknown; pid?: unknown };
      if (type === "spawned" && typeof spawned === "number") {
        childPid = spawned;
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
      if (childPid !== undefined && isAlive(childPid)) await terminate(childPid, []);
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

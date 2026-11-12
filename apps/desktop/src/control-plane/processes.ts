import { execFile } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";

/** Whether a process with this pid exists (and may be signalled by us). */
export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it exists but belongs to someone else.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function ps(pid: number, field: "command" | "lstart"): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      "/bin/ps",
      // -ww: never truncate the command line.
      ["-ww", "-o", `${field}=`, "-p", String(pid)],
      { env: { LC_ALL: "C" } },
      (error, stdout) => {
        const text = stdout.trim();
        resolve(error !== null || text === "" ? null : text);
      },
    );
  });
}

/** The full command line of a running process, or null when it is gone. */
export function commandOf(pid: number): Promise<string | null> {
  return ps(pid, "command");
}

/** When a process started, as `ps` prints it; with the pid it identifies one process. */
export function startTimeOf(pid: number): Promise<string | null> {
  return ps(pid, "lstart");
}

/** Waits until the process is gone; false when it is still there after `timeoutMs`. */
export async function waitForExit(pid: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  let exited = !isAlive(pid);
  const step = async (): Promise<boolean> => {
    if (!isAlive(pid)) {
      exited = true;
      return false;
    }
    if (Date.now() >= deadline) {
      exited = false;
      return false;
    }
    await sleep(50);
    return true;
  };
  const __poll_step = (): Promise<void> =>
    step().then((again) => (again ? __poll_step() : undefined));
  await __poll_step();
  return exited;
}

/**
 * Stops a process: each signal in turn, waiting its time before the next one. SIGKILL is
 * always the last resort. Resolves once the process is gone.
 */
export async function terminate(
  pid: number,
  steps: readonly (readonly [NodeJS.Signals, number])[],
): Promise<void> {
  for (const [signal, waitMs] of steps) {
    if (!isAlive(pid)) return;
    try {
      process.kill(pid, signal);
    } catch {
      return;
    }
    if (await waitForExit(pid, waitMs)) return;
  }
  if (!isAlive(pid)) return;
  try {
    process.kill(pid, "SIGKILL");
  } catch {
    return;
  }
  await waitForExit(pid, 5_000);
}

/** Whether nothing listens on this loopback port. */
export function isPortFree(port: number, host = "127.0.0.1"): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.unref();
    server.once("error", () => {
      resolve(false);
    });
    server.listen({ port, host, exclusive: true }, () => {
      server.close(() => {
        resolve(true);
      });
    });
  });
}

/** A port the OS has free on loopback right now. */
export function freePort(host = "127.0.0.1"): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.once("error", reject);
    server.listen({ port: 0, host, exclusive: true }, () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close(() => {
        resolve(port);
      });
    });
  });
}

/**
 * Who a process is, beyond its pid (pids are reused): its exact command line and its start time.
 * `command` is the argv we spawned it with, joined by spaces, which is how `ps -o command=`
 * prints it (macOS flattens argv that way). It is rebuilt from the exact program and arguments
 * we would start, never taken from what is found running. Signals go only to a process whose
 * command line equals it exactly and whose start time is the recorded one.
 *
 * Limits, both fail-safe or theoretical: `ps` prints the start time to the second and in local
 * time, so a time-zone change makes a stored identity stop matching (the process is then left
 * alone, never signalled); and two different argvs can flatten to the same text (a path with a
 * space versus two arguments), which cannot happen for argv we build ourselves.
 */
export interface ProcessIdentity {
  pid: number;
  command: string;
  /** `ps -o lstart=` with LC_ALL=C, captured when the process was started. */
  startedAt: string;
}

/** The command line `ps` shows for this program and argv. */
export const commandLine = (program: string, args: readonly string[]): string =>
  [program, ...args].join(" ");

/** Whether `identity.pid` is still exactly the process it names. */
export async function isSameProcess(identity: ProcessIdentity): Promise<boolean> {
  if (!isAlive(identity.pid)) return false;
  const [command, started] = await Promise.all([
    commandOf(identity.pid),
    startTimeOf(identity.pid),
  ]);
  return command === identity.command && started === identity.startedAt;
}

/**
 * {@link terminate} for a process known by its identity: before every signal, SIGKILL included,
 * it checks the pid still is that process, so a reused pid is never signalled.
 */
export async function terminateIdentified(
  identity: ProcessIdentity,
  steps: readonly (readonly [NodeJS.Signals, number])[],
): Promise<void> {
  for (const [signal, waitMs] of [...steps, ["SIGKILL", 5_000] as const]) {
    if (!(await isSameProcess(identity))) return;
    try {
      process.kill(identity.pid, signal);
    } catch {
      return;
    }
    if (await waitForExit(identity.pid, waitMs)) return;
  }
}

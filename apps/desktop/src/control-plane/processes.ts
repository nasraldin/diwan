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
      "ps",
      ["-o", `${field}=`, "-p", String(pid)],
      { env: { PATH: "/bin:/usr/bin", LC_ALL: "C" } },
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
  while (isAlive(pid)) {
    if (Date.now() >= deadline) return false;
    await sleep(50);
  }
  return true;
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
 * Who a process is, beyond its pid (pids are reused): the program it runs, one exact argument
 * that ties it to a data folder (`-D <pgdata>`, `--db-filename <db>`, `--pgdata=<pgdata>`), and
 * its start time when known. Signals go only to a process that still matches all three.
 */
export interface ProcessIdentity {
  pid: number;
  program: string;
  /** Must appear as whole words in its command line; null when the program alone identifies it. */
  marker: string | null;
  /** `ps -o lstart=` when it was identified; null when only the pid was recorded. */
  startedAt: string | null;
}

const startsWithWord = (text: string, word: string): boolean =>
  text === word || text.startsWith(`${word} `);

/**
 * Whether `command` (as `ps -o command=` prints it) runs `program` (first word, or second after
 * an interpreter such as `/bin/sh` for a script) and carries `marker` as whole words, not as a
 * prefix of a longer path (`/data` must not match `/data-other`).
 */
export function commandMatches(command: string, program: string, marker: string | null): boolean {
  const space = command.indexOf(" ");
  const runs =
    startsWithWord(command, program) ||
    (space > 0 && startsWithWord(command.slice(space + 1), program));
  if (!runs) return false;
  return marker === null || ` ${command} `.includes(` ${marker} `);
}

/** Whether `identity.pid` is still the process it names. */
export async function isSameProcess(identity: ProcessIdentity): Promise<boolean> {
  if (!isAlive(identity.pid)) return false;
  const [command, started] = await Promise.all([
    commandOf(identity.pid),
    identity.startedAt === null ? Promise.resolve(null) : startTimeOf(identity.pid),
  ]);
  if (command === null || !commandMatches(command, identity.program, identity.marker)) {
    return false;
  }
  return identity.startedAt === null || started === identity.startedAt;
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

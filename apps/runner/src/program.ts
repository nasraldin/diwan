import { execFile } from "node:child_process";

export interface ProgramResult {
  /** Null when the command could not be started (not installed) or timed out. */
  code: number | null;
  stdout: string;
  stderr: string;
  /** Set when the executable could not be started at all. */
  missing: boolean;
  timedOut: boolean;
}

export interface ProgramOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  /** Written to standard input, then closed. Without it stdin is closed at once. */
  input?: string;
  /** Most output kept per stream before the program counts as failed (default 4 MiB). */
  maxBuffer?: number;
}

/**
 * Runs a program without a shell and collects its output. Never throws for a non-zero exit, a
 * missing program or a timeout: the result says which.
 */
export function runProgram(
  command: string,
  args: readonly string[],
  options: ProgramOptions = {},
): Promise<ProgramResult> {
  return new Promise((resolve) => {
    const child = execFile(
      command,
      args,
      {
        cwd: options.cwd,
        env: options.env ?? process.env,
        timeout: options.timeoutMs ?? 10_000,
        // SIGKILL: a probe that ignores SIGTERM must not outlive its timeout.
        killSignal: "SIGKILL",
        maxBuffer: options.maxBuffer ?? 4 * 1024 * 1024,
        windowsHide: true,
        encoding: "utf8",
      },
      (error, stdout, stderr) => {
        if (error === null) {
          resolve({ code: 0, stdout, stderr, missing: false, timedOut: false });
          return;
        }
        const errno = error as NodeJS.ErrnoException & {
          code?: unknown;
          killed?: boolean;
          signal?: NodeJS.Signals | null;
        };
        const missing = errno.code === "ENOENT" || errno.code === "EACCES";
        const timedOut =
          errno.killed === true && errno.signal !== null && errno.signal !== undefined && !missing;
        resolve({
          code: typeof errno.code === "number" ? errno.code : null,
          stdout,
          stderr,
          missing,
          timedOut,
        });
      },
    );
    child.stdin?.on("error", () => undefined);
    child.stdin?.end(options.input ?? "");
  });
}

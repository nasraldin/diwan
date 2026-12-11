import { type ExecException, execFile } from "node:child_process";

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
  /** For fixed Windows interpreter arguments that already follow the interpreter's quoting rules. */
  windowsVerbatimArguments?: boolean;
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
    const finish = (error: ExecException | null, stdout: string, stderr: string): void => {
      if (error === null) {
        resolve({ code: 0, stdout, stderr, missing: false, timedOut: false });
        return;
      }
      const missing =
        error.code === "ENOENT" ||
        error.code === "EACCES" ||
        error.syscall?.startsWith("spawn") === true;
      const timedOut = error.killed === true && typeof error.signal === "string" && !missing;
      resolve({
        code: typeof error.code === "number" ? error.code : null,
        stdout,
        stderr,
        missing,
        timedOut,
      });
    };
    try {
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
          windowsVerbatimArguments: options.windowsVerbatimArguments,
          encoding: "utf8",
        },
        finish,
      );
      child.stdin?.on("error", () => undefined);
      child.stdin?.end(options.input ?? "");
    } catch (error) {
      // On Windows, Node can throw synchronously when CreateProcess rejects an executable.
      if (!(error instanceof Error && "syscall" in error && error.syscall === "spawn")) throw error;
      resolve({ code: null, stdout: "", stderr: "", missing: true, timedOut: false });
    }
  });
}

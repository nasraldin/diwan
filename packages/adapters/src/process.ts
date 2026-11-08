import { type ChildProcess, spawn } from "node:child_process";
import { createInterface } from "node:readline";

import type { OutputStream } from "./adapter.js";

/**
 * Some processes the agent started could not be signalled (permission denied) and may still be
 * running. The run fails with this reason instead of reporting a clean stop.
 */
export class ProcessGroupError extends Error {
  readonly pid: number;
  constructor(pid: number) {
    super(
      `Some processes this agent started (process group ${String(pid)}) could not be stopped: permission denied. Look for them with \`ps -g ${String(pid)}\` and stop them by hand.`,
    );
    this.name = "ProcessGroupError";
    this.pid = pid;
  }
}

/** How a process ended: an exit code, or the signal that killed it. */
export interface ExitStatus {
  code: number | null;
  signal: NodeJS.Signals | null;
}

export interface AgentProcessOptions {
  cwd: string;
  env: Readonly<Record<string, string>>;
}

/** One line of output, in the order the process wrote it on that stream. */
export interface OutputLine {
  stream: OutputStream;
  line: string;
}

const isWindows = process.platform === "win32";

/**
 * Output held for a reader that is not keeping up. Past it the process's stdout and stderr are
 * paused, so a chatty agent blocks on its own pipe instead of filling the runner's memory.
 */
export const OUTPUT_BUFFER_MAX_BYTES = 1024 * 1024;

/**
 * An agent CLI process with the lifecycle every adapter needs. It runs in its own process group,
 * so `interrupt` and `terminate` reach everything it started (shells, test runners, language
 * servers), not just the CLI itself.
 */
export class AgentProcess {
  readonly pid: number;
  /** Resolves when the process has exited and its output is fully read. */
  readonly exited: Promise<ExitStatus>;
  private readonly child: ChildProcess;
  private readonly queue: OutputLine[] = [];
  private queuedBytes = 0;
  private paused = false;
  /** Line readers still open; a closed one is never paused or resumed again. */
  private readonly readers = new Set<{ pause(): void; resume(): void }>();
  private wake: (() => void) | undefined;
  private openStreams = 2;
  private status: ExitStatus | undefined;
  /** Set as soon as the leader exits, before its output has drained. */
  private leaderExited = false;
  /**
   * Set once a probe found the process group empty. From then on its id may be reused by an
   * unrelated group, so it is never signalled again.
   */
  private groupGone = false;
  /** A group signal was refused (EPERM) while the leader was alive. */
  private denied = false;

  private constructor(child: ChildProcess) {
    if (child.pid === undefined) throw new Error("process has no pid");
    this.child = child;
    this.pid = child.pid;
    let drained: () => void = () => undefined;
    const outputDone = new Promise<void>((resolve) => {
      drained = resolve;
    });
    for (const [name, stream] of [
      ["stdout", child.stdout],
      ["stderr", child.stderr],
    ] as const) {
      if (stream === null) throw new Error(`process has no ${name}`);
      const lines = createInterface({ input: stream, crlfDelay: Infinity });
      this.readers.add(lines);
      lines.on("line", (line) => {
        this.queue.push({ stream: name, line });
        this.queuedBytes += line.length + 1;
        if (!this.paused && this.queuedBytes > OUTPUT_BUFFER_MAX_BYTES) {
          this.paused = true;
          for (const reader of this.readers) reader.pause();
        }
        this.notify();
      });
      lines.on("close", () => {
        this.readers.delete(lines);
        this.openStreams -= 1;
        if (this.openStreams === 0) drained();
        this.notify();
      });
    }
    const exit = new Promise<ExitStatus>((resolve) => {
      child.once("exit", (code, signal) => {
        this.leaderExited = true;
        resolve({ code, signal });
      });
    });
    this.exited = Promise.all([exit, outputDone]).then(([status]) => {
      this.status = status;
      this.notify();
      return status;
    });
  }

  /**
   * Starts `command` with `args` (no shell: arguments are never interpreted). Rejects when the
   * executable cannot be started at all (`ENOENT`, `EACCES`).
   */
  static start(
    command: string,
    args: readonly string[],
    options: AgentProcessOptions,
  ): Promise<AgentProcess> {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ["pipe", "pipe", "pipe"],
      // Its own process group on POSIX, so signals reach its children too.
      detached: !isWindows,
      windowsHide: true,
    });
    return new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("spawn", () => {
        child.off("error", reject);
        // Errors after spawn (a write to closed stdin) surface through write().
        child.on("error", () => undefined);
        resolve(new AgentProcess(child));
      });
    });
  }

  /** Output lines as they arrive; ends once the process has exited and both streams are drained. */
  async *output(): AsyncGenerator<OutputLine> {
    for (;;) {
      const next = this.queue.shift();
      if (next !== undefined) {
        this.queuedBytes -= next.line.length + 1;
        if (this.paused && this.queuedBytes < OUTPUT_BUFFER_MAX_BYTES / 2) {
          this.paused = false;
          for (const reader of this.readers) reader.resume();
        }
        yield next;
        continue;
      }
      if (this.status !== undefined && this.openStreams === 0) return;
      await new Promise<void>((resolve) => {
        this.wake = resolve;
      });
    }
  }

  /** Output read from the process and not yet taken by the reader, in characters. */
  get bufferedBytes(): number {
    return this.queuedBytes;
  }

  /** Writes to the process's standard input. */
  write(text: string): Promise<void> {
    const stdin = this.child.stdin;
    if (stdin === null || stdin.destroyed) return Promise.reject(new Error("stdin is closed"));
    return new Promise((resolve, reject) => {
      stdin.write(text, (error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  /** Closes standard input (end of the conversation for CLIs that read until EOF). */
  endInput(): void {
    this.child.stdin?.end();
  }

  /** Sends SIGINT to the whole group: most agent CLIs stop the current turn and exit cleanly. */
  interrupt(): void {
    this.signal("SIGINT");
  }

  /**
   * Ends the process and everything it started, even when the leader itself has already exited:
   * SIGTERM to the whole group, then SIGKILL to the group once `graceMs` has passed or as soon
   * as the leader is gone. A child that left the group on purpose (`setsid`) is out of reach.
   * Resolves with the leader's exit status.
   */
  async terminate(graceMs = 5_000): Promise<ExitStatus> {
    if (this.groupGone) return this.exited;
    this.signal("SIGTERM");
    // The leader is signalled directly too, whatever the group signal did.
    if (!this.leaderExited) this.child.kill("SIGTERM");
    const leader = this.leaderExited
      ? Promise.resolve()
      : new Promise<void>((resolve) => {
          this.child.once("exit", () => {
            resolve();
          });
        });
    await Promise.race([leader, new Promise((resolve) => setTimeout(resolve, graceMs).unref())]);
    // Whatever is left in the group (children that ignored SIGTERM, or outlived the leader).
    this.signal("SIGKILL");
    if (!this.leaderExited) this.child.kill("SIGKILL");
    // Paused readers would keep the streams open; the reader is going away.
    if (this.paused) {
      this.paused = false;
      for (const reader of this.readers) reader.resume();
    }
    const status = await this.exited;
    if (this.refused()) {
      // Now the leader is reaped, EPERM can no longer mean "only a zombie leader left": ask the
      // group once more. Empty: it was that zombie window after all. Members we may signal: kill
      // them. Still refused: members we may not signal remain; never report a clean stop.
      try {
        process.kill(-this.pid, 0);
        this.denied = false;
        this.signal("SIGKILL");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ESRCH") {
          this.denied = false;
          this.groupGone = true;
        }
      }
    }
    if (this.refused()) throw new ProcessGroupError(this.pid);
    return status;
  }

  /**
   * Signals the whole group, but only while it still has members. POSIX keeps a process group
   * (and so its id) while any member is alive, and an id is reused only after the group is gone:
   * probing with signal 0 right before each signal means a reused id is never hit. Once a probe
   * finds the group empty, it is marked gone for good.
   */
  private signal(signal: NodeJS.Signals): void {
    if (isWindows) {
      if (!this.leaderExited) this.child.kill(signal);
      return;
    }
    if (this.groupGone) return;
    if (this.leaderExited && !this.groupAlive()) {
      this.groupGone = true;
      return;
    }
    try {
      process.kill(-this.pid, signal);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ESRCH") {
        // The group is empty.
        if (this.leaderExited) this.groupGone = true;
        return;
      }
      if (code === "EPERM") {
        // After the leader's exit was reported, macOS answers EPERM for a group left with only
        // the exited leader: gone. While the leader lives it means a member we may not signal
        // (another uid, a sandbox denial): fail closed, terminate() reports it.
        if (this.leaderExited) this.groupGone = true;
        else this.denied = true;
        return;
      }
      throw error;
    }
  }

  /**
   * A group signal was refused while the leader lived, and the group is not known to be gone.
   * Read through a method: another terminate() running at the same time may change either.
   */
  private refused(): boolean {
    return this.denied && !this.groupGone;
  }

  /** True while the group has a live member (only asked after the leader's exit was reported). */
  private groupAlive(): boolean {
    try {
      process.kill(-this.pid, 0);
      return true;
    } catch {
      // ESRCH: empty. EPERM after the leader exited: only the exited leader is left.
      return false;
    }
  }

  private notify(): void {
    const wake = this.wake;
    this.wake = undefined;
    wake?.();
  }
}

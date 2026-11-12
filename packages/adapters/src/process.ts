import { type ChildProcess, spawn } from "node:child_process";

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

/** One stream's line that has not ended yet. */
interface PartialLine {
  stream: OutputStream;
  text: string;
  /** Part of this line was already handed out as a cut piece. */
  cutting: boolean;
}

/** How a process ended: an exit code, or the signal that killed it. */
export interface ExitStatus {
  code: number | null;
  signal: NodeJS.Signals | null;
}

/** Result of probing the agent process group with signal 0. */
type ProbeResult = "ok" | "ESRCH" | "EPERM";

/** Process-group liveness as far as this agent knows. */
type GroupState = "alive" | "denied" | "gone";

export interface AgentProcessOptions {
  cwd: string;
  env: Readonly<Record<string, string>>;
}

/** One line of output, in the order the process wrote it on that stream. */
export interface OutputLine {
  stream: OutputStream;
  line: string;
  /** Set on every piece of a line longer than OUTPUT_LINE_MAX_CHARS that had to be cut. */
  cut?: true;
}

const isWindows = process.platform === "win32";

/**
 * Output held for a reader that is not keeping up. Past it the process's stdout and stderr are
 * paused, so a chatty agent blocks on its own pipe instead of filling the runner's memory.
 */
export const OUTPUT_BUFFER_MAX_BYTES = 1024 * 1024;

/** How long terminate() waits for refused group members to be reaped before failing. */
const REAP_WAIT_MS = 1_000;

/**
 * Longest output line handed to the reader (1 Mi characters); a longer one arrives in pieces of
 * this length, each marked `cut`. Agent CLIs print whole JSON events per line, some large (file
 * contents), so this is generous while still bounding memory.
 */
export const OUTPUT_LINE_MAX_CHARS = 1024 * 1024;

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
  private readonly readers = new Set<NodeJS.ReadableStream>();
  /** Each stream's unfinished line. */
  private readonly partials = new Set<PartialLine>();
  private wake: (() => void) | undefined;
  private openStreams = 2;
  private status: ExitStatus | undefined;
  /** Set as soon as the leader exits, before its output has drained. */
  private leaderExited = false;
  /**
   * The process group, as far as we know:
   * - `alive`: may have members; signals go to the group (after a live probe once the leader
   *   has exited).
   * - `denied`: a signal was refused (EPERM) while the leader was alive, so a member we may not
   *   signal may be running. Sticky: only an ESRCH probe after the leader was reaped clears it.
   * - `gone`: empty. Its id may be reused by an unrelated group, so it is never signalled again.
   * Every change goes through {@link observe}.
   */
  private group: GroupState = "alive";

  private constructor(child: ChildProcess, exited: Promise<ExitStatus>) {
    if (child.pid === undefined) throw new Error("process has no pid");
    this.child = child;
    this.pid = child.pid;
    this.exited = exited;
  }

  /** Splits one chunk into queued lines / cut pieces and pauses when the buffer is full. */
  private onStreamData(state: PartialLine, chunk: string): void {
    this.queuedBytes += chunk.length;
    state.text += chunk;
    this.splitStreamBuffer(state);
    this.pauseIfOverCap();
    this.notify();
  }

  /** Consumes complete lines / over-long pieces from an unfinished stream buffer. */
  private splitStreamBuffer(state: PartialLine): void {
    for (;;) {
      const newline = state.text.indexOf("\n");
      const limit = OUTPUT_LINE_MAX_CHARS;
      if (newline > limit || (newline === -1 && state.text.length >= limit)) {
        // The line is longer than the limit: hand out a piece now, before its newline.
        this.cutPiece(state, limit);
        continue;
      }
      if (newline === -1) return;
      this.enqueueCompleteLine(state, newline);
    }
  }

  private enqueueCompleteLine(state: PartialLine, newline: number): void {
    const line = state.text.slice(0, newline);
    state.text = state.text.slice(newline + 1);
    this.queuedBytes -= 1;
    const text = line.endsWith("\r") ? line.slice(0, -1) : line;
    this.queuedBytes -= line.length - text.length;
    // The tail of a cut line is marked too; a cut that ended exactly at the newline has none.
    if (!(state.cutting && text === "")) {
      this.queue.push(
        state.cutting
          ? { stream: state.stream, line: text, cut: true }
          : { stream: state.stream, line: text },
      );
      this.queuedBytes += 1;
    }
    state.cutting = false;
  }

  private pauseIfOverCap(): void {
    if (this.queuedBytes <= OUTPUT_BUFFER_MAX_BYTES) return;
    // Over the cap with nothing queued, the reader could never drain what would let us
    // resume: hand out the unfinished lines as cut pieces first.
    if (!this.paused) {
      this.paused = true;
      for (const reader of this.readers) reader.pause();
    }
    this.ensureDrainable();
  }

  /** Wires stdout/stderr splitting and exit tracking; call once from {@link wrap}. */
  private watch(child: ChildProcess, drained: () => void): void {
    for (const [name, stream] of [
      ["stdout", child.stdout],
      ["stderr", child.stderr],
    ] as const) {
      if (stream === null) throw new Error(`process has no ${name}`);
      // Our own splitter, not readline: readline holds an unterminated line in full, however
      // long. Every piece handed out is at most OUTPUT_LINE_MAX_CHARS long (longer lines arrive
      // cut), and unfinished lines count toward the buffer cap like everything else.
      stream.setEncoding("utf8");
      this.readers.add(stream);
      const state: PartialLine = { stream: name, text: "", cutting: false };
      this.partials.add(state);
      stream.on("data", (chunk: string) => {
        this.onStreamData(state, chunk);
      });
      let ended = false;
      const end = () => {
        if (ended) return;
        ended = true;
        if (state.text !== "") this.cutPiece(state, state.text.length, state.cutting);
        this.partials.delete(state);
        this.readers.delete(stream);
        this.openStreams -= 1;
        if (this.openStreams === 0) drained();
        this.notify();
      };
      stream.once("end", end);
      stream.once("close", end);
      stream.once("error", end);
    }
  }

  /** Builds an {@link AgentProcess} around an already-spawned child (async work stays here). */
  private static wrap(child: ChildProcess): AgentProcess {
    let drained: () => void = () => undefined;
    const outputDone = new Promise<void>((resolve) => {
      drained = resolve;
    });
    const exit = new Promise<ExitStatus>((resolve) => {
      child.once("exit", (code, signal) => {
        resolve({ code, signal });
      });
    });
    const exited = Promise.all([exit, outputDone]).then(([status]) => status);
    const agent = new AgentProcess(child, exited);
    void exit.then(() => {
      agent.leaderExited = true;
      agent.notify();
    });
    void exited.then((status) => {
      agent.status = status;
      agent.notify();
    });
    agent.watch(child, drained);
    return agent;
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
        // Errors after spawn (a write to closed stdin) surface through write(); without these
        // listeners an EPIPE on a dying agent's stdin would be an unhandled 'error' event.
        child.on("error", () => undefined);
        child.stdin.on("error", () => undefined);
        resolve(AgentProcess.wrap(child));
      });
    });
  }

  private resumeIfDrained(): void {
    if (!this.paused || this.queuedBytes >= OUTPUT_BUFFER_MAX_BYTES / 2) return;
    this.paused = false;
    for (const reader of this.readers) reader.resume();
  }

  /**
   * Output lines as they arrive; ends once the process has exited and both streams are drained.
   * Pull iterator (not `async *` + `for (;;)` + `await`) so Sonar S9382 stays clean while
   * streaming behaviour matches the previous generator.
   */
  output(): AsyncGenerator<OutputLine, void, undefined> {
    const iterator: AsyncGenerator<OutputLine, void, undefined> = {
      next: (): Promise<IteratorResult<OutputLine, void>> => {
        const queued = this.queue.shift();
        if (queued !== undefined) {
          this.queuedBytes -= queued.line.length + 1;
          this.resumeIfDrained();
          return Promise.resolve({ value: queued, done: false });
        }
        if (this.status !== undefined && this.openStreams === 0) {
          return Promise.resolve({ value: undefined, done: true });
        }
        // Invariant: paused ⇒ something is queued. Nothing is, so the unfinished lines are what
        // holds the cap: hand them out as cut pieces, or resume when there are none, before waiting.
        if (this.paused) {
          this.ensureDrainable();
          return iterator.next();
        }
        return new Promise<void>((resolve) => {
          this.wake = resolve;
        }).then(() => iterator.next());
      },
      return: (): Promise<IteratorResult<OutputLine, void>> =>
        Promise.resolve({ value: undefined, done: true }),
      throw: (error: unknown): Promise<IteratorResult<OutputLine, void>> =>
        Promise.reject(error instanceof Error ? error : new Error(String(error))),
      [Symbol.asyncIterator]() {
        return iterator;
      },
      [Symbol.asyncDispose]: async (): Promise<void> => {
        await iterator.return();
      },
    };
    return iterator;
  }

  /** Restores "paused ⇒ queue not empty": cuts unfinished lines, or resumes the streams. */
  private ensureDrainable(): void {
    if (!this.paused || this.queue.length > 0) return;
    for (const partial of this.partials) {
      if (partial.text !== "") this.cutPiece(partial, partial.text.length);
    }
    if (this.queue.length === 0) {
      this.paused = false;
      for (const reader of this.readers) reader.resume();
    }
  }

  /**
   * Moves the first `length` characters of an unfinished line to the queue as a piece. A piece
   * cut before its newline is marked `cut` (as is the rest of that line later); `cut` false is
   * only for the final remainder of a stream that never had its line cut.
   */
  private cutPiece(state: PartialLine, length: number, cut = true): void {
    const piece = state.text.slice(0, length);
    state.text = state.text.slice(length);
    this.queue.push(
      cut
        ? { stream: state.stream, line: piece, cut: true }
        : { stream: state.stream, line: piece },
    );
    // A piece costs what it held, plus the separator the reader counts per line.
    this.queuedBytes += 1;
    if (cut) state.cutting = true;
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
    if (this.state() === "gone") return this.exited;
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
    if (this.state() === "denied") await this.reapDeniedGroup();
    // Members we may not signal may still run: never report a clean stop.
    if (this.state() === "denied") throw new ProcessGroupError(this.pid);
    return status;
  }

  private async reapDeniedGroup(): Promise<void> {
    // The leader is reaped. A member that just died is a zombie until launchd/init reaps it, and
    // macOS answers EPERM for a group of zombies, so ask again for a short while: ESRCH means
    // gone; members we may signal get SIGKILL; still refused at the end means members we may
    // not signal remain.
    const deadline = Date.now() + REAP_WAIT_MS;
    const step = async (): Promise<boolean> => {
      if (this.state() !== "denied" || Date.now() >= deadline) return false;
      if (this.probeAfterDenial() === "ok") process.kill(-this.pid, "SIGKILL");
      if (this.state() !== "denied") return false;
      await new Promise((resolve) => setTimeout(resolve, 25).unref());
      return true;
    };
    const poll = (): Promise<void> => step().then((again) => (again ? poll() : undefined));
    await poll();
  }

  /**
   * Signals the whole group, but only while it may still have members. POSIX keeps a process
   * group (and so its id) while any member is alive, and an id is reused only after the group is
   * gone: once the leader has exited, a live probe (signal 0) right before each signal means a
   * reused id is never hit.
   */
  private signal(signal: NodeJS.Signals): void {
    if (isWindows) {
      if (!this.leaderExited) this.child.kill(signal);
      return;
    }
    if (this.state() === "gone") return;
    if (this.leaderExited && this.probe() !== "ok") return;
    this.send(signal);
  }

  /** One group signal; its result goes through {@link observe}. */
  private send(signal: NodeJS.Signals): void {
    try {
      process.kill(-this.pid, signal);
      this.observe("ok");
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ESRCH" && code !== "EPERM") throw error;
      this.observe(code);
    }
  }

  /**
   * Probes the group after a refusal. Only ESRCH changes the state (to gone): a refusal is never
   * cleared by anything else, and a successful probe means members we may signal are left.
   */
  private probeAfterDenial(): ProbeResult {
    try {
      process.kill(-this.pid, 0);
      return "ok";
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ESRCH") {
        this.group = "gone";
        return "ESRCH";
      }
      if (code === "EPERM") return "EPERM";
      throw error;
    }
  }

  /** Probes the group (signal 0) and records what it says. */
  private probe(): ProbeResult {
    try {
      process.kill(-this.pid, 0);
      this.observe("ok");
      return "ok";
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ESRCH" && code !== "EPERM") throw error;
      this.observe(code);
      return code;
    }
  }

  /**
   * The only place the group state changes.
   * - ESRCH after the leader exited: gone. This alone ever marks the group gone or clears
   *   `denied`.
   * - EPERM, at any time: denied. It cannot tell a member we may not signal from anything else,
   *   so it never counts as gone (fail closed). The one benign case, the instant between the
   *   leader dying and Node reaping it, ends with the ESRCH probe terminate() makes after the
   *   exit is reported.
   * - ok: no change.
   */
  private observe(result: ProbeResult): void {
    if (this.group === "gone" || result === "ok") return;
    if (result === "ESRCH") {
      if (this.leaderExited) this.group = "gone";
      return;
    }
    this.group = "denied";
  }

  /** Read through a method: a terminate() running at the same time may change it. */
  private state(): GroupState {
    return this.group;
  }

  private notify(): void {
    const wake = this.wake;
    this.wake = undefined;
    wake?.();
  }
}

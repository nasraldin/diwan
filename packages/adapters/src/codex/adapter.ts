import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { RunSpec } from "@diwan/contracts";
import { z } from "zod";

import {
  type AdapterEvent,
  type AdapterInfo,
  type AgentAdapter,
  type RunContext,
  agentEnvironment,
} from "../adapter.js";
import { collectAsync } from "../async-iter.js";
import { AgentProcess, type ExitStatus, type OutputLine } from "../process.js";
import {
  type CodexUsage,
  CodexTurnMapper,
  parseCodexLine,
  summarise,
  usageEvent,
  usageSince,
} from "./events.js";
import { classifyFailure } from "./limits.js";
// The run-log joiner DIW-109 wrote for claude-code: the same rule holds for every adapter.
import { LogJoiner } from "../claude-code/lines.js";
import { JsonlAssembler } from "./lines.js";
import {
  SUPPORTED_CODEX_VERSION,
  UnsupportedCodexVersionError,
  assertSupportedCodexVersion,
  parseCodexVersion,
} from "./version.js";

/** How Codex may touch the machine. `danger-full-access` is never used by Diwan. */
export type CodexSandbox = "read-only" | "workspace-write";

export interface CodexAdapterOptions {
  /** The Codex executable; `codex` on PATH by default. */
  command?: string;
  /** `workspace-write` by default: the worktree (and temp) are writable, nothing else. */
  sandbox?: CodexSandbox;
  /** Network access for commands Codex runs in a `workspace-write` sandbox; off by default. */
  networkAccess?: boolean;
  /** The model; Codex's own default when not set. */
  model?: string;
  /** How long a paused turn may take to stop after SIGINT before it is terminated (10 s). */
  interruptGraceMs?: number;
  /** How long a stopped Codex gets after SIGTERM before SIGKILL (5 s). */
  graceMs?: number;
  /** For `detect()` and the version probe (10 s). */
  probeTimeoutMs?: number;
  /** The clock used to read reset times in limit messages. */
  now?: () => Date;
}

/** The Codex CLI is not on this machine's PATH (as the agent environment sees it). */
export class CodexNotInstalledError extends Error {
  constructor() {
    super(
      `Diwan can't find the Codex CLI on this machine. Install Codex CLI ${SUPPORTED_CODEX_VERSION} with \`npm install -g @openai/codex@${SUPPORTED_CODEX_VERSION}\`, then retry the run.`,
    );
    this.name = "CodexNotInstalledError";
  }
}

/** What the final message of every turn must look like (`--output-schema`). */
export const FINAL_MESSAGE_SCHEMA = {
  type: "object",
  properties: {
    status: {
      type: "string",
      enum: ["done", "question"],
      description:
        "done: the task is finished. question: you need the owner's decision before you can go on.",
    },
    message: {
      type: "string",
      description: "done: a short summary of what you did. question: your question for the owner.",
    },
  },
  required: ["status", "message"],
  additionalProperties: false,
} as const;

const FinalMessage = z.object({
  status: z.enum(["done", "question"]),
  message: z.string(),
});

/**
 * Appended to the task prompt. `codex exec` has no way to ask anyone mid-turn (it refuses every
 * approval and user-input request), so questions come back as the turn's final message.
 */
export const DIWAN_CODEX_NOTE = `

---
Diwan runs you without a terminal: nobody can answer you while you work, and approvals are off. Your final message must match the JSON schema you were given. Set "status" to "done" with a short summary when the task is finished, or to "question" with your question when you need the owner's decision before you can go on; the owner's answer arrives as your next message. Git metadata is read-only in your sandbox: Diwan commits your work in this worktree when the run ends.`;

const NOT_SIGNED_IN =
  "Codex isn't signed in on this machine, or its sign-in has expired. Run `codex login` on this machine, then retry the run.";

type Intent = "run" | "pause" | "stop";

/** A run's state that `send`, `pause` and `stop` change while its stream is running. */
class CodexRun {
  /** What the owner asked for last; `stop` wins over `pause`. */
  intent: Intent = "run";
  /** The current turn's process, while one runs. */
  agent: AgentProcess | undefined;
  /** The `codex --version` probe, while it runs. */
  probe: AgentProcess | undefined;
  /** Messages from `send` not yet delivered to Codex. */
  readonly inbox: string[] = [];
  /** `started` was reported. */
  started = false;
  /** The current turn was interrupted to deliver a message. */
  redirected = false;
  private wake: (() => void) | undefined;

  /** Read through a method: `send` sets it during any await. */
  isRedirected(): boolean {
    return this.redirected;
  }

  /** Read through a method: `send`, `pause` and `stop` change it during any await. */
  current(): Intent {
    return this.intent;
  }

  /** Resolves when a message arrives or the intent changes. */
  changed(): Promise<void> {
    return new Promise((resolve) => {
      this.wake = resolve;
    });
  }

  notify(): void {
    const wake = this.wake;
    this.wake = undefined;
    wake?.();
  }
}

interface TurnResult {
  mapper: CodexTurnMapper;
  exit: ExitStatus;
}

/**
 * The `codex` adapter (docs/06 §3): runs `codex exec --json` under {@link AgentProcess}, one
 * process per turn, and resumes the same Codex thread to deliver answers and redirects.
 */
export class CodexAdapter implements AgentAdapter {
  readonly id = "codex";
  /** This adapter's version, with the one Codex CLI version it supports. */
  readonly version = `1.0.0+codex-cli.${SUPPORTED_CODEX_VERSION}`;
  /** Codex keeps its sign-in and threads in `CODEX_HOME` (`~/.codex` when unset). */
  readonly envAllowlist = ["CODEX_HOME"] as const;

  private readonly command: string;
  private readonly sandbox: CodexSandbox;
  private readonly networkAccess: boolean;
  private readonly model: string | undefined;
  private readonly interruptGraceMs: number;
  private readonly graceMs: number;
  private readonly probeTimeoutMs: number;
  private readonly now: () => Date;
  private readonly runs = new Map<string, CodexRun>();

  constructor(options: CodexAdapterOptions = {}) {
    this.command = options.command ?? "codex";
    this.sandbox = options.sandbox ?? "workspace-write";
    this.networkAccess = options.networkAccess ?? false;
    this.model = options.model;
    this.interruptGraceMs = options.interruptGraceMs ?? 10_000;
    this.graceMs = options.graceMs ?? 5_000;
    this.probeTimeoutMs = options.probeTimeoutMs ?? 10_000;
    this.now = options.now ?? (() => new Date());
  }

  async detect(): Promise<AdapterInfo> {
    const env = agentEnvironment(process.env, this.envAllowlist, {});
    const version = await this.probe(["--version"], env);
    if (version === null) return { id: this.id, installed: false, version: null, signedIn: false };
    const status = await this.probe(["login", "status"], env);
    const said = status === null ? "" : `${status.stdout}${status.stderr}`;
    return {
      id: this.id,
      installed: true,
      version: parseCodexVersion(version.stdout),
      // Only a yes or no: the account it names is never read or logged.
      signedIn: status?.code === 0 && /logged in/i.test(said) && !/not logged in/i.test(said),
    };
  }

  start(spec: RunSpec, context: RunContext): AsyncIterable<AdapterEvent> {
    if (this.runs.has(spec.runId)) throw new Error(`Codex is already running run ${spec.runId}`);
    const run = new CodexRun();
    this.runs.set(spec.runId, run);
    return this.execute(spec, context, run);
  }

  send(runId: string, message: string): Promise<void> {
    return this.withRun(runId, (run) => {
      if (run.intent !== "run") {
        throw new Error(`Run ${runId} is ending; the message was not delivered`);
      }
      run.inbox.push(message);
      // A turn in progress is interrupted so the message lands now, not after the turn.
      // Bounded like a pause: SIGINT, then the process group is ended after the grace period,
      // so a Codex that ignores SIGINT can't hold the message back.
      if (run.agent !== undefined) {
        run.redirected = true;
        this.interruptThenTerminate(run.agent);
      }
      run.notify();
    });
  }

  pause(runId: string): Promise<void> {
    return this.withRun(runId, (run) => {
      if (run.intent === "run") run.intent = "pause";
      if (run.agent !== undefined) this.interruptThenTerminate(run.agent);
      run.notify();
    });
  }

  stop(runId: string): Promise<void> {
    return this.withRun(runId, async (run) => {
      run.intent = "stop";
      run.notify();
      await Promise.all([run.probe?.terminate(this.graceMs), run.agent?.terminate(this.graceMs)]);
    });
  }

  /** Runs `act` for a known run; a run the adapter does not know rejects (docs/03 §2.5). */
  private async withRun(
    runId: string,
    act: (run: CodexRun) => Promise<void> | void,
  ): Promise<void> {
    await act(this.known(runId));
  }

  private known(runId: string): CodexRun {
    const run = this.runs.get(runId);
    if (run === undefined) throw new Error(`Codex has no run ${runId}`);
    return run;
  }

  /** SIGINT ends Codex's turn cleanly (its thread stays resumable); terminate if it lingers. */
  private interruptThenTerminate(agent: AgentProcess): void {
    agent.interrupt();
    const timer = setTimeout(() => {
      void agent.terminate(this.graceMs).catch(() => undefined);
    }, this.interruptGraceMs);
    timer.unref();
    void agent.exited.then(() => {
      clearTimeout(timer);
    });
  }

  private *reportTurnFailure(
    context: RunContext,
    end: CodexTurnMapper["end"],
    lastError: string | null,
    exit: ExitStatus,
  ): Generator<AdapterEvent, "rate_limited" | "failed", undefined> {
    // The turn failed, or Codex exited without ending it.
    const message = end?.status === "failed" ? end.message : lastError;
    const failure =
      message === null ? { kind: "other" as const } : classifyFailure(message, this.now());
    if (failure.kind === "rate_limited") {
      yield {
        type: "rate_limited",
        payload: { resetAt: failure.resetAt?.toISOString() ?? null },
      };
      // Ends without `finished`: the runner pauses the run and Diwan falls back (docs/06 §6).
      return "rate_limited";
    }
    const auth = failure.kind === "auth";
    const detail =
      message === null
        ? `Codex exited (${exitText(exit)}) before it finished its turn. The run log has its output.`
        : `Codex stopped: ${summarise(context.redact(message))}`;
    yield {
      type: "error",
      payload: auth
        ? { message: NOT_SIGNED_IN, retryable: false }
        : { message: detail, retryable: true },
    };
    yield { type: "finished", payload: { outcome: "failed" } };
    return "failed";
  }

  private async *continueAfterTurn(
    context: RunContext,
    run: CodexRun,
    end: CodexTurnMapper["end"],
    final: z.infer<typeof FinalMessage> | null,
    threadId: string | null,
  ): AsyncGenerator<
    AdapterEvent,
    { kind: "redirect" | "wait"; input: string; threadId: string } | "done" | "pause",
    undefined
  > {
    // Done: its summary first. Every yield hands control to the reader, and `stop` or
    // `send` may land during any of them, so they are read again only after the last one.
    if (final?.status === "done") yield* activity(context.redact(final.message));
    if (run.current() === "stop") {
      yield { type: "finished", payload: { outcome: "cancelled" } };
      return "done";
    }
    if (run.inbox.length > 0) {
      // A message arrived during the turn or while its events were read (an answer or a
      // redirect): deliver it now instead of finishing.
      if (threadId === null) throw new Error("Codex did not report its thread id");
      return { kind: "redirect", input: run.inbox.splice(0).join("\n\n"), threadId };
    }
    // Interrupted for a pause: the stream ends without `finished` (docs/03 §2.5).
    if (end === undefined) return "pause";
    if (final === null || final.status === "done") {
      // Done (a turn with no final message has nothing to ask either). A pause that came
      // too late to interrupt the turn does not hide that the work is finished.
      yield { type: "finished", payload: { outcome: "succeeded" } };
      return "done";
    }

    yield this.question(final.message);
    // Wait for the answer, or for the run to be paused or stopped.
    const waitInbox = async (): Promise<boolean> => {
      if (run.inbox.length > 0 || run.current() !== "run") return false;
      await run.changed();
      return true;
    };
    const __poll_waitInbox = (): Promise<void> =>
      waitInbox().then((again) => (again ? __poll_waitInbox() : undefined));
    await __poll_waitInbox();
    const waited = run.current();
    if (waited === "stop") {
      yield { type: "finished", payload: { outcome: "cancelled" } };
      return "done";
    }
    if (waited === "pause") return "pause";
    if (threadId === null) throw new Error("Codex did not report its thread id");
    return { kind: "wait", input: run.inbox.splice(0).join("\n\n"), threadId };
  }

  private turnFailed(end: CodexTurnMapper["end"], run: CodexRun, after: Intent): boolean {
    if (end?.status === "failed") return true;
    return end === undefined && !run.isRedirected() && after !== "pause";
  }

  private *usageAndFinal(
    end: CodexTurnMapper["end"],
    mapper: CodexTurnMapper,
    usedBefore: CodexUsage | undefined,
  ): Generator<
    AdapterEvent,
    { final: z.infer<typeof FinalMessage> | null; usedBefore: CodexUsage | undefined },
    undefined
  > {
    if (end?.status !== "completed") return { final: null, usedBefore };
    let nextUsed = usedBefore;
    if (mapper.usage !== undefined) {
      yield usageEvent(usageSince(mapper.usage, usedBefore));
      nextUsed = mapper.usage;
    }
    return { final: readFinalMessage(end.finalMessage), usedBefore: nextUsed };
  }

  private async *runTurnLoop(
    context: RunContext,
    run: CodexRun,
    schemaFile: string,
    prompt: string,
  ): AsyncGenerator<AdapterEvent, void, undefined> {
    let threadId: string | null = null;
    // What the thread had used before this turn: Codex reports the thread's running total.
    let usedBefore: CodexUsage | undefined;
    let input = prompt;
    for (;;) {
      const intent = run.current();
      if (intent === "stop") {
        yield { type: "finished", payload: { outcome: "cancelled" } };
        return;
      }
      if (intent === "pause") return;

      run.redirected = false;
      const result: TurnResult = yield* this.turn(context, run, schemaFile, threadId, input);
      const { mapper, exit } = result;
      threadId = mapper.threadId ?? threadId;
      const end = mapper.end;
      const after = run.current();
      if (after === "stop") {
        yield { type: "finished", payload: { outcome: "cancelled" } };
        return;
      }

      if (this.turnFailed(end, run, after)) {
        yield* this.reportTurnFailure(context, end, mapper.lastError, exit);
        return;
      }

      const usage = yield* this.usageAndFinal(end, mapper, usedBefore);
      usedBefore = usage.usedBefore;
      const afterTurn:
        { kind: "redirect" | "wait"; input: string; threadId: string } | "done" | "pause" =
        yield* this.continueAfterTurn(context, run, end, usage.final, threadId);
      if (afterTurn === "done" || afterTurn === "pause") return;
      input = afterTurn.input;
      threadId = afterTurn.threadId;
    }
  }

  private async *execute(
    spec: RunSpec,
    context: RunContext,
    run: CodexRun,
  ): AsyncGenerator<AdapterEvent, void, undefined> {
    const onAbort = () => {
      run.intent = "stop";
      run.notify();
      void run.probe?.terminate(this.graceMs).catch(() => undefined);
      void run.agent?.terminate(this.graceMs).catch(() => undefined);
    };
    context.signal.addEventListener("abort", onAbort, { once: true });
    if (context.signal.aborted) onAbort();
    let schemaDir: string | undefined;
    try {
      if (run.intent === "stop") {
        yield { type: "finished", payload: { outcome: "cancelled" } };
        return;
      }
      if (run.intent === "pause") return;

      try {
        await this.checkVersion(context, run);
      } catch (error) {
        if (
          error instanceof UnsupportedCodexVersionError ||
          error instanceof CodexNotInstalledError
        ) {
          yield { type: "error", payload: { message: error.message, retryable: false } };
          yield { type: "finished", payload: { outcome: "failed" } };
          return;
        }
        throw error;
      }
      if (run.current() === "stop") {
        yield { type: "finished", payload: { outcome: "cancelled" } };
        return;
      }

      // Outside the worktree, so the checkpoint commit never picks it up.
      schemaDir = await mkdtemp(join(tmpdir(), "diwan-codex-"));
      const schemaFile = join(schemaDir, "final-message.schema.json");
      await writeFile(schemaFile, JSON.stringify(FINAL_MESSAGE_SCHEMA), { mode: 0o600 });
      yield* this.runTurnLoop(context, run, schemaFile, `${spec.prompt}${DIWAN_CODEX_NOTE}`);
    } finally {
      context.signal.removeEventListener("abort", onAbort);
      const agent = run.agent;
      run.agent = undefined;
      this.runs.delete(spec.runId);
      if (schemaDir !== undefined) await rm(schemaDir, { recursive: true, force: true });
      // Everything this turn started goes with it (docs/06 §3). Throws ProcessGroupError when
      // part of the group could not be stopped, which fails the run.
      if (agent !== undefined) await agent.terminate(this.graceMs);
    }
  }

  private question(text: string): AdapterEvent {
    return { type: "question", payload: { questionId: randomUUID(), text: text.trim() } };
  }

  /** One `codex exec` process: a new thread, or the next turn of `threadId`. */
  private async *turn(
    context: RunContext,
    run: CodexRun,
    schemaFile: string,
    threadId: string | null,
    input: string,
  ): AsyncGenerator<AdapterEvent, TurnResult, undefined> {
    const args = this.execArgs(context.workdir, schemaFile, threadId);
    const mapper = new CodexTurnMapper([context.workdir, await realpath(context.workdir)], (text) =>
      context.redact(text),
    );
    const agent = await this.spawn(args, context);
    run.agent = agent;
    try {
      // Checked after spawning: a stop or pause may have landed while it started.
      const intent = run.current();
      if (intent === "stop") void agent.terminate(this.graceMs).catch(() => undefined);
      else if (intent === "pause") this.interruptThenTerminate(agent);
      // The prompt goes through stdin, never argv (visible to `ps`, and length-limited).
      // `started` once the first turn's Codex is running (and registered), so a stop that
      // follows it really has a process to end.
      if (!run.started) {
        run.started = true;
        yield { type: "started", payload: { adapter: this.id, adapterVersion: this.version } };
      }
      // A write fails only when Codex has already exited; its exit and output say why.
      await agent.write(input).catch(() => undefined);
      agent.endInput();

      const lines = new JsonlAssembler();
      // Whole lines to the run log, so the runner's redaction sees each secret in one piece.
      const log = { stdout: new LogJoiner(), stderr: new LogJoiner() };
      yield* this.streamCodexOutput(context, agent, lines, log, mapper);
      const exit = await agent.exited;
      return { mapper, exit };
    } finally {
      run.agent = undefined;
      await agent.terminate(this.graceMs);
    }
  }

  private *mapLine(
    mapper: CodexTurnMapper,
    line: ReturnType<JsonlAssembler["push"]>[number],
  ): Generator<AdapterEvent> {
    if (line.kind === "skipped") return;
    const event = parseCodexLine(line.text);
    if (event !== null) yield* mapper.map(event);
  }

  /**
   * Pull-streams Codex process output into adapter events (no `for await` + `await` in source).
   */
  private streamCodexOutput(
    context: RunContext,
    agent: AgentProcess,
    lines: JsonlAssembler,
    log: { stdout: LogJoiner; stderr: LogJoiner },
    mapper: CodexTurnMapper,
  ): AsyncIterable<AdapterEvent> {
    const pieces = agent.output()[Symbol.asyncIterator]();
    const pending: AdapterEvent[] = [];
    let finished = false;

    const writeChunks = (stream: OutputLine["stream"], chunks: string[]): Promise<void> =>
      chunks.reduce<Promise<void>>(
        (prev, chunk) => prev.then(() => context.output(stream, chunk)),
        Promise.resolve(),
      );

    const fillFromPiece = async (piece: OutputLine): Promise<void> => {
      await writeChunks(piece.stream, log[piece.stream].push(piece));
      if (piece.stream !== "stdout") return;
      for (const line of lines.push(piece)) {
        pending.push(...this.mapLine(mapper, line));
      }
    };

    const fillFlush = async (): Promise<void> => {
      await writeChunks("stdout", log.stdout.flush());
      await writeChunks("stderr", log.stderr.flush());
      for (const line of lines.flush()) {
        pending.push(...this.mapLine(mapper, line));
      }
    };

    const takePending = (): AdapterEvent | undefined => pending.shift();

    return {
      [Symbol.asyncIterator]: () => {
        const iterator = {
          next: async (): Promise<IteratorResult<AdapterEvent>> => {
            const queued = takePending();
            if (queued !== undefined) {
              return { value: queued, done: false };
            }
            if (finished) {
              return { value: undefined, done: true };
            }
            const result = await pieces.next();
            if (result.done === true) {
              finished = true;
              await fillFlush();
            } else {
              await fillFromPiece(result.value);
            }
            const next = takePending();
            if (next !== undefined) {
              return { value: next, done: false };
            }
            if (finished) {
              return { value: undefined, done: true };
            }
            return iterator.next();
          },
        };
        return iterator;
      },
    };
  }

  private execArgs(workdir: string, schemaFile: string, threadId: string | null): string[] {
    const args = [
      "exec",
      "--json",
      // The owner's `config.toml` (MCP servers, plugin switches, notify, model, features) is not
      // read: policy decides what the agent may use. Sign-in still comes from CODEX_HOME, and so
      // do the owner's hooks.json and plugin skills there, which still load (docs/14 §2).
      "--ignore-user-config",
      "--sandbox",
      this.sandbox,
      "--cd",
      workdir,
      "--output-schema",
      schemaFile,
      "--config",
      'approval_policy="never"',
      "--config",
      `sandbox_workspace_write.network_access=${String(this.networkAccess)}`,
    ];
    if (this.model !== undefined) args.push("--model", this.model);
    if (threadId !== null) args.push("resume", threadId);
    args.push("-");
    return args;
  }

  private async spawn(args: readonly string[], context: RunContext): Promise<AgentProcess> {
    try {
      const agent = await AgentProcess.start(this.command, args, {
        cwd: context.workdir,
        env: context.env,
      });
      context.register(agent);
      return agent;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new CodexNotInstalledError();
      throw error;
    }
  }

  /** `codex --version` as an agent process of this run, so it is stopped with the run. */
  private async checkVersion(context: RunContext, run: CodexRun): Promise<void> {
    // Codex itself, in the worktree like every Codex start; `--version` reads nothing there.
    const agent = await this.spawn(["--version"], context);
    run.probe = agent;
    const timer = setTimeout(() => {
      void agent.terminate(this.graceMs).catch(() => undefined);
    }, this.probeTimeoutMs);
    timer.unref();
    try {
      agent.endInput();
      let output = "";
      const probePieces = await collectAsync(agent.output());
      await probePieces.reduce<Promise<void>>(
        (prev, piece) =>
          prev.then(async () => {
            await context.output(piece.stream, piece.line);
            if (piece.stream === "stdout" && output.length < 4_096) output += `${piece.line}\n`;
          }),
        Promise.resolve(),
      );
      await agent.exited;
      if (run.current() === "stop") return;
      assertSupportedCodexVersion(output);
    } finally {
      clearTimeout(timer);
      run.probe = undefined;
      await agent.terminate(this.graceMs);
    }
  }

  /** Runs a short Codex command for `detect()`; null when Codex is not installed. */
  private probe(
    args: readonly string[],
    env: Record<string, string>,
  ): Promise<{ code: number | null; stdout: string; stderr: string } | null> {
    return new Promise((resolve) => {
      execFile(
        this.command,
        args,
        { env, timeout: this.probeTimeoutMs, killSignal: "SIGKILL", maxBuffer: 64 * 1024 },
        (error, stdout, stderr) => {
          if (error !== null && (error as NodeJS.ErrnoException).code === "ENOENT") {
            resolve(null);
            return;
          }
          let code: number | null = 0;
          if (error !== null) code = typeof error.code === "number" ? error.code : null;
          resolve({ code, stdout, stderr });
        },
      );
    });
  }
}

/** The turn's final message, if it follows the schema; anything else counts as `done`. */
function readFinalMessage(text: string | null): z.infer<typeof FinalMessage> | null {
  if (text === null || text.trim() === "") return null;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { status: "done", message: text };
  }
  const parsed = FinalMessage.safeParse(json);
  if (!parsed.success) return { status: "done", message: text };
  if (parsed.data.status === "question" && parsed.data.message.trim() === "") {
    return { status: "done", message: "" };
  }
  return parsed.data;
}

function* activity(text: string): Generator<AdapterEvent> {
  const summary = summarise(text);
  if (summary !== "") yield { type: "activity", payload: { summary } };
}

function exitText(exit: ExitStatus): string {
  return exit.signal !== null ? `signal ${exit.signal}` : `exit code ${String(exit.code)}`;
}

import { execFile } from "node:child_process";
import { realpath } from "node:fs/promises";

import type { RunSpec } from "@diwan/contracts";

import {
  type AdapterEvent,
  type AdapterInfo,
  type AgentAdapter,
  agentEnvironment,
  type OutputStream,
  type RunContext,
} from "../adapter.js";
import { collectAsync } from "../async-iter.js";
import { AgentProcess, type ExitStatus, type OutputLine, ProcessGroupError } from "../process.js";
import { LineAssembler, LogJoiner } from "./lines.js";
import { type ClaudeSession, prepareSession } from "./session.js";
import { answerInput, ClaudeTranslator, type PendingQuestion } from "./translate.js";
import {
  ClaudeCodeVersionError,
  isSupportedClaudeCode,
  parseClaudeCodeVersion,
  SUPPORTED_CLAUDE_CODE,
} from "./version.js";

/** This adapter's own version (shown in Agents › Runners next to the CLI's). */
export const CLAUDE_CODE_ADAPTER_VERSION = "1.0.0";

/**
 * Permission modes the adapter can start Claude Code in (`--permission-mode`). Anything the mode
 * doesn't allow comes to the adapter as a permission prompt and is denied (fail closed, P3)
 * until runner-side policy decides them (DIW-402). `bypassPermissions` is not offered.
 */
export type ClaudePermissionMode = "default" | "acceptEdits" | "plan" | "dontAsk";

export interface ClaudeCodeAdapterOptions {
  /** The `claude` executable: a name looked up on the agent's PATH, or a path. */
  executable?: string;
  /**
   * `acceptEdits` by default: file edits inside the worktree go ahead, everything else that
   * needs approval is refused.
   */
  permissionMode?: ClaudePermissionMode;
  /** `--model`; Claude Code's own default when unset. */
  model?: string;
  /** How long an interrupted Claude Code gets to end its turn and exit before it is terminated. */
  interruptGraceMs?: number;
  /** How long `claude --version` and the sign-in check may take. */
  probeTimeoutMs?: number;
}

/**
 * Variables Claude Code reads beyond the base allow-list: its config folder and network setup.
 * API keys are not here: they reach the agent only as the run's secrets (`RunSpec.secrets`).
 */
const ENV_ALLOWLIST = [
  "CLAUDE_CONFIG_DIR",
  "HTTPS_PROXY",
  "HTTP_PROXY",
  "NO_PROXY",
  "https_proxy",
  "http_proxy",
  "no_proxy",
  "NODE_EXTRA_CA_CERTS",
] as const;

/**
 * Set for every run (code.claude.com/docs/en/env-vars): the CLI must not replace itself with an
 * untested version in the middle of an unattended run; a refused start must still end with a
 * result message that says why; and no auto memory, which lives outside the worktree and would
 * carry what one run wrote into the next one's system prompt (P1: git and the handoff note are
 * the state).
 */
const RUN_ENV = {
  DISABLE_AUTOUPDATER: "1",
  CLAUDE_CODE_STARTUP_FAILURE_RESULTS: "1",
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
} as const;

/** stderr lines kept to explain a crash. */
const STDERR_TAIL_LINES = 20;
const STDERR_LINE_MAX_CHARS = 500;

interface ClaudeRun {
  spec: RunSpec;
  context: RunContext;
  /** `claude --version`, while it runs. */
  probe: AgentProcess | undefined;
  /** The agent itself, once started. */
  agent: AgentProcess | undefined;
  /** Claude Code's stdin is open: it can still take messages and answers. */
  inputOpen: boolean;
  stopping: boolean;
  pausing: boolean;
  /** Questions waiting for the owner, oldest first. */
  questions: PendingQuestion[];
  /** Messages sent before the agent started; delivered right after the prompt. */
  early: string[];
  /** Interrupt requests sent so far, for unique request ids. */
  interrupts: number;
  /** The prompt and early messages are still being written: new messages queue behind them. */
  draining: boolean;
  /** Diwan's settings, MCP config and project instructions for this run. */
  session: ClaudeSession | undefined;
}

/** What `claude --version` said: its version (null when none), or nothing in time. */
type Probe = { version: string | null } | { timedOut: true };

/** What one run's output loop has seen. */
interface Outcome {
  /** The last turn ended without an error. */
  turnOk: boolean;
  /** The account's usage limit was hit: the run pauses (no `finished`). */
  limited: boolean;
  /** An error the agent reported, already emitted as an `error` event. */
  failed: boolean;
  stderr: string[];
}

/**
 * The `claude-code` adapter (docs/06 §3): Claude Code in headless mode, `claude -p` with
 * stream-json in and out, the way the Claude Agent SDK drives it. The prompt goes in as the first
 * stdin message; questions (`AskUserQuestion`) and permission prompts come back as
 * `can_use_tool` control requests through the stdio permission host, so a question can wait for
 * the owner's answer while the run stays alive (docs/03 §3.3).
 */
export class ClaudeCodeAdapter implements AgentAdapter {
  readonly id = "claude-code";
  readonly version = CLAUDE_CODE_ADAPTER_VERSION;
  readonly envAllowlist: readonly string[] = ENV_ALLOWLIST;
  private readonly executable: string;
  private readonly permissionMode: ClaudePermissionMode;
  private readonly model: string | undefined;
  private readonly interruptGraceMs: number;
  private readonly probeTimeoutMs: number;
  private readonly runs = new Map<string, ClaudeRun>();

  constructor(options: ClaudeCodeAdapterOptions = {}) {
    this.executable = options.executable ?? "claude";
    this.permissionMode = options.permissionMode ?? "acceptEdits";
    this.model = options.model;
    this.interruptGraceMs = options.interruptGraceMs ?? 10_000;
    this.probeTimeoutMs = options.probeTimeoutMs ?? 10_000;
  }

  async detect(): Promise<AdapterInfo> {
    const env = agentEnvironment(process.env, this.envAllowlist, {});
    const version = await this.query(["--version"], env).then(
      (output) => (output === null ? null : parseClaudeCodeVersion(output)),
      () => null,
    );
    if (version === null) return { id: this.id, installed: false, version: null, signedIn: false };
    // `claude auth status --json` prints `{ "loggedIn": true, … }`; nothing else is read.
    const status = await this.query(["auth", "status", "--json"], env).catch(() => null);
    let signedIn: boolean;
    try {
      signedIn =
        status !== null && (JSON.parse(status) as { loggedIn?: unknown }).loggedIn === true;
    } catch {
      // Not JSON: an older CLI or an error message. Unknown counts as signed out.
      signedIn = false;
    }
    return { id: this.id, installed: true, version, signedIn };
  }

  start(spec: RunSpec, context: RunContext): AsyncIterable<AdapterEvent> {
    if (this.runs.has(spec.runId)) throw new Error(`Run ${spec.runId} is already going`);
    const run: ClaudeRun = {
      spec,
      context,
      probe: undefined,
      agent: undefined,
      inputOpen: false,
      stopping: context.signal.aborted,
      pausing: false,
      questions: [],
      early: [],
      interrupts: 0,
      session: undefined,
      draining: true,
    };
    // Registered now, not when the stream is first read: pause and stop may come before that.
    this.runs.set(spec.runId, run);
    return this.events(run);
  }

  async send(runId: string, message: string): Promise<void> {
    const run = this.known(runId);
    if (run.stopping || run.pausing) {
      throw new Error(`Run ${runId} is stopping, so it can't take a message now`);
    }
    const question = run.questions.shift();
    if (question !== undefined) {
      await this.respond(run, question.requestId, {
        behavior: "allow",
        updatedInput: answerInput(question.input, message),
        ...(question.toolUseId === undefined ? {} : { toolUseID: question.toolUseId }),
      });
      return;
    }
    if (run.agent === undefined || run.draining) {
      run.early.push(message);
      return;
    }
    if (!run.inputOpen) {
      throw new Error(
        `Claude Code has already finished its work in run ${runId}, so it can't take a message now`,
      );
    }
    await this.say(run, message);
  }

  pause(runId: string): Promise<void> {
    const run = this.runs.get(runId);
    if (run === undefined) return Promise.reject(unknownRun(runId));
    run.pausing = true;
    this.interrupt(run);
    return Promise.resolve();
  }

  async stop(runId: string): Promise<void> {
    const run = this.known(runId);
    run.stopping = true;
    await this.halt(run);
  }

  private known(runId: string): ClaudeRun {
    const run = this.runs.get(runId);
    if (run === undefined) throw unknownRun(runId);
    return run;
  }

  private *finishClaude(
    run: ClaudeRun,
    outcome: Outcome,
    status: ExitStatus,
  ): Generator<AdapterEvent, void, undefined> {
    if (stopping(run)) {
      yield { type: "finished", payload: { outcome: "cancelled" } };
      return;
    }
    if (outcome.limited || pausing(run)) {
      // Paused (owner, shutdown, outbox) or rate-limited: no `finished`; the run continues
      // later from its checkpoint (docs/06 §5).
      return;
    }
    if (outcome.failed) {
      yield { type: "finished", payload: { outcome: "failed" } };
      return;
    }
    if (outcome.turnOk && status.code === 0) {
      yield { type: "finished", payload: { outcome: "succeeded" } };
      return;
    }
    yield { type: "error", payload: { message: exitText(status, outcome), retryable: true } };
    yield { type: "finished", payload: { outcome: "failed" } };
  }

  private async *prepareClaude(
    run: ClaudeRun,
  ): AsyncGenerator<AdapterEvent, { version: string; session: ClaudeSession } | null, undefined> {
    const { context } = run;
    if (stopping(run)) {
      yield { type: "finished", payload: { outcome: "cancelled" } };
      return null;
    }
    if (pausing(run)) return null;

    let probe: Probe;
    try {
      probe = await this.probeVersion(run);
    } catch (error) {
      yield* this.notStarted(error);
      return null;
    }
    if (stopping(run)) {
      yield { type: "finished", payload: { outcome: "cancelled" } };
      return null;
    }
    if (pausing(run)) return null;
    if ("timedOut" in probe) {
      yield {
        type: "error",
        payload: {
          message: `\`claude --version\` didn’t answer within ${String(this.probeTimeoutMs / 1000)} s, so the run didn’t start. Check that Claude Code starts in a terminal on this machine, then retry the run.`,
          retryable: true,
        },
      };
      yield { type: "finished", payload: { outcome: "failed" } };
      return null;
    }
    const { version } = probe;
    if (version === null || !isSupportedClaudeCode(version)) {
      yield {
        type: "error",
        payload: { message: new ClaudeCodeVersionError(version).message, retryable: false },
      };
      yield { type: "finished", payload: { outcome: "failed" } };
      return null;
    }

    let session: ClaudeSession;
    try {
      session = await prepareSession(context.workdir, run.spec.runId);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      yield {
        type: "error",
        payload: {
          message: `Diwan couldn’t prepare Claude Code’s settings for this run (${reason}). Check that the temporary folder is writable, then retry the run.`,
          retryable: true,
        },
      };
      yield { type: "finished", payload: { outcome: "failed" } };
      return null;
    }
    run.session = session;
    return { version, session };
  }

  private async writeClaudeLog(
    context: ClaudeRun["context"],
    outcome: Outcome,
    stream: OutputStream,
    texts: string[],
  ): Promise<void> {
    await texts.reduce<Promise<void>>(
      (prev, text) =>
        prev.then(async () => {
          await context.output(stream, text);
          if (stream !== "stderr") return;
          // The excerpt goes into an event: redact the whole line first, then cut the
          // redacted text (a cut through a secret would leave a fragment redaction can't see).
          outcome.stderr.push(context.redact(text).slice(-STDERR_LINE_MAX_CHARS));
          if (outcome.stderr.length > STDERR_TAIL_LINES) outcome.stderr.shift();
        }),
      Promise.resolve(),
    );
  }

  /**
   * Streams Claude stdout/stderr into adapter events. Pull iterator (no `for await` + `await`
   * in the source) so Sonar S9382 stays clean while events still leave as lines arrive.
   */
  private pumpClaude(
    run: ClaudeRun,
    agent: AgentProcess,
    translator: ClaudeTranslator,
    outcome: Outcome,
  ): AsyncIterable<AdapterEvent> {
    const { context } = run;
    const lines = new LineAssembler();
    const log = { stdout: new LogJoiner(), stderr: new LogJoiner() };
    const pieces = agent.output()[Symbol.asyncIterator]();
    const pending: AdapterEvent[] = [];
    let finished = false;

    const fillFromPiece = async (piece: OutputLine): Promise<void> => {
      await this.writeClaudeLog(context, outcome, piece.stream, log[piece.stream].push(piece));
      if (piece.stream === "stderr") return;
      pending.push(
        ...(await this.handleLines(
          run,
          translator,
          lines.push(piece).map((line) => line.value ?? parse(line.text)),
          outcome,
        )),
      );
    };

    const fillFlush = async (): Promise<void> => {
      await this.writeClaudeLog(context, outcome, "stdout", log.stdout.flush());
      await this.writeClaudeLog(context, outcome, "stderr", log.stderr.flush());
      pending.push(
        ...(await this.handleLines(
          run,
          translator,
          lines.flush().map((line) => parse(line.text)),
          outcome,
        )),
      );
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

  /** Handles assembled JSONL messages in order without awaiting inside a loop. */
  private async handleLines(
    run: ClaudeRun,
    translator: ClaudeTranslator,
    messages: unknown[],
    outcome: Outcome,
  ): Promise<AdapterEvent[]> {
    return messages.reduce<Promise<AdapterEvent[]>>(
      (prev, message) =>
        prev.then(async (events) => {
          events.push(...(await this.handle(run, translator, message, outcome)));
          return events;
        }),
      Promise.resolve([] as AdapterEvent[]),
    );
  }

  private async *events(run: ClaudeRun): AsyncGenerator<AdapterEvent> {
    const { context } = run;
    const onAbort = () => {
      run.stopping = true;
      void this.halt(run).catch(() => undefined);
    };
    context.signal.addEventListener("abort", onAbort, { once: true });
    try {
      const prepared = yield* this.prepareClaude(run);
      if (prepared === null) return;
      const { version, session } = prepared;
      // A stop or pause can land during any await above: check again right before the start.
      if (stopping(run)) {
        yield { type: "finished", payload: { outcome: "cancelled" } };
        return;
      }
      if (pausing(run)) return;
      let agent: AgentProcess;
      try {
        agent = await AgentProcess.start(this.executable, this.args(run.spec, session), {
          cwd: context.workdir,
          env: { ...context.env, ...RUN_ENV },
        });
      } catch (error) {
        yield* this.notStarted(error);
        return;
      }
      context.register(agent);
      run.agent = agent;
      run.inputOpen = true;
      if (stopping(run) || pausing(run)) {
        // Stopped while the process was starting: it never gets the task.
        this.interrupt(run);
      } else {
        // The prompt goes first, before anything a send() right after `started` could write.
        await this.quietly(run, () => this.say(run, run.spec.prompt));
        // Messages sent meanwhile queue behind the prompt until the queue is empty (send()).
        const flushEarly = async (): Promise<boolean> => {
          if (run.early.length === 0 || stopping(run) || pausing(run)) return false;
          const message = run.early.shift() ?? "";
          await this.quietly(run, () => this.say(run, message));
          return true;
        };
        const pollEarly = (): Promise<void> =>
          flushEarly().then((again) => (again ? pollEarly() : undefined));
        await pollEarly();
      }
      run.draining = false;
      yield {
        type: "started",
        payload: { adapter: this.id, adapterVersion: `${this.version} (Claude Code ${version})` },
      };
      if (stopping(run) || pausing(run)) this.interrupt(run);
      const outcome: Outcome = { turnOk: false, limited: false, failed: false, stderr: [] };
      const workdirs = [
        context.workdir,
        await realpath(context.workdir).catch(() => context.workdir),
      ];
      const translator = new ClaudeTranslator(workdirs);
      yield* this.pumpClaude(run, agent, translator, outcome);
      run.inputOpen = false;
      const status = await agent.exited;
      // The run counts as ended only once everything it started is gone.
      await this.terminate(agent);
      yield* this.finishClaude(run, outcome, status);
    } finally {
      context.signal.removeEventListener("abort", onAbort);
      run.inputOpen = false;
      if (run.agent !== undefined) await this.terminate(run.agent);
      await run.session?.dispose();
      this.runs.delete(run.spec.runId);
    }
  }

  /** Acts on one stdout message and returns the events it makes. */
  private async handle(
    run: ClaudeRun,
    translator: ClaudeTranslator,
    message: unknown,
    outcome: Outcome,
  ): Promise<AdapterEvent[]> {
    const events: AdapterEvent[] = [];
    const effects = [...translator.handle(message)];
    let effectIndex = 0;
    const applyNext = async (): Promise<boolean> => {
      if (effectIndex >= effects.length) return false;
      const effect = effects[effectIndex];
      effectIndex += 1;
      if (effect === undefined) return false;
      switch (effect.kind) {
        case "event":
          events.push(effect.event);
          break;
        case "deny":
          // After an interrupt stdin is closed and Claude Code is ending the turn anyway.
          await this.quietly(run, () =>
            this.respond(run, effect.requestId, {
              behavior: "deny",
              message: effect.message,
              ...(effect.toolUseId === undefined ? {} : { toolUseID: effect.toolUseId }),
            }),
          );
          break;
        case "ask":
          run.questions.push(effect.question);
          break;
        case "withdrawn":
          run.questions = run.questions.filter(
            (question) => question.requestId !== effect.requestId,
          );
          break;
        case "rateLimited":
          outcome.limited = true;
          this.endInput(run);
          break;
        case "turnEnded":
          // An interrupted turn (pause, stop) ends in an error result; that is expected.
          if (effect.failure !== undefined && !run.stopping && !run.pausing && !outcome.limited) {
            outcome.failed = true;
            events.push({ type: "error", payload: effect.failure });
          }
          outcome.turnOk = effect.failure === undefined;
          // The task's conversation is one turn (plus answers inside it): once it ends, close
          // stdin so Claude Code finishes any background work and exits.
          if (run.questions.length === 0) this.endInput(run);
          break;
        case "version":
          if (!isSupportedClaudeCode(effect.version) && !outcome.failed) {
            // The executable changed between the probe and the start.
            outcome.failed = true;
            events.push({
              type: "error",
              payload: {
                message: new ClaudeCodeVersionError(effect.version).message,
                retryable: false,
              },
            });
            this.interrupt(run);
          }
          break;
      }
      return true;
    };
    const __poll_applyNext = (): Promise<void> =>
      applyNext().then((again) => (again ? __poll_applyNext() : undefined));
    await __poll_applyNext();
    return events;
  }

  /** The error and `finished { failed }` for a CLI that could not be started at all. */
  private *notStarted(error: unknown): Generator<AdapterEvent> {
    const code = (error as NodeJS.ErrnoException).code;
    let message: string;
    if (code === "ENOENT" || code === "EACCES") {
      message = `Claude Code isn’t installed on this machine, or \`${this.executable}\` can’t be run (${code}). Install Claude Code ${SUPPORTED_CLAUDE_CODE.min} or a later ${SUPPORTED_CLAUDE_CODE.min.split(".").slice(0, 2).join(".")} version, check that \`claude --version\` works in a terminal, then run the task again.`;
    } else {
      const detail = error instanceof Error ? error.message : String(error);
      message = `Claude Code couldn’t be started: ${detail}`;
    }
    yield { type: "error", payload: { message, retryable: false } };
    yield { type: "finished", payload: { outcome: "failed" } };
  }

  private args(spec: RunSpec, session: ClaudeSession): string[] {
    return [
      "-p",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--verbose",
      // Permission prompts and AskUserQuestion come to us as can_use_tool control requests.
      "--permission-prompt-tool",
      "stdio",
      "--permission-mode",
      this.permissionMode,
      // The run id names the session, so a run can be found (and resumed) by its id.
      "--session-id",
      spec.runId,
      // Configuration from the owner and from Diwan only, never from the repository.
      ...session.args,
      ...(this.model === undefined ? [] : ["--model", this.model]),
    ];
  }

  /** `claude --version`, run inside the worktree with the run's environment. */
  private async probeVersion(run: ClaudeRun): Promise<Probe> {
    const { context } = run;
    const probe = await AgentProcess.start(this.executable, ["--version"], {
      cwd: context.workdir,
      env: { ...context.env, ...RUN_ENV },
    });
    context.register(probe);
    run.probe = probe;
    const clock = { late: false };
    const timer = setTimeout(() => {
      clock.late = true;
      void probe.terminate(0).catch(() => undefined);
    }, this.probeTimeoutMs);
    timer.unref();
    try {
      probe.endInput();
      let output = "";
      const log = { stdout: new LogJoiner(), stderr: new LogJoiner() };
      const probeLines = await collectAsync(probe.output());
      await probeLines.reduce<Promise<void>>(
        (prev, line) =>
          prev.then(async () => {
            const chunks = log[line.stream].push(line);
            await chunks.reduce<Promise<void>>(
              (inner, chunk) => inner.then(() => context.output(line.stream, chunk)),
              Promise.resolve(),
            );
            if (line.stream === "stdout" && output.length < 4096) output += `${line.line}\n`;
          }),
        Promise.resolve(),
      );
      await (["stdout", "stderr"] as const).reduce<Promise<void>>(
        (prev, stream) =>
          prev.then(async () => {
            const chunks = log[stream].flush();
            await chunks.reduce<Promise<void>>(
              (inner, chunk) => inner.then(() => context.output(stream, chunk)),
              Promise.resolve(),
            );
          }),
        Promise.resolve(),
      );
      const status = await probe.exited;
      if (clock.late) return { timedOut: true };
      return { version: status.code === 0 ? parseClaudeCodeVersion(output) : null };
    } finally {
      clearTimeout(timer);
      run.probe = undefined;
      await this.terminate(probe);
    }
  }

  /**
   * A write from the run's own loop (the prompt, a denial). It fails only when Claude Code's
   * input is closed or the process is gone: after a stop or pause that is expected, and
   * otherwise the process's exit decides how the run ends, so the failure itself is not an
   * error of the run.
   */
  private async quietly(run: ClaudeRun, write: () => Promise<void>): Promise<void> {
    if (!run.inputOpen) return;
    try {
      await write();
    } catch {
      // See above: the exit status reports what happened.
    }
  }

  /** Writes one user message (the prompt, a redirect) to Claude Code. */
  private async say(run: ClaudeRun, text: string): Promise<void> {
    await this.write(run, {
      type: "user",
      message: { role: "user", content: text },
      parent_tool_use_id: null,
    });
  }

  private async respond(
    run: ClaudeRun,
    requestId: string,
    response: Record<string, unknown>,
  ): Promise<void> {
    await this.write(run, {
      type: "control_response",
      response: { subtype: "success", request_id: requestId, response },
    });
  }

  private async write(run: ClaudeRun, message: Record<string, unknown>): Promise<void> {
    const agent = run.agent;
    if (agent === undefined || !run.inputOpen) {
      throw new Error(`Claude Code isn’t taking input in run ${run.spec.runId} any more`);
    }
    await agent.write(`${JSON.stringify(message)}\n`);
  }

  private endInput(run: ClaudeRun): void {
    if (!run.inputOpen) return;
    run.inputOpen = false;
    run.agent?.endInput();
  }

  /**
   * Asks Claude Code to end its turn (the `interrupt` control request, as the SDK's interrupt()
   * does) and closes stdin so it exits; terminates it if it is still running after the grace.
   */
  private interrupt(run: ClaudeRun): void {
    const agent = run.agent;
    if (agent === undefined) {
      void run.probe?.terminate(0).catch(() => undefined);
      return;
    }
    if (run.inputOpen) {
      run.interrupts += 1;
      const request = {
        type: "control_request",
        request_id: `diwan-interrupt-${String(run.interrupts)}`,
        request: { subtype: "interrupt" },
      };
      // A failed write means stdin is already closed: the process is ending anyway.
      void agent.write(`${JSON.stringify(request)}\n`).catch(() => undefined);
      this.endInput(run);
    }
    const timer = setTimeout(() => {
      void this.terminate(agent).catch(() => undefined);
    }, this.interruptGraceMs);
    timer.unref();
    void agent.exited.then(() => {
      clearTimeout(timer);
    });
  }

  /** Interrupts the run and waits until its process has exited, terminating it after the grace. */
  private async halt(run: ClaudeRun): Promise<void> {
    this.interrupt(run);
    const agent = run.agent;
    if (agent === undefined) return;
    const late = await Promise.race([
      agent.exited.then(() => false),
      new Promise<boolean>((resolve) =>
        setTimeout(() => {
          resolve(true);
        }, this.interruptGraceMs).unref(),
      ),
    ]);
    if (late) await this.terminate(agent);
  }

  /**
   * Ends everything left in the agent's process group. A group that can't be signalled is
   * reported by the runner, which terminates every registered process itself (PROCESS_GROUP),
   * so it is not reported twice here.
   */
  private async terminate(agent: AgentProcess): Promise<void> {
    try {
      await agent.terminate(this.interruptGraceMs);
    } catch (error) {
      if (!(error instanceof ProcessGroupError)) throw error;
    }
  }

  /** Runs `claude <args>` outside a run (detect); resolves its stdout, or null when it fails. */
  private query(args: readonly string[], env: Record<string, string>): Promise<string | null> {
    return new Promise((resolve) => {
      execFile(
        this.executable,
        args,
        { env, timeout: this.probeTimeoutMs, killSignal: "SIGKILL", maxBuffer: 1024 * 1024 },
        (error, stdout) => {
          resolve(error === null ? stdout : null);
        },
      );
    });
  }
}

/**
 * Read through functions: stop and pause change these while the run's stream waits, which
 * control-flow narrowing can't see.
 */
const unknownRun = (runId: string) => new Error(`No claude-code run ${runId} on this machine`);

const stopping = (run: ClaudeRun): boolean => run.stopping;
const pausing = (run: ClaudeRun): boolean => run.pausing;

function parse(text: string): unknown {
  if (text.trim() === "") return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    // Not a protocol line (a stray print, a warning): it is in the run log, and ignored here.
    return undefined;
  }
}

function exitText(status: ExitStatus, outcome: Outcome): string {
  const how =
    status.signal === null
      ? `exited with code ${String(status.code)}`
      : `was ended by ${status.signal}`;
  const detail = outcome.stderr
    .filter((line) => line.trim() !== "")
    .join("\n")
    .trim();
  const why = outcome.turnOk ? "after it finished its work" : "before it finished its work";
  return detail === ""
    ? `Claude Code ${how} ${why}. The run log has its full output.`
    : `Claude Code ${how} ${why}:\n${detail}`;
}

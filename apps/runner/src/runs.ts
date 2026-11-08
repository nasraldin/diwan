import { createWriteStream, type WriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

import {
  type AdapterEvent,
  type AgentAdapter,
  type RunContext,
  agentEnvironment,
} from "@diwan/adapters";
import {
  RUN_EVENT_TEXT_MAX,
  type RunOutcome,
  type RunSpec,
  type RunnerCommandError,
} from "@diwan/contracts";
import type { Logger } from "pino";

import { type HomeFolder, WorktreeError, git } from "./home.js";
import { type KeyStore, KeyStoreError } from "./keystore.js";
import type { Outbox, RunOutbox } from "./outbox.js";
import { runProgram } from "./program.js";
import { Redactor } from "./redact.js";

export interface RunManagerOptions {
  home: HomeFolder;
  outbox: Outbox;
  adapters: readonly AgentAdapter[];
  maxConcurrency: number;
  /** Provider keys for `RunSpec.secrets`, from this machine's keychain. */
  secrets: KeyStore;
  logger: Logger;
  /** The machine name, for checkpoint commits made where Git has no identity configured. */
  machineName: string;
  now?: () => Date;
  /** How long shutdown waits for paused runs to checkpoint before stopping them. */
  shutdownGraceMs?: number;
}

interface ActiveRun {
  spec: RunSpec;
  adapter: AgentAdapter;
  outbox: RunOutbox;
  workdir: string;
  baseline: string;
  redactor: Redactor;
  abort: AbortController;
  log: WriteStream;
  pausing: boolean;
  done: Promise<void>;
}

/** Keeps every text field within RUN_EVENT_TEXT_MAX, so any event fits a frame and the log. */
function shorten<T>(value: T): T {
  if (typeof value === "string") {
    return (
      value.length > RUN_EVENT_TEXT_MAX ? `${value.slice(0, RUN_EVENT_TEXT_MAX - 1)}…` : value
    ) as T;
  }
  if (Array.isArray(value)) return value.map((item: unknown) => shorten(item)) as T;
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, shorten(item)]),
    ) as T;
  }
  return value;
}

const failure = (code: RunnerCommandError["code"], message: string): RunnerCommandError => ({
  code,
  message,
});

const HANDOFF_MISSING =
  "HANDOFF.md was not updated in this run. Every run must leave an updated handoff note (docs/06 §5).";
const RESTARTED =
  "The runner stopped while this run was going. Continue it from its last checkpoint.";
const NO_FINISH = "The agent stopped without reporting that it finished.";

/**
 * The run lifecycle on a machine (docs/03 §2.4, docs/06 §5): prepares the sandbox, fills secrets
 * from the keychain, starts the adapter, stamps every event with the run's next `seq` and makes
 * it durable before it is sent, writes the run log, and on the way out makes the checkpoint
 * commit and checks the handoff note. Events from adapters are redacted of the run's secrets.
 */
export class RunManager {
  private readonly options: Required<RunManagerOptions>;
  private readonly adapters: Map<string, AgentAdapter>;
  private readonly active = new Map<string, ActiveRun>();
  /** Runs between accepting and running: they hold a slot. */
  private readonly starting = new Set<string>();

  constructor(options: RunManagerOptions) {
    this.options = { now: () => new Date(), shutdownGraceMs: 30_000, ...options };
    this.adapters = new Map(options.adapters.map((adapter) => [adapter.id, adapter]));
  }

  activeRuns(): string[] {
    return [...this.active.keys()];
  }

  /**
   * Runs a previous runner process left open: their agent is gone, so each gets an error and
   * `finished { failed }` (retryable: the dispatcher continues from the last checkpoint).
   */
  async recover(): Promise<void> {
    for (const run of this.options.outbox.list()) {
      if (run.closed || this.active.has(run.runId)) continue;
      // Crashed after its last event but before it was marked closed: just close it.
      if (run.last?.type === "finished") {
        await run.close();
        continue;
      }
      this.options.logger.warn({ runId: run.runId }, "closing a run the previous runner left open");
      await this.emit(run, new Redactor([]), {
        type: "error",
        payload: { message: RESTARTED, retryable: true },
      });
      await this.emit(run, new Redactor([]), { type: "finished", payload: { outcome: "failed" } });
      await run.close();
    }
  }

  /**
   * Starts a run. Resolves once its sandbox is ready and its adapter started, with null, or with
   * the reason it could not start. Starting a run this runner already has is a no-op.
   */
  async start(spec: RunSpec): Promise<RunnerCommandError | null> {
    const { outbox, maxConcurrency } = this.options;
    if (this.active.has(spec.runId) || this.starting.has(spec.runId)) return null;
    if (outbox.get(spec.runId) !== undefined) return null;
    if (await outbox.ended(spec.runId)) {
      return failure("invalid_run", `Run ${spec.runId} already ended on this machine`);
    }
    const adapter = this.adapters.get(spec.adapter);
    if (adapter === undefined) {
      return failure("unknown_adapter", `This machine has no ${spec.adapter} adapter`);
    }
    if (this.active.size + this.starting.size >= maxConcurrency) {
      return failure("at_capacity", `This machine runs at most ${String(maxConcurrency)} at once`);
    }
    this.starting.add(spec.runId);
    try {
      return await this.launch(spec, adapter);
    } catch (error) {
      // Anything unexpected is answered as a typed refusal, never a dropped connection.
      this.options.logger.error({ err: error, runId: spec.runId }, "run could not start");
      if (error instanceof KeyStoreError) return failure("secret_missing", error.message);
      if (error instanceof WorktreeError) return failure("worktree_failed", error.message);
      return failure("runner_failed", error instanceof Error ? error.message : String(error));
    } finally {
      this.starting.delete(spec.runId);
    }
  }

  private async launch(spec: RunSpec, adapter: AgentAdapter): Promise<RunnerCommandError | null> {
    const { home, outbox, secrets, logger } = this.options;
    {
      const injected: Record<string, string> = {};
      for (const secret of spec.secrets) {
        const value = await secrets.get(secret.ref);
        if (value === null) {
          return failure("secret_missing", `${secret.ref} is not in this machine’s keychain`);
        }
        injected[secret.env] = value;
      }
      const secretValues = Object.values(injected);
      // An allow-list, never the runner's whole environment (docs/14 §2).
      const env = agentEnvironment(process.env, adapter.envAllowlist ?? [], injected);
      const workdir = (await home.prepareWorktree(spec)).path;
      const baseline = (await git(workdir, ["rev-parse", "HEAD"])).trim();
      const logPath = home.logFile(spec.project, spec.runId);
      await mkdir(dirname(logPath), { recursive: true, mode: 0o700 });
      const runOutbox = await outbox.create(spec.runId, spec.project);
      const log = createWriteStream(logPath, { flags: "a", mode: 0o600 });
      const run: ActiveRun = {
        spec,
        adapter,
        outbox: runOutbox,
        workdir,
        baseline,
        redactor: new Redactor(secretValues),
        abort: new AbortController(),
        log,
        pausing: false,
        done: Promise.resolve(),
      };
      const context: RunContext = {
        workdir,
        env,
        signal: run.abort.signal,
        output: (stream, line) => {
          log.write(`${this.options.now().toISOString()} ${stream} ${run.redactor.text(line)}\n`);
        },
      };
      let events: AsyncIterable<AdapterEvent>;
      try {
        events = adapter.start(spec, context);
      } catch (error) {
        log.end();
        await this.options.outbox.remove(spec.runId);
        return failure("adapter_failed", error instanceof Error ? error.message : String(error));
      }
      this.active.set(spec.runId, run);
      run.done = this.execute(run, events).catch((error: unknown) => {
        logger.error({ err: error, runId: spec.runId }, "run bookkeeping failed");
      });
      logger.info({ runId: spec.runId, taskKey: spec.taskKey, adapter: adapter.id }, "run started");
      return null;
    }
  }

  /**
   * The server refused this run's events (it was never sent here): stop the agent and wait for
   * the run to end, so its outbox can go.
   */
  async discard(runId: string): Promise<void> {
    const run = this.active.get(runId);
    if (run === undefined) return;
    run.abort.abort();
    await run.adapter.stop(runId).catch(() => undefined);
    await run.done;
  }

  async send(runId: string, message: string): Promise<RunnerCommandError | null> {
    return this.forward(runId, (run) => run.adapter.send(runId, message));
  }

  /** Asks the agent to stop at a safe point; the run then checkpoints and ends without `finished`. */
  async pause(runId: string): Promise<RunnerCommandError | null> {
    return this.forward(runId, (run) => {
      run.pausing = true;
      return run.adapter.pause(runId);
    });
  }

  /**
   * Cancels the run: the adapter ends its process and reports `finished { cancelled }`. The
   * run's signal is aborted too, so a stop that arrives before the process exists still lands.
   */
  async stop(runId: string): Promise<RunnerCommandError | null> {
    return this.forward(runId, async (run) => {
      run.abort.abort();
      await run.adapter.stop(runId);
    });
  }

  /** Waits for a run to end (tests and shutdown). */
  async settled(runId: string): Promise<void> {
    await this.active.get(runId)?.done;
  }

  /**
   * Runner shutdown: pauses every run so it checkpoints, then stops any that are still going
   * after the grace period.
   */
  async shutdown(): Promise<void> {
    const runs = [...this.active.values()];
    for (const run of runs) {
      run.pausing = true;
      await run.adapter.pause(run.spec.runId).catch((error: unknown) => {
        this.options.logger.warn({ err: error, runId: run.spec.runId }, "pause failed; stopping");
        run.abort.abort();
      });
    }
    const all = Promise.all(runs.map((run) => run.done));
    const grace = new Promise<"late">((resolve) => {
      setTimeout(() => {
        resolve("late");
      }, this.options.shutdownGraceMs).unref();
    });
    if ((await Promise.race([all, grace])) === "late") {
      for (const run of runs) run.abort.abort();
      await all;
    }
  }

  private async forward(
    runId: string,
    action: (run: ActiveRun) => Promise<void>,
  ): Promise<RunnerCommandError | null> {
    const run = this.active.get(runId);
    if (run === undefined)
      return failure("unknown_run", `No run ${runId} is going on this machine`);
    try {
      await action(run);
      return null;
    } catch (error) {
      return failure("adapter_failed", error instanceof Error ? error.message : String(error));
    }
  }

  private emit(run: RunOutbox, redactor: Redactor, event: AdapterEvent): Promise<void> {
    // seq is taken and the append starts in the same tick, so seqs stay in order without a lock.
    return run.append({
      ...shorten(redactor.value(event)),
      runId: run.runId,
      seq: run.nextSeq,
      at: this.options.now().toISOString(),
    });
  }

  private async execute(run: ActiveRun, events: AsyncIterable<AdapterEvent>): Promise<void> {
    const log = this.options.logger.child({ runId: run.spec.runId, taskKey: run.spec.taskKey });
    let outcome: RunOutcome | undefined;
    try {
      outcome = await this.drive(run, events, log);
    } catch (error) {
      // The outbox could not take an event (disk full, removed): the run still ends here.
      log.error({ err: error }, "run events could not be stored");
      run.abort.abort();
    } finally {
      await run.outbox.close().catch((error: unknown) => {
        log.error({ err: error }, "run outbox could not be closed");
      });
      await new Promise<void>((resolve) => run.log.end(resolve));
      this.active.delete(run.spec.runId);
    }
    log.info({ outcome: outcome ?? "paused" }, "run ended");
  }

  /** Runs the adapter to its end and records the outcome; returns it (undefined when paused). */
  private async drive(
    run: ActiveRun,
    events: AsyncIterable<AdapterEvent>,
    log: Logger,
  ): Promise<RunOutcome | undefined> {
    const { outbox, redactor } = run;
    let finished: RunOutcome | undefined;
    let problem: string | undefined;
    let limited = false;
    try {
      for await (const event of events) {
        if (event.type === "finished") {
          finished = event.payload.outcome;
          break;
        }
        if (event.type === "rate_limited") limited = true;
        await this.emit(outbox, redactor, event);
      }
    } catch (error) {
      problem = redactor.text(error instanceof Error ? error.message : String(error));
      log.warn({ err: problem }, "adapter failed");
    }

    const paused = finished === undefined && problem === undefined && (run.pausing || limited);
    if (finished === undefined && problem === undefined && !paused) problem = NO_FINISH;
    let outcome: RunOutcome | undefined = problem === undefined ? finished : "failed";

    // P1: every run leaves a checkpoint commit and an updated HANDOFF.md, except a cancelled one.
    if (outcome !== "cancelled") {
      try {
        const head = await this.checkpoint(run);
        if (head !== run.baseline) {
          await this.emit(outbox, redactor, { type: "checkpoint", payload: { sha: head } });
        }
        if ((outcome === "succeeded" || paused) && !(await this.handoffUpdated(run, head))) {
          await this.emit(outbox, redactor, {
            type: "error",
            payload: { message: HANDOFF_MISSING, retryable: false },
          });
          if (outcome === "succeeded") outcome = "failed";
        }
      } catch (error) {
        problem ??= error instanceof Error ? error.message : String(error);
        outcome = paused ? undefined : "failed";
      }
    }
    if (problem !== undefined) {
      await this.emit(outbox, redactor, {
        type: "error",
        payload: { message: problem, retryable: true },
      });
    }
    if (outcome !== undefined) {
      await this.emit(outbox, redactor, { type: "finished", payload: { outcome } });
    }
    return outcome;
  }

  /** Commits whatever the agent left uncommitted, and returns the sandbox's HEAD. */
  private async checkpoint(run: ActiveRun): Promise<string> {
    const { workdir, spec } = run;
    const status = await git(workdir, ["status", "--porcelain"]);
    if (status.trim() !== "") {
      const identity = await runProgram("git", ["config", "--get", "user.email"], { cwd: workdir });
      const author =
        identity.code === 0 && identity.stdout.trim() !== ""
          ? []
          : [
              "-c",
              "user.name=Diwan runner",
              "-c",
              `user.email=runner@${this.machineSlug()}.diwan.invalid`,
            ];
      await git(workdir, ["add", "--all"]);
      await git(workdir, [
        ...author,
        "commit",
        "--no-verify",
        "--quiet",
        "-m",
        `chore(${spec.taskKey}): checkpoint\n\nRun ${spec.runId}`,
      ]);
    }
    return (await git(workdir, ["rev-parse", "HEAD"])).trim();
  }

  private async handoffUpdated(run: ActiveRun, head: string): Promise<boolean> {
    if (head === run.baseline) return false;
    const result = await runProgram(
      "git",
      ["diff", "--quiet", run.baseline, head, "--", "HANDOFF.md"],
      { cwd: run.workdir },
    );
    // --quiet: 1 means it differs, 0 means unchanged.
    return result.code === 1;
  }

  private machineSlug(): string {
    return this.options.machineName.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-") || "machine";
  }
}

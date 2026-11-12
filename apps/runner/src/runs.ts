import { createWriteStream, type WriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

import {
  type AdapterEvent,
  type AgentAdapter,
  type AgentProcess,
  type OutputStream,
  type RunContext,
  agentEnvironment,
} from "@diwan/adapters";
import {
  RUN_EVENT_TEXT_MAX,
  type RunOutcome,
  RunUsageDelta,
  type RunSpec,
  type RunnerCommandError,
} from "@diwan/contracts";
import type { Logger } from "pino";

import {
  GitSettingsChangedError,
  GitVersionError,
  type HardenedGit,
  UntrustedSandboxError,
  ownerGitDefaults,
  requireGitVersion,
} from "./git.js";
import { BranchExistsError, type HomeFolder, PathGuardError, WorktreeError } from "./home.js";
import { type KeyStore, KeyStoreError } from "./keystore.js";
import type { Outbox, RunOutbox } from "./outbox.js";
import { Redactor, SecretRegistry, redactingLogger } from "./redact.js";

/**
 * A `usage` event as the server can count it. Usage comes from agent output, which is untrusted:
 * one outside the contract's bounds (`USAGE_EVENT_MAX_TOKENS`, `USAGE_EVENT_MAX_COST_USD`), or
 * not a count at all, would be refused by the server and block the run's events behind it. It
 * is not counted: it becomes an `error` (`USAGE_OUT_OF_RANGE`) on the run's timeline, and a
 * warning with the figures the agent reported in the runner log. Other events pass unchanged.
 */
export function countableUsage(event: AdapterEvent, log: Logger): AdapterEvent {
  if (event.type !== "usage") return event;
  const checked = RunUsageDelta.safeParse(event.payload);
  if (checked.success) return event;
  const reported = JSON.stringify(event.payload);
  log.warn(
    {
      code: "USAGE_OUT_OF_RANGE",
      reported,
      issues: checked.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.code}`),
    },
    "agent reported usage outside the bounds; not counted",
  );
  return {
    type: "error",
    payload: {
      // The figures are agent output: they stay in the runner log, not on the timeline.
      message: "The agent reported usage Diwan can’t count; it is not included in the run’s usage.",
      retryable: false,
      code: "USAGE_OUT_OF_RANGE",
    },
  };
}

/** Unacked event bytes one run may hold before it is paused (64 MiB). */
export const OUTBOX_RUN_MAX_BYTES = 64 * 1024 * 1024;
/** Unacked event bytes all runs together may hold before new output pauses its run (256 MiB). */
export const OUTBOX_TOTAL_MAX_BYTES = 256 * 1024 * 1024;
/** How long a run waits for its adapter's stream to close (its cleanup) after it ended. */
const ITERATOR_CLOSE_MS = 10_000;
/** Grace for SIGTERM when the runner ends a registered agent process group itself. */
const AGENT_STOP_GRACE_MS = 5_000;

/**
 * The reason a run fails when its adapter's cleanup did not finish in time: the runner then
 * ended the agent's registered processes itself.
 */
export const CLEANUP_TIMEOUT =
  "The agent's adapter didn't finish cleaning up in time. Check the adapter, then retry the run.";

/**
 * Resolves with `promise`, or with "expired" once `signal` aborts, adding one abort listener for
 * this wait and removing it when the wait ends.
 */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T | "expired"> {
  if (signal.aborted) return Promise.resolve("expired");
  return new Promise((resolve, reject) => {
    const onAbort = (): void => {
      resolve("expired");
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/** Largest run log on the machine (256 MiB); past it lines are dropped with one notice. */
export const RUN_LOG_MAX_BYTES = 256 * 1024 * 1024;

/**
 * The reason a run is paused when the server has not taken its events for too long. Sent as the
 * run's `error` event (retryable): the run continues from its checkpoint once the server is back.
 */
export const OUTBOX_FULL =
  "Diwan paused this run: the server hasn’t received its events for a while, and this machine stopped storing more. It continues from its checkpoint once the server is back.";

/**
 * The reason a run ends failed because it stayed over the outbox cap past its grace period. It
 * does not continue by itself: it can be retried from its checkpoint.
 */
export const OUTBOX_FULL_STOPPED =
  "Diwan stopped this run: the server didn’t receive its events for too long, and this machine had no room to store more. Retry it from its checkpoint once the server is back.";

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
  /** Caps (tests lower them); see the constants above. */
  outboxRunMaxBytes?: number;
  /**
   * How long a run over an outbox cap may take to stop after being paused before it is stopped
   * (30 s). Meanwhile nothing more is read from it.
   */
  outboxPauseGraceMs?: number;
  /** How long a run waits for its adapter's cleanup before ending the agent itself (10 s). */
  iteratorCloseMs?: number;
  /** Shared with the runner's connection and logger; one is made when not given. */
  secretRegistry?: SecretRegistry;
  outboxTotalMaxBytes?: number;
  logMaxBytes?: number;
}

/** Why a run did not succeed: one entry per thing that went wrong, in the order it happened. */
export interface RunFailure {
  code:
    | "OUTBOX_FULL"
    | "ADAPTER_FAILED"
    | "CLEANUP_FAILED"
    | "CLEANUP_TIMEOUT"
    | "PROCESS_GROUP"
    | "LOG_FAILED"
    | "NO_FINISH"
    | "HANDOFF_MISSING"
    | "CHECKPOINT_FAILED"
    | "GIT_REFUSED"
    | "GIT_CHANGED";
  message: string;
  retryable: boolean;
}

/** What reading the adapter's stream found. */
interface Consumed {
  /** Undefined when the adapter's stream could not even be opened. */
  iterator: AsyncIterator<AdapterEvent> | undefined;
  finished: RunOutcome | undefined;
  limited: boolean;
  /** A next() never came back (the run was stopped while waiting for it). */
  nextPending: boolean;
}

/** A run's watch over the outbox caps (see RunManager.capGuard). */
interface CapGuard {
  /** Call after every append: starts the pause and deadline if a cap was crossed. */
  check(): void;
  /**
   * Aborted when the run stayed over a cap past its deadline. A signal, not a promise: awaits
   * subscribe and unsubscribe one listener each, so nothing accumulates per event (R16).
   */
  expired: AbortSignal;
  /** Waits until acks bring the run under the caps, or the deadline passes. */
  waitForRoom(): Promise<"room" | "expired">;
  dispose(): void;
}

/** A run that was accepted: starting (sandbox, secrets) or running. */
interface Reservation {
  spec: RunSpec;
  /** Aborted by stop, pause before the agent runs, or shutdown. */
  abort: AbortController;
  /** Set once the agent runs. */
  run?: ActiveRun;
  /** Resolves when start() has finished, whatever its result. */
  started: Promise<RunnerCommandError | null>;
}

interface ActiveRun {
  spec: RunSpec;
  adapter: AgentAdapter;
  outbox: RunOutbox;
  workdir: string;
  /** Git for the sandbox: the worktree is untrusted input to Git (docs/14 §2). */
  git: HardenedGit;
  baseline: string;
  redactor: Redactor;
  abort: AbortController;
  log: RunLog;
  /** Agent processes the adapter registered; ended by the runner when the run ends. */
  processes: Set<AgentProcess>;
  pausing: boolean;
  /** Why the run is pausing: its `paused` event says so. The first reason wins. */
  pauseReason: "requested" | "runner_stopping" | "outbox_full" | undefined;
  done: Promise<void>;
}

/** Marks a run as pausing for `reason`, unless it is already pausing for another. */
function markPausing(run: ActiveRun, reason: NonNullable<ActiveRun["pauseReason"]>): void {
  run.pausing = true;
  run.pauseReason ??= reason;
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

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const HANDOFF_MISSING =
  "HANDOFF.md was not updated in this run, or it is missing or empty. Every run must leave an updated handoff note (docs/06 §5).";
const RESTARTED =
  "The runner stopped while this run was going. Continue it from its last checkpoint.";
const NO_FINISH = "The agent stopped without reporting that it finished.";
const STOPPED_BEFORE_START = "The run was stopped before its agent started.";

/**
 * The run's log file on the machine. Writes wait for the file to drain (backpressure that reaches
 * the agent's stdout), stop at the size cap with one notice, and a write error fails the run
 * instead of the runner.
 */
class RunLog {
  readonly path: string;
  /** Set when the file cannot be written; the run is then failed with it. */
  failure: Error | undefined;
  private readonly stream: WriteStream;
  private readonly maxBytes: number;
  private bytes = 0;
  private full = false;
  private readonly closed: Promise<void>;

  constructor(path: string, maxBytes: number, onFailure: (error: Error) => void) {
    this.path = path;
    this.maxBytes = maxBytes;
    this.stream = createWriteStream(path, { flags: "a", mode: 0o600 });
    this.closed = new Promise((resolve) => {
      this.stream.once("close", () => {
        resolve();
      });
    });
    this.stream.on("error", (error) => {
      if (this.failure !== undefined) return;
      this.failure = error;
      onFailure(error);
    });
  }

  async write(line: string): Promise<void> {
    if (this.failure !== undefined || this.full) return;
    const size = Buffer.byteLength(line, "utf8");
    if (this.bytes + size > this.maxBytes) {
      this.full = true;
      this.stream.write(
        `[Diwan: this run's log reached its limit of ${String(this.maxBytes)} bytes; later output is not kept here]\n`,
      );
      return;
    }
    this.bytes += size;
    if (!this.stream.write(line)) {
      await new Promise<void>((resolve) => {
        const done = () => {
          this.stream.off("drain", done);
          this.stream.off("error", done);
          resolve();
        };
        this.stream.once("drain", done);
        this.stream.once("error", done);
      });
    }
  }

  async end(): Promise<void> {
    if (!this.stream.destroyed) this.stream.end();
    await this.closed;
  }
}

/**
 * The run lifecycle on a machine (docs/03 §2.4, docs/06 §5): prepares the sandbox, fills secrets
 * from the keychain, starts the adapter, stamps every event with the run's next `seq` and makes
 * it durable before it is sent, writes the run log, and on the way out makes the checkpoint
 * commit and checks the handoff note. Events from adapters are redacted of the run's secrets.
 */
export class RunManager {
  private readonly options: Required<RunManagerOptions>;
  private readonly adapters: Map<string, AgentAdapter>;
  /** Every accepted run, from the moment it is accepted until it has ended. */
  private readonly runs = new Map<string, Reservation>();
  /** Every secret value this process injected, for redacting anything that leaves the machine. */
  private readonly secrets: SecretRegistry;

  constructor(options: RunManagerOptions) {
    const secrets = options.secretRegistry ?? new SecretRegistry();
    this.secrets = secrets;
    this.options = {
      now: () => new Date(),
      shutdownGraceMs: 30_000,
      outboxRunMaxBytes: OUTBOX_RUN_MAX_BYTES,
      outboxTotalMaxBytes: OUTBOX_TOTAL_MAX_BYTES,
      outboxPauseGraceMs: 30_000,
      iteratorCloseMs: ITERATOR_CLOSE_MS,
      logMaxBytes: RUN_LOG_MAX_BYTES,
      ...options,
      secretRegistry: secrets,
      // Every log line from here on is scrubbed of every injected secret (R11).
      logger: redactingLogger(options.logger, (text) => secrets.text(text)),
    };
    this.adapters = new Map(options.adapters.map((adapter) => [adapter.id, adapter]));
  }

  /** Runs accepted on this machine, starting ones included. */
  activeRuns(): string[] {
    return [...this.runs.keys()];
  }

  /**
   * Removes every secret value any run here was given from `text`. The runner channel passes
   * everything it sends through this, so no error text can carry a provider key out.
   */
  redact(text: string): string {
    return this.secrets.text(text);
  }

  /**
   * Runs a previous runner process left open: their agent is gone, so each gets an error and
   * `finished { failed }` (retryable: the dispatcher continues from the last checkpoint).
   */
  async recover(): Promise<void> {
    await Promise.all(
      this.options.outbox.list().map(async (run) => {
        if (run.closed || this.runs.has(run.runId)) return;
        // Crashed after its last event (finished, or paused at a checkpoint) but before it was
        // marked closed: just close it.
        if (run.last?.type === "finished" || run.last?.type === "paused") {
          await run.close();
          return;
        }
        this.options.logger.warn(
          { runId: run.runId },
          "closing a run the previous runner left open",
        );
        await this.emit(run, new Redactor([]), {
          type: "error",
          payload: { message: RESTARTED, retryable: true, code: "RUNNER_RESTARTED" },
        });
        await this.emit(run, new Redactor([]), {
          type: "finished",
          payload: { outcome: "failed" },
        });
        await run.close();
      }),
    );
  }

  /**
   * Starts a run. Resolves once its sandbox is ready and its adapter started, with null, or with
   * the reason it could not start. Starting a run this runner already has is a no-op. The run is
   * reserved before anything is awaited, so two starts of one run never both go ahead, and a
   * stop or shutdown while it is starting keeps its agent from ever starting.
   */
  start(spec: RunSpec): Promise<RunnerCommandError | null> {
    const { outbox, maxConcurrency } = this.options;
    if (this.runs.has(spec.runId) || outbox.get(spec.runId) !== undefined) {
      return Promise.resolve(null);
    }
    const adapter = this.adapters.get(spec.adapter);
    if (adapter === undefined) {
      return Promise.resolve(
        failure("unknown_adapter", `This machine has no ${spec.adapter} adapter`),
      );
    }
    if (this.runs.size >= maxConcurrency) {
      return Promise.resolve(
        failure("at_capacity", `This machine runs at most ${String(maxConcurrency)} at once`),
      );
    }
    const reservation = { spec, abort: new AbortController() } as Reservation;
    this.runs.set(spec.runId, reservation);
    reservation.started = this.launch(reservation, adapter).then(
      (result) => {
        if (result !== null) this.runs.delete(spec.runId);
        return result;
      },
      (error: unknown) => {
        this.runs.delete(spec.runId);
        // Anything unexpected is answered as a typed refusal, never a dropped connection.
        this.options.logger.error({ err: error, runId: spec.runId }, "run could not start");
        const message = this.redact(errorText(error));
        if (error instanceof KeyStoreError) return failure("secret_missing", message);
        if (error instanceof GitVersionError) return failure("git_unsupported", message);
        if (error instanceof BranchExistsError) return failure("branch_exists", message);
        if (error instanceof WorktreeError || error instanceof PathGuardError) {
          return failure("worktree_failed", message);
        }
        return failure("runner_failed", message);
      },
    );
    return reservation.started;
  }

  private async launch(
    reservation: Reservation,
    adapter: AgentAdapter,
  ): Promise<RunnerCommandError | null> {
    const { home, outbox, secrets, logger } = this.options;
    const { spec, abort } = reservation;
    const stopped = () => failure("invalid_run", STOPPED_BEFORE_START);
    // Read afresh each time: a stop can land during any await below.
    const isStopped = () => abort.signal.aborted;
    if (await outbox.ended(spec.runId)) {
      return failure("invalid_run", `Run ${spec.runId} already ended on this machine`);
    }
    // Before the keychain is read or anything is created (cached per Git binary).
    await requireGitVersion();
    if (isStopped()) return stopped();
    const injected: Record<string, string> = {};
    for (const secret of spec.secrets) {
      const value = await secrets.get(secret.ref);
      if (isStopped()) return stopped();
      if (value === null) {
        return failure("secret_missing", `${secret.ref} is not in this machine’s keychain`);
      }
      // Known before anything else can fail, so even a failure right after is scrubbed.
      this.secrets.add(value);
      injected[secret.env] = value;
    }
    const secretValues = Object.values(injected);
    // An allow-list, never the runner's whole environment (docs/14 §2).
    const env = agentEnvironment(process.env, adapter.envAllowlist ?? [], injected);
    const worktree = await home.prepareWorktree(spec);
    const workdir = worktree.path;
    if (isStopped()) return stopped();
    const baseline = (await worktree.git.run(["rev-parse", "HEAD"])).trim();
    const logPath = home.logFile(spec.project, spec.runId);
    await mkdir(dirname(logPath), { recursive: true, mode: 0o700 });
    if (isStopped()) return stopped();
    const runOutbox = await outbox.create(spec.runId, spec.project);
    const run: ActiveRun = {
      spec,
      adapter,
      outbox: runOutbox,
      workdir,
      git: worktree.git,
      baseline,
      redactor: new Redactor(secretValues),
      abort,
      log: new RunLog(logPath, this.options.logMaxBytes, () => {
        // The log cannot be written: end the agent; the run fails with the reason.
        abort.abort();
        void adapter.stop(spec.runId).catch(() => undefined);
      }),
      processes: new Set(),
      pausing: false,
      pauseReason: undefined,
      done: Promise.resolve(),
    };
    const context: RunContext = {
      register: (agent: AgentProcess) => {
        run.processes.add(agent);
      },
      workdir,
      env,
      signal: abort.signal,
      redact: (text: string) => run.redactor.text(text),
      output: (stream: OutputStream, line: string) =>
        run.log.write(`${this.options.now().toISOString()} ${stream} ${run.redactor.text(line)}\n`),
    };
    if (isStopped()) {
      await run.log.end();
      await outbox.remove(spec.runId);
      return stopped();
    }
    let events: AsyncIterable<AdapterEvent>;
    try {
      events = adapter.start(spec, context);
    } catch (error) {
      await run.log.end();
      await outbox.remove(spec.runId);
      return failure("adapter_failed", errorText(error));
    }
    reservation.run = run;
    run.done = this.execute(run, events).catch((error: unknown) => {
      logger.error({ err: error, runId: spec.runId }, "run bookkeeping failed");
    });
    logger.info({ runId: spec.runId, taskKey: spec.taskKey, adapter: adapter.id }, "run started");
    return null;
  }

  /**
   * The server refused this run's events (it was never sent here): stop the agent and wait for
   * the run to end, so its outbox can go.
   */
  async discard(runId: string): Promise<void> {
    const reservation = this.runs.get(runId);
    if (reservation === undefined) return;
    reservation.abort.abort();
    await reservation.started;
    const run = reservation.run;
    if (run === undefined) return;
    await run.adapter.stop(runId).catch(() => undefined);
    await run.done;
  }

  async send(runId: string, message: string): Promise<RunnerCommandError | null> {
    return this.forward(runId, "send", (run) => run.adapter.send(runId, message));
  }

  /**
   * Asks the agent to stop at a safe point; the run then checkpoints and ends without `finished`.
   * A run still starting is stopped before its agent runs.
   */
  async pause(runId: string): Promise<RunnerCommandError | null> {
    return this.forward(runId, "pause", (run) => {
      markPausing(run, "requested");
      return run.adapter.pause(runId);
    });
  }

  /**
   * Cancels the run: the adapter ends its process and reports `finished { cancelled }`. The
   * run's signal is aborted too, so a stop that arrives before the process exists still lands,
   * and a run still starting never starts its agent.
   */
  async stop(runId: string): Promise<RunnerCommandError | null> {
    return this.forward(runId, "stop", async (run) => {
      run.abort.abort();
      await run.adapter.stop(runId);
    });
  }

  /** Waits for a run to end (tests and shutdown). */
  async settled(runId: string): Promise<void> {
    const reservation = this.runs.get(runId);
    if (reservation === undefined) return;
    await reservation.started;
    await reservation.run?.done;
  }

  /**
   * Runner shutdown: runs still starting are stopped before their agent runs; running ones are
   * paused so they checkpoint, then stopped if they are still going after the grace period.
   */
  async shutdown(): Promise<void> {
    const reservations = [...this.runs.values()];
    for (const reservation of reservations) {
      if (reservation.run === undefined) reservation.abort.abort();
    }
    await Promise.all(reservations.map((reservation) => reservation.started));
    const runs = reservations.flatMap((reservation) =>
      reservation.run === undefined ? [] : [reservation.run],
    );
    await Promise.all(
      runs.map(async (run) => {
        markPausing(run, "runner_stopping");
        await run.adapter.pause(run.spec.runId).catch((error: unknown) => {
          this.options.logger.warn({ err: error, runId: run.spec.runId }, "pause failed; stopping");
          run.abort.abort();
        });
      }),
    );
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
    kind: "send" | "pause" | "stop",
    action: (run: ActiveRun) => Promise<void>,
  ): Promise<RunnerCommandError | null> {
    const reservation = this.runs.get(runId);
    if (reservation === undefined) {
      return failure("unknown_run", `No run ${runId} is going on this machine`);
    }
    const run = reservation.run;
    if (run === undefined) {
      // Still starting. A message has nothing to go to yet: refused, the run goes on (R13).
      // Stop and pause end it before its agent starts.
      if (kind === "send") {
        return failure("run_not_ready", `Run ${runId} is still starting; send the message again`);
      }
      reservation.abort.abort();
      return null;
    }
    try {
      await action(run);
      return null;
    } catch (error) {
      return failure("adapter_failed", this.redact(errorText(error)));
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
    const failures: RunFailure[] = [];
    let outcome: RunOutcome | undefined;
    let ended = false;
    try {
      // consume() also gets the adapter's iterator, inside its own protection (R19).
      const consumed = await this.consume(run, events, failures, log);
      outcome = await this.finalizeRun(run, consumed, failures, log);
      ended = true;
    } catch (error) {
      // Only reachable through a bug in the runner itself. Still end the run as failed, and
      // still terminate every registered agent process group and report any refusal.
      log.error({ code: "RUNNER_FAILED", err: error }, "run could not be finalised");
      run.abort.abort();
      await this.record(
        run,
        {
          type: "error",
          payload: {
            message: run.redactor.text(errorText(error)),
            retryable: true,
            code: "RUNNER_FAILED",
          },
        },
        log,
      );
      const terminated = await this.terminateRegistered(run);
      let failureIndex = 0;
      const recordNext = async (): Promise<boolean> => {
        if (failureIndex >= terminated.length) return false;
        const failure = terminated[failureIndex];
        failureIndex += 1;
        if (failure === undefined) return false;
        log.error({ code: failure.code, reason: failure.message }, "run failed");
        await this.record(
          run,
          {
            type: "error",
            payload: {
              message: failure.message,
              retryable: failure.retryable,
              code: failure.code,
            },
          },
          log,
        );
        return true;
      };
      const __poll_recordNext = (): Promise<void> =>
        recordNext().then((again) => (again ? __poll_recordNext() : undefined));
      await __poll_recordNext();
      await this.record(run, { type: "finished", payload: { outcome: "failed" } }, log);
      outcome = "failed";
    } finally {
      await run.outbox.close().catch((error: unknown) => {
        log.error({ err: error }, "run outbox could not be closed");
      });
      await run.log.end();
      this.runs.delete(run.spec.runId);
    }
    log.info({ outcome: outcome ?? (ended ? "paused" : "failed") }, "run ended");
  }

  /** True when this run, or all runs together, hold more unacked events than allowed. */
  private overCap(run: ActiveRun): boolean {
    return (
      run.outbox.unackedBytes > this.options.outboxRunMaxBytes ||
      this.options.outbox.unackedBytes() > this.options.outboxTotalMaxBytes
    );
  }

  /**
   * Watches one run against the outbox caps for as long as it runs. The moment a cap is crossed
   * (seen after an append, or by a periodic check while the adapter is busy), the run is paused
   * once, with the reason as an event, and a deadline starts. Neither depends on the adapter:
   * `pause()` is not awaited, and the deadline fires even while `next()` or `pause()` never
   * settle. Back under the caps before it, the deadline is cancelled.
   */
  private capGuard(run: ActiveRun, log: Logger): CapGuard {
    let deadline: NodeJS.Timeout | undefined;
    const deadlineHit = new AbortController();
    const expire = (): void => {
      deadlineHit.abort();
    };
    const check = (): void => {
      if (!this.overCap(run)) {
        if (deadline !== undefined) clearTimeout(deadline);
        deadline = undefined;
        return;
      }
      if (deadline !== undefined) return;
      deadline = setTimeout(() => {
        if (this.overCap(run)) expire();
        else deadline = undefined;
      }, this.options.outboxPauseGraceMs);
      deadline.unref();
      if (!run.pausing) {
        markPausing(run, "outbox_full");
        log.warn({ unackedBytes: run.outbox.unackedBytes }, "outbox full; pausing the run");
        void this.emit(run.outbox, run.redactor, {
          type: "error",
          payload: { message: OUTBOX_FULL, retryable: true, code: "OUTBOX_FULL_PAUSED" },
        }).catch((error: unknown) => {
          log.error({ err: error }, "could not record the outbox-full reason");
        });
        run.adapter.pause(run.spec.runId).catch(() => {
          run.abort.abort();
        });
      }
    };
    // The other runs' appends count toward the total cap too, and they do not call us.
    const poll = setInterval(check, Math.min(250, this.options.outboxPauseGraceMs));
    poll.unref();
    return {
      check,
      expired: deadlineHit.signal,
      waitForRoom: async () => {
        const room = await untilAborted(
          this.options.outbox.waitUntil(
            () => !this.overCap(run),
            Date.now() + this.options.outboxPauseGraceMs,
          ),
          deadlineHit.signal,
        );
        return room === true ? "room" : "expired";
      },
      dispose: () => {
        clearInterval(poll);
        if (deadline !== undefined) clearTimeout(deadline);
      },
    };
  }

  /**
   * Reads the adapter's stream until it ends, reports `finished`, fails, or a cap deadline passes,
   * storing each event. Records what happened; never decides the outcome (finalizeRun does).
   */
  private async consume(
    run: ActiveRun,
    events: AsyncIterable<AdapterEvent>,
    failures: RunFailure[],
    log: Logger,
  ): Promise<Consumed> {
    const { outbox, redactor } = run;
    const result: Consumed = {
      iterator: undefined,
      finished: undefined,
      limited: false,
      nextPending: false,
    };
    const guard = this.capGuard(run, log);
    try {
      // The adapter's code too: a throw here is the adapter failing, like any other.
      const iterator = events[Symbol.asyncIterator]();
      result.iterator = iterator;
      const step = async (): Promise<boolean> => {
        // Over a cap: read nothing more until acks bring the run under it, or the deadline.
        if (this.overCap(run)) {
          guard.check();
          if ((await guard.waitForRoom()) === "expired") {
            failures.push({ code: "OUTBOX_FULL", message: OUTBOX_FULL_STOPPED, retryable: true });
            return false;
          }
        }
        result.nextPending = true;
        const next = await untilAborted(iterator.next(), guard.expired);
        if (next === "expired") {
          failures.push({ code: "OUTBOX_FULL", message: OUTBOX_FULL_STOPPED, retryable: true });
          return false;
        }
        result.nextPending = false;
        if (next.done === true) return false;
        const event = next.value;
        if (event.type === "finished") {
          result.finished = event.payload.outcome;
          return false;
        }
        if (event.type === "rate_limited") result.limited = true;
        await this.emit(outbox, redactor, countableUsage(event, log));
        guard.check();
        return true;
      };
      const __poll_step = (): Promise<void> =>
        step().then((again) => (again ? __poll_step() : undefined));
      await __poll_step();
    } catch (error) {
      result.nextPending = false;
      failures.push({
        code: "ADAPTER_FAILED",
        message: redactor.text(errorText(error)),
        retryable: true,
      });
    } finally {
      guard.dispose();
    }
    return result;
  }

  /**
   * Ends a run, in fixed steps that each always run whatever happened before (docs/06 §5):
   * 1. close the adapter's stream (its cleanup), bounded, catching synchronous and asynchronous
   *    failures alike;
   * 2. terminate every process group the adapter registered;
   * 3. note a run log that could not be written;
   * 4. checkpoint commit and handoff check (not for a cancelled run);
   * 5. store one `error` per failure, primary first, then exactly one terminal event.
   * Failures are only ever added to the list, never replaced or dropped, and each is logged.
   * The run succeeded only when its adapter said so and the list is empty. Returns the outcome
   * (undefined: paused without a failure, which ends without `finished`).
   */
  private async closeAdapterStream(
    run: ActiveRun,
    consumed: Consumed,
    failures: RunFailure[],
    outboxFull: boolean,
  ): Promise<void> {
    // 1. Close the adapter's stream. Called inside an async function, so a synchronous throw
    // from return() lands in the same catch as a rejection (R17). Not waited for when a next()
    // never came back: its return() would queue behind it.
    const iterator = consumed.iterator;
    let closed: "closed" | "timeout";
    if (iterator === undefined) {
      // The stream never opened: nothing to close.
      closed = "closed";
    } else if (consumed.nextPending) {
      void (async () => iterator.return?.())().catch(() => undefined);
      closed = "timeout";
    } else {
      closed = await Promise.race([
        (async () => {
          try {
            await iterator.return?.();
          } catch (error) {
            failures.push({
              code: "CLEANUP_FAILED",
              message: run.redactor.text(errorText(error)),
              retryable: true,
            });
          }
          return "closed" as const;
        })(),
        new Promise<"timeout">((resolve) =>
          setTimeout(() => {
            resolve("timeout");
          }, this.options.iteratorCloseMs).unref(),
        ),
      ]);
    }
    if (closed !== "timeout") return;
    run.abort.abort();
    if (!consumed.nextPending || !outboxFull) {
      failures.push({ code: "CLEANUP_TIMEOUT", message: CLEANUP_TIMEOUT, retryable: true });
    }
  }

  private async checkpointAndHandoff(
    run: ActiveRun,
    consumed: Consumed,
    notes: RunFailure[],
    paused: boolean,
    log: Logger,
  ): Promise<void> {
    // 4. P1: a checkpoint commit and an updated HANDOFF.md. Also for a cancelled run that
    // failed (its work is kept), not for a clean cancel. A paused run stays paused and
    // resumable: a missing handoff or a failed checkpoint is reported (retryable) but does not
    // end it; the handoff is required again when it eventually finishes (R20).
    try {
      const head = await this.checkpoint(run);
      if (head !== run.baseline) {
        await this.record(run, { type: "checkpoint", payload: { sha: head } }, log);
      }
      const wantsHandoff = consumed.finished === "succeeded" || paused;
      if (wantsHandoff && !(await this.handoffUpdated(run, head))) {
        notes.push({ code: "HANDOFF_MISSING", message: HANDOFF_MISSING, retryable: paused });
      }
    } catch (error) {
      // A sandbox whose Git link was changed fails the run for good: a retry meets it again.
      // So does one whose Git settings changed while the runner was using Git there.
      const refused = error instanceof UntrustedSandboxError;
      const changed = error instanceof GitSettingsChangedError;
      let code: "GIT_REFUSED" | "GIT_CHANGED" | "CHECKPOINT_FAILED";
      if (refused) code = "GIT_REFUSED";
      else if (changed) code = "GIT_CHANGED";
      else code = "CHECKPOINT_FAILED";
      notes.push({
        code,
        message: run.redactor.text(errorText(error)),
        retryable: !refused && !changed,
      });
    }
  }

  private async recordErrors(
    run: ActiveRun,
    items: readonly RunFailure[],
    log: Logger,
    level: "warn" | "error",
  ): Promise<void> {
    await items.reduce<Promise<void>>(
      (prev, item) =>
        prev.then(async () => {
          if (level === "warn") {
            log.warn({ code: item.code, reason: item.message }, "paused run needs attention");
          } else {
            log.error({ code: item.code, reason: item.message }, "run failed");
          }
          await this.record(
            run,
            {
              type: "error",
              payload: {
                message: item.message,
                retryable: level === "warn" ? true : item.retryable,
                code: item.code,
              },
            },
            log,
          );
        }),
      Promise.resolve(),
    );
  }

  private async recordTerminal(
    run: ActiveRun,
    consumed: Consumed,
    outcome: RunOutcome | undefined,
    log: Logger,
  ): Promise<void> {
    if (outcome !== undefined) {
      await this.record(run, { type: "finished", payload: { outcome } }, log);
      return;
    }
    // The last event of a paused run, after its checkpoint: the server then knows this machine
    // is done with it (it may be resumed) and why it paused.
    const reason = consumed.limited ? "rate_limited" : (run.pauseReason ?? "requested");
    await this.record(run, { type: "paused", payload: { reason } }, log);
  }

  private async finalizeRun(
    run: ActiveRun,
    consumed: Consumed,
    failures: RunFailure[],
    log: Logger,
  ): Promise<RunOutcome | undefined> {
    const { spec } = run;
    const outboxFull = failures.some((failure) => failure.code === "OUTBOX_FULL");
    if (outboxFull) {
      // Paused, given its grace, still over the cap: stop it, whatever its pending promises
      // are doing. The abort signal makes the adapter end its process (R8).
      run.abort.abort();
      void Promise.resolve()
        .then(() => run.adapter.stop(spec.runId))
        .catch(() => undefined);
    }

    await this.closeAdapterStream(run, consumed, failures, outboxFull);

    // 2. Never trust that the agent is gone: terminate every registered group directly. Each
    // refusal is its own failure, with its group id (R18).
    failures.push(...(await this.terminateRegistered(run)));

    // 3. The run log.
    if (run.log.failure !== undefined) {
      failures.push({
        code: "LOG_FAILED",
        message: `Diwan can’t write this run's log at ${run.log.path} (${(run.log.failure as NodeJS.ErrnoException).code ?? run.log.failure.message}). Free up space or fix the folder's permissions, then retry the run.`,
        retryable: false,
      });
    }

    const paused =
      consumed.finished === undefined && failures.length === 0 && (run.pausing || consumed.limited);
    if (consumed.finished === undefined && failures.length === 0 && !paused) {
      failures.push({ code: "NO_FINISH", message: NO_FINISH, retryable: true });
    }

    const notes: RunFailure[] = paused ? [] : failures;
    if (consumed.finished !== "cancelled" || failures.length > 0) {
      await this.checkpointAndHandoff(run, consumed, notes, paused, log);
    }
    if (paused) await this.recordErrors(run, notes, log, "warn");

    // 5. Every failure, primary first, then exactly one terminal event.
    await this.recordErrors(run, failures, log, "error");
    let outcome: RunOutcome | undefined;
    if (failures.length > 0) outcome = "failed";
    else if (paused) outcome = undefined;
    else outcome = consumed.finished;
    await this.recordTerminal(run, consumed, outcome, log);
    return outcome;
  }

  /**
   * Terminates every agent process group the adapter registered, directly. Each refusal is
   * returned as its own failure, with its group id (R18).
   */
  private async terminateRegistered(run: ActiveRun): Promise<RunFailure[]> {
    const results = await Promise.all(
      [...run.processes].map(async (agent): Promise<RunFailure | null> => {
        try {
          await agent.terminate(AGENT_STOP_GRACE_MS);
          return null;
        } catch (error) {
          return {
            code: "PROCESS_GROUP",
            message: run.redactor.text(errorText(error)),
            retryable: false,
          };
        }
      }),
    );
    return results.flatMap((failure) => (failure === null ? [] : [failure]));
  }

  /** Stores an event; a failure to store is logged and never stops the run from ending. */
  private async record(run: ActiveRun, event: AdapterEvent, log: Logger): Promise<void> {
    try {
      await this.emit(run.outbox, run.redactor, event);
    } catch (error) {
      log.error({ err: error, type: event.type }, "run event could not be stored");
    }
  }

  /**
   * Commits whatever the agent left uncommitted, and returns the sandbox's HEAD. Every Git call
   * goes through the run's {@link HardenedGit}: no hook, filter, diff driver, pager or signing
   * program runs, and a change that needs a filter is refused rather than stored wrong.
   */
  private async checkpoint(run: ActiveRun): Promise<string> {
    const { git, spec } = run;
    const status = await git.run(
      ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--ignore-submodules=all"],
      { paths: "all" },
    );
    if (status !== "") {
      await git.refuseFiltered(changedPaths(status));
      const identity = await this.identity(git);
      await git.run(["add", "--all"], { settings: identity, paths: "all" });
      await git.run(
        [
          "commit",
          "--no-verify",
          "--no-gpg-sign",
          "--quiet",
          "-m",
          `chore(${spec.taskKey}): checkpoint\n\nRun ${spec.runId}`,
        ],
        { settings: identity, paths: "all" },
      );
    }
    return (await git.run(["rev-parse", "HEAD"])).trim();
  }

  /**
   * Who the checkpoint commit is by: the repository's identity, else the owner's global one (read
   * by the runner, since Git does not read global settings here), else the runner's own.
   */
  private async identity(git: HardenedGit): Promise<Record<string, string>> {
    const local = new Map(
      (await git.settings()).map((setting) => [setting.key, setting.value ?? ""] as const),
    );
    const owner = await ownerGitDefaults(this.options.home.gitHome);
    const email = local.get("user.email") ?? owner.email;
    if (email === undefined || email === "") {
      return {
        "user.name": "Diwan runner",
        "user.email": `runner@${this.machineSlug()}.diwan.invalid`,
      };
    }
    const settings: Record<string, string> = {};
    if (!local.has("user.email")) settings["user.email"] = email;
    const name = local.get("user.name") ?? owner.name;
    if (!local.has("user.name") && name !== undefined) settings["user.name"] = name;
    return settings;
  }

  /**
   * The handoff note counts only when it exists at the checkpoint, is not empty, and differs
   * from the run's start (docs/06 §5, P1). Deleting or emptying it fails the run.
   */
  private async handoffUpdated(run: ActiveRun, head: string): Promise<boolean> {
    if (head === run.baseline) return false;
    const size = await run.git.exec(["cat-file", "-s", `${head}:HANDOFF.md`]);
    if (size.code !== 0 || Number(size.stdout.trim()) <= 0) return false;
    const result = await run.git.exec(
      [
        "diff",
        "--quiet",
        "--no-ext-diff",
        "--no-textconv",
        "--ignore-submodules=all",
        run.baseline,
        head,
        "--",
        "HANDOFF.md",
      ],
      { paths: ["HANDOFF.md"] },
    );
    // --quiet: 1 means it differs, 0 means unchanged, anything else is Git failing.
    if (result.code !== 0 && result.code !== 1) {
      const detail = (result.stderr || result.stdout).trim().split("\n").at(-1) ?? "";
      throw new WorktreeError(`git diff failed: ${detail}`);
    }
    return result.code === 1;
  }

  private machineSlug(): string {
    return this.options.machineName.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-") || "machine";
  }
}

/**
 * The paths `git status --porcelain=v1 -z` lists that Git will store content for: a rename or
 * copy is followed by its old path, and deletions store nothing.
 */
function changedPaths(status: string): string[] {
  const fields = status.split("\0");
  const paths: string[] = [];
  for (let index = 0; index < fields.length; index += 1) {
    const field = fields[index] ?? "";
    if (field.length < 4) continue;
    const [x, y] = [field[0], field[1]];
    if (x === "R" || x === "C") index += 1;
    if (x !== "D" && y !== "D") paths.push(field.slice(3));
  }
  return paths;
}

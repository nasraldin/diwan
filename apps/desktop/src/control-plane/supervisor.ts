import { setTimeout as sleep } from "node:timers/promises";

import type { Logger } from "pino";

import {
  type ComponentName,
  type ComponentState,
  type ComponentStatus,
  type ControlPlaneError,
  ControlPlaneFailure,
  type ControlPlanePhase,
  type ControlPlaneStatus,
  controlPlaneError,
} from "./status.js";

/** One managed part of the control plane (Postgres, Temporal, the API server). */
export interface Component {
  readonly name: ComponentName;
  /**
   * Starts it and resolves once it is ready (the readiness gate). Rejects with a
   * {@link ControlPlaneFailure} when it cannot start; any other error counts as `start_failed`.
   * `signal` aborts when the supervisor gives up waiting.
   */
  start(signal: AbortSignal): Promise<void>;
  /** Stops it, cleanly if it can. Safe to call at any time, also while starting. */
  stop(): Promise<void>;
  /** One health check: true when healthy. */
  check(): Promise<boolean>;
  /** Called when it exits on its own after it started (a crash, kill -9, …). */
  onExit(listener: () => void): void;
}

export interface SupervisorOptions {
  /** In start order; each one needs all before it. */
  components: readonly Component[];
  logger: Logger;
  /** Runs before the first component starts (data folder, lock, secret key). */
  prepare?: () => Promise<void>;
  /** Runs after the last component stopped (releases the lock). */
  release?: () => Promise<void>;
  /** Extra fields of the status, owned by the caller. */
  extras?: () => Pick<ControlPlaneStatus, "serverUrl" | "setupCodeAvailable">;
  /** Time between health rounds. 5 s by default. */
  healthIntervalMs?: number;
  /** Consecutive failed checks before a restart. 3 by default. */
  unhealthyAfter?: number;
  /** One check's time limit. 3 s by default. */
  checkTimeoutMs?: number;
  /** Readiness limit per component. 120 s by default (initdb on a slow disk). */
  startTimeoutMs?: number;
  /** Backoff before restart n: initial × 2^(n−1), capped. 1 s and 30 s by default. */
  backoff?: { initialMs: number; maxMs: number };
  /** More restarts of one component than this within the window is a crash loop. 5 in 5 min. */
  crashLoop?: { maxRestarts: number; windowMs: number };
}

interface Entry {
  component: Component;
  state: ComponentState;
  restarts: number;
  lastError: ControlPlaneError | null;
  failures: number;
  restartTimes: number[];
  restarting: Promise<void> | null;
}

// State changes while awaiting; reading through these keeps the type checker from assuming
// it cannot have changed.
const isAborted = (signal: AbortSignal): boolean => signal.aborted;
const isLive = (entry: { state: ComponentState }): boolean =>
  entry.state === "ready" || entry.state === "unhealthy";

const asFailure = (error: unknown, component: ComponentName | null): ControlPlaneFailure =>
  error instanceof ControlPlaneFailure
    ? error
    : new ControlPlaneFailure("start_failed", component, "unexpected error", { cause: error });

export type StatusListener = (status: ControlPlaneStatus) => void;

/**
 * Starts the components in order, waits for each to be ready, checks their health, restarts a
 * component that exits or stays unhealthy (with exponential backoff), and stops everything in
 * reverse order. A component that keeps failing is a crash loop: everything stops and the
 * status says `failed` with `crash_loop` until {@link retry}. Plain Node: no Electron here.
 */
export class Supervisor {
  private readonly options: SupervisorOptions;
  private readonly logger: Logger;
  private readonly entries: Entry[];
  private readonly listeners = new Set<StatusListener>();
  private phase: ControlPlanePhase = "stopped";
  private error: ControlPlaneError | null = null;
  private running: Promise<ControlPlaneStatus> | null = null;
  private stopping: Promise<void> | null = null;
  private halt = new AbortController();
  private healthLoop: Promise<void> | null = null;
  private prepared = false;

  constructor(options: SupervisorOptions) {
    this.options = options;
    this.logger = options.logger;
    this.entries = options.components.map((component) => ({
      component,
      state: "stopped",
      restarts: 0,
      lastError: null,
      failures: 0,
      restartTimes: [],
      restarting: null,
    }));
    for (const entry of this.entries) {
      entry.component.onExit(() => {
        this.handleExit(entry);
      });
    }
  }

  status(): ControlPlaneStatus {
    const extras = this.options.extras?.() ?? { serverUrl: null, setupCodeAvailable: false };
    return {
      phase: this.phase,
      components: this.entries.map((entry): ComponentStatus => ({
        name: entry.component.name,
        state: entry.state,
        restarts: entry.restarts,
        lastError: entry.lastError,
      })),
      serverUrl: this.phase === "stopped" ? null : extras.serverUrl,
      error: this.error,
      setupCodeAvailable: extras.setupCodeAvailable,
    };
  }

  /** Calls `listener` with every new status. Returns the unsubscribe function. */
  subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Tells subscribers the status changed (also used for the caller's {@link extras}). */
  notify(): void {
    const status = this.status();
    for (const listener of this.listeners) {
      try {
        listener(status);
      } catch (error) {
        this.logger.warn({ err: error }, "status listener failed");
      }
    }
  }

  /** Starts everything; resolves with `ready` or `failed` (never rejects). */
  start(): Promise<ControlPlaneStatus> {
    if (this.running !== null) return this.running;
    this.running = this.run();
    return this.running;
  }

  /** After `failed`: stops what is left and starts again, with the restart counts cleared. */
  async retry(): Promise<ControlPlaneStatus> {
    if (this.phase !== "failed") return this.status();
    await this.stop();
    for (const entry of this.entries) {
      entry.restarts = 0;
      entry.restartTimes = [];
      entry.lastError = null;
    }
    this.error = null;
    return this.start();
  }

  /** Stops every component in reverse order and releases the data folder. Idempotent. */
  stop(): Promise<void> {
    this.stopping ??= this.shutdown().finally(() => {
      this.stopping = null;
    });
    return this.stopping;
  }

  private setPhase(phase: ControlPlanePhase): void {
    if (this.phase === phase) return;
    this.phase = phase;
    this.logger.info({ phase, error: this.error?.code }, "control plane phase");
    this.notify();
  }

  private setState(entry: Entry, state: ComponentState): void {
    if (entry.state === state) return;
    entry.state = state;
    this.logger.info(
      { component: entry.component.name, state, restarts: entry.restarts },
      "component state",
    );
    if (this.phase === "ready" || this.phase === "degraded") {
      this.phase = this.entries.every((each) => each.state === "ready") ? "ready" : "degraded";
    }
    this.notify();
  }

  private async run(): Promise<ControlPlaneStatus> {
    this.halt = new AbortController();
    this.error = null;
    this.setPhase("starting");
    try {
      if (!this.prepared) {
        await this.options.prepare?.();
        this.prepared = true;
      }
      let index = 0;
      const startNext = async (): Promise<boolean> => {
        if (index >= this.entries.length || this.halt.signal.aborted) return false;
        const next = this.entries[index];
        index += 1;
        if (next === undefined) return false;
        await this.startComponent(next);
        return true;
      };
      const __poll_startNext = (): Promise<void> =>
        startNext().then((again) => (again ? __poll_startNext() : undefined));
      await __poll_startNext();
    } catch (error) {
      const failure = asFailure(error, null);
      if (!this.halt.signal.aborted) {
        this.logger.error({ err: failure }, "control plane failed to start");
        await this.fail(failure.toError());
      }
      return this.status();
    }
    if (this.halt.signal.aborted) return this.status();
    this.setPhase("ready");
    this.healthLoop = this.checkHealth(this.halt.signal);
    return this.status();
  }

  private async startComponent(entry: Entry): Promise<void> {
    const { component } = entry;
    this.setState(entry, "starting");
    const abort = new AbortController();
    const limit = this.options.startTimeoutMs ?? 120_000;
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        abort.abort();
        reject(
          new ControlPlaneFailure(
            "start_timeout",
            component.name,
            `not ready after ${String(limit)} ms`,
          ),
        );
      }, limit);
    });
    const onHalt = () => {
      abort.abort();
    };
    this.halt.signal.addEventListener("abort", onHalt);
    const starting = component.start(abort.signal);
    try {
      await Promise.race([starting, timeout]);
      entry.failures = 0;
      this.setState(entry, "ready");
    } catch (error) {
      const failure = asFailure(error, component.name);
      entry.lastError = controlPlaneError(failure.code, failure.component ?? component.name);
      // A start cut off by the timeout may still spawn its process: let it settle (it sees the
      // aborted signal), then stop whatever it left running.
      abort.abort();
      await Promise.race([starting.catch(() => undefined), sleep(30_000)]);
      await component.stop().catch((stopError: unknown) => {
        this.logger.warn({ err: stopError, component: component.name }, "stop after failure");
      });
      this.setState(entry, "stopped");
      throw failure;
    } finally {
      clearTimeout(timer);
      this.halt.signal.removeEventListener("abort", onHalt);
    }
  }

  private handleExit(entry: Entry): void {
    if (this.phase !== "ready" && this.phase !== "degraded") return;
    if (entry.state !== "ready" && entry.state !== "unhealthy") return;
    this.logger.warn({ component: entry.component.name }, "component exited");
    this.scheduleRestart(entry);
  }

  private scheduleRestart(entry: Entry): void {
    if (entry.restarting !== null || this.halt.signal.aborted) return;
    entry.restarting = this.restartLoop(entry).finally(() => {
      entry.restarting = null;
    });
  }

  private async restartLoop(entry: Entry): Promise<void> {
    const { initialMs, maxMs } = this.options.backoff ?? { initialMs: 1_000, maxMs: 30_000 };
    const { maxRestarts, windowMs } = this.options.crashLoop ?? {
      maxRestarts: 5,
      windowMs: 5 * 60_000,
    };
    const signal = this.halt.signal;
    for (;;) {
      if (signal.aborted) return;
      const now = Date.now();
      entry.restartTimes = entry.restartTimes.filter((at) => at > now - windowMs);
      if (entry.restartTimes.length >= maxRestarts) {
        entry.lastError = controlPlaneError("crash_loop", entry.component.name);
        this.logger.error(
          { component: entry.component.name, restarts: entry.restartTimes.length, windowMs },
          "crash loop: giving up",
        );
        await this.fail(entry.lastError, entry);
        return;
      }
      entry.restartTimes.push(now);
      entry.restarts += 1;
      this.setState(entry, "restarting");
      await entry.component.stop().catch((error: unknown) => {
        this.logger.warn({ err: error, component: entry.component.name }, "stop before restart");
      });
      const delay = Math.min(maxMs, initialMs * 2 ** (entry.restartTimes.length - 1));
      this.logger.info({ component: entry.component.name, delayMs: delay }, "restarting");
      try {
        await sleep(delay, undefined, { signal });
        await this.dependenciesReady(entry, signal);
        await this.startComponent(entry);
        return;
      } catch (error) {
        if (isAborted(signal)) return;
        this.logger.warn({ err: error, component: entry.component.name }, "restart failed");
      }
    }
  }

  /** Waits until every component before this one is ready. */
  private async dependenciesReady(entry: Entry, signal: AbortSignal): Promise<void> {
    const before = this.entries.slice(0, this.entries.indexOf(entry));
    const step = async (): Promise<boolean> => {
      if (before.every((each) => each.state === "ready")) return false;
      await sleep(100, undefined, { signal });
      return true;
    };
    const __poll_step = (): Promise<void> =>
      step().then((again) => (again ? __poll_step() : undefined));
    await __poll_step();
  }

  private async checkHealth(signal: AbortSignal): Promise<void> {
    const interval = this.options.healthIntervalMs ?? 5_000;
    const unhealthyAfter = this.options.unhealthyAfter ?? 3;
    const timeoutMs = this.options.checkTimeoutMs ?? 3_000;
    const checkRound = async (): Promise<boolean> => {
      if (signal.aborted) return false;
      try {
        await sleep(interval, undefined, { signal });
      } catch {
        return false;
      }
      let index = 0;
      let stop = false;
      const checkNext = async (): Promise<boolean> => {
        if (stop || isAborted(signal) || index >= this.entries.length) return false;
        const entry = this.entries[index];
        const at = index;
        index += 1;
        if (entry === undefined) return false;
        // A component is only judged while everything it needs is up.
        if (this.entries.slice(0, at).some((each) => each.state !== "ready")) {
          stop = true;
          return false;
        }
        if (!isLive(entry)) return true;
        const healthy = await Promise.race([
          entry.component.check().catch(() => false),
          sleep(timeoutMs, false),
        ]);
        if (isAborted(signal) || !isLive(entry)) return true;
        if (healthy) {
          entry.failures = 0;
          this.setState(entry, "ready");
          return true;
        }
        entry.failures += 1;
        this.logger.warn(
          { component: entry.component.name, failures: entry.failures },
          "health check failed",
        );
        this.setState(entry, "unhealthy");
        if (entry.failures >= unhealthyAfter) this.scheduleRestart(entry);
        return true;
      };
      const pollCheckNext = (): Promise<void> =>
        checkNext().then((again) => (again ? pollCheckNext() : undefined));
      await pollCheckNext();
      return true;
    };
    const pollRound = (): Promise<void> =>
      checkRound().then((again) => (again ? pollRound() : undefined));
    await pollRound();
  }

  /** Stops everything and reports `failed` with `error`. */
  private async fail(error: ControlPlaneError, culprit?: Entry): Promise<void> {
    // Two components can hit their limits together; the first one reports.
    if (this.error !== null) return;
    this.error = error;
    this.halt.abort();
    await this.stopComponents(culprit);
    if (culprit !== undefined) this.setState(culprit, "failed");
    this.setPhase("failed");
  }

  private async stopComponents(skipWaitFor?: Entry): Promise<void> {
    const stopping = [...this.entries].reverse();
    let index = 0;
    const stopNext = async (): Promise<boolean> => {
      if (index >= stopping.length) return false;
      const entry = stopping[index];
      index += 1;
      if (entry === undefined) return false;
      if (entry.state === "stopped") return true;
      this.setState(entry, "stopping");
      try {
        await entry.component.stop();
      } catch (error) {
        this.logger.warn({ err: error, component: entry.component.name }, "stop failed");
      }
      this.setState(entry, "stopped");
      return true;
    };
    const __poll_stopNext = (): Promise<void> =>
      stopNext().then((again) => (again ? __poll_stopNext() : undefined));
    await __poll_stopNext();
    const loops = this.entries
      .filter((entry) => entry !== skipWaitFor)
      .map((entry) => entry.restarting)
      .filter((loop) => loop !== null);
    await Promise.all(loops);
    await this.healthLoop;
    this.healthLoop = null;
  }

  private async shutdown(): Promise<void> {
    if (this.phase === "stopped") return;
    this.halt.abort();
    this.setPhase("stopping");
    // A start in progress sees the abort; stopping the starting component unblocks it at once.
    await Promise.all(
      this.entries
        .filter((entry) => entry.state === "starting")
        .map((entry) => entry.component.stop().catch(() => undefined)),
    );
    await this.running;
    await this.stopComponents();
    this.running = null;
    if (this.prepared) {
      this.prepared = false;
      await this.options.release?.();
    }
    this.error = null;
    this.setPhase("stopped");
  }
}

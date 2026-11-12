import { access, constants } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import type { Logger } from "pino";

import { grpcHealthCheck } from "./grpc-health.js";
import { type GuardedProcess, type Runtime, childEnvironment, spawnGuarded } from "./guarded.js";
import type { DataLayout } from "./layout.js";
import { commandLine } from "./processes.js";
import { reapRecords } from "./records.js";
import { RotatingLog } from "./rotating-log.js";
import type { ControlPlaneState } from "./state.js";
import { ControlPlaneFailure } from "./status.js";
import type { Component } from "./supervisor.js";

export interface TemporalOptions {
  layout: DataLayout;
  state: ControlPlaneState;
  runtime: Runtime;
  logger: Logger;
  /** The pinned Temporal CLI binary (vendored, see src/vendor). */
  temporalPath: string;
}

/**
 * The Temporal dev server (`temporal server start-dev`, docs/13) with its SQLite store in the
 * data folder, so workflow state survives restarts. Every port is bound to 127.0.0.1, the Web UI
 * is off, and the HTTP API only accepts its own loopback Host, so a web page cannot reach it by
 * DNS rebinding (the dev server otherwise accepts any Host).
 */
export class TemporalComponent implements Component {
  readonly name = "temporal" as const;
  private readonly options: TemporalOptions;
  private readonly logger: Logger;
  private process: GuardedProcess | null = null;
  private grpcPort: number | null = null;
  private log: RotatingLog | null = null;
  private exitListener: (() => void) | null = null;

  constructor(options: TemporalOptions) {
    this.options = options;
    this.logger = options.logger.child({ component: "temporal" });
  }

  /** The frontend's gRPC address, `127.0.0.1:<port>`, for workers and clients. */
  address(): string {
    if (this.grpcPort === null) throw new Error("temporal has not started");
    return `127.0.0.1:${String(this.grpcPort)}`;
  }

  onExit(listener: () => void): void {
    this.exitListener = listener;
  }

  async start(signal: AbortSignal): Promise<void> {
    const { temporalPath, state, layout } = this.options;
    try {
      await access(temporalPath, constants.X_OK);
    } catch (error) {
      throw new ControlPlaneFailure(
        "binary_missing",
        "temporal",
        "the Temporal CLI is not in the app (pnpm --filter @diwan/desktop vendor)",
        { cause: error },
      );
    }
    this.log ??= new RotatingLog(join(layout.logsDir, "temporal.log"));
    await this.reapOrphan();
    const grpc = await state.port("temporal");
    const http = await state.port("temporalHttp");
    const metrics = await state.port("temporalMetrics");
    this.grpcPort = grpc;
    const process = spawnGuarded({
      ...this.options.runtime,
      program: temporalPath,
      args: this.args(grpc, http, metrics),
      stopSignal: "SIGTERM",
      graceMs: 15_000,
      env: childEnvironment(),
      log: this.log,
      record: { dir: this.options.layout.runDir, name: "temporal" },
    });
    this.process = process;
    void process.exited.then((exit) => {
      if (this.process !== process) return;
      this.process = null;
      this.logger.warn({ exit }, "temporal exited");
      this.exitListener?.();
    });
    const step = async (): Promise<boolean> => {
      if (process.done) {
        throw new ControlPlaneFailure("start_failed", "temporal", "exited while starting");
      }
      if (signal.aborted) {
        throw new ControlPlaneFailure("start_timeout", "temporal", "gave up waiting");
      }
      if (await grpcHealthCheck(this.address(), undefined, 1_000)) return false;
      await sleep(200);
      return true;
    };
    const __poll_step = (): Promise<void> =>
      step().then((again) => (again ? __poll_step() : undefined));
    await __poll_step();
    this.logger.info({ port: grpc }, "temporal ready");
  }

  async stop(): Promise<void> {
    const process = this.process;
    this.process = null;
    if (process === null) return;
    const exit = await process.stop();
    this.logger.info({ exit }, "temporal stopped");
  }

  async check(): Promise<boolean> {
    if (this.process === null || this.grpcPort === null) return false;
    return grpcHealthCheck(this.address());
  }

  /** The exact argv the dev server runs with (spawn and the reaper's expected command line). */
  private args(grpc: number, http: number, metrics: number): string[] {
    return [
      "server",
      "start-dev",
      "--db-filename",
      this.options.layout.temporalDb,
      "--ip",
      "127.0.0.1",
      "--port",
      String(grpc),
      "--http-port",
      String(http),
      "--metrics-port",
      String(metrics),
      "--headless",
      "--log-format",
      "json",
      "--log-level",
      "warn",
      "--dynamic-config-value",
      `frontend.httpAllowedHosts=["127.0.0.1:${String(http)}"]`,
    ];
  }

  /**
   * After an unclean exit: the Temporal dev server the guard recorded is stopped before a new one
   * opens the same SQLite file, but only if it runs exactly the command line this folder's
   * recorded ports give (and started when recorded). Runs before ports are chosen, so the ports
   * in the state are the ones it was started with.
   */
  private async reapOrphan(): Promise<void> {
    const { temporal, temporalHttp, temporalMetrics } = this.options.state.ports;
    // Without the recorded ports there is no command line to match exactly: signal nothing.
    if (temporal === undefined || temporalHttp === undefined || temporalMetrics === undefined) {
      return;
    }
    const expected = commandLine(
      this.options.temporalPath,
      this.args(temporal, temporalHttp, temporalMetrics),
    );
    const stopped = await reapRecords(this.options.layout.runDir, "temporal", expected, [
      ["SIGTERM", 15_000],
    ]);
    for (const pid of stopped) {
      this.logger.warn({ pid }, "stopping a temporal left running by an earlier run");
    }
  }
}

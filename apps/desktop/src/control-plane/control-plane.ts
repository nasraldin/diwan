import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { createLogger } from "@repo/server/logger";
import type { Logger } from "pino";

import type { Runtime } from "./guarded.js";
import { type DataLayout, dataLayout, prepareLayout } from "./layout.js";
import { type DataDirLock, acquireDataDirLock } from "./lock.js";
import { type PostgresBinaries, PostgresComponent } from "./postgres.js";
import { RotatingLog } from "./rotating-log.js";
import { type KeyProtector, loadOrCreateSecretKey } from "./secret-key.js";
import { ServerComponent } from "./server.js";
import { ControlPlaneState } from "./state.js";
import type { ControlPlaneStatus, SetupCodeInfo } from "./status.js";
import { type StatusListener, Supervisor, type SupervisorOptions } from "./supervisor.js";
import { TemporalComponent } from "./temporal.js";

export type ControlPlaneLogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace";

export interface EmbeddedControlPlaneOptions {
  /** The app's data folder (`~/Library/Application Support/Moca Studio`). */
  dataDir: string;
  runtime: Runtime;
  /** The pinned Temporal CLI. */
  temporalPath: string;
  /** `@repo/server/embedded`. */
  embeddedEntry: string;
  /** Keychain protection for the server secret key. */
  keyProtector: KeyProtector;
  logLevel?: ControlPlaneLogLevel;
  /** Timings (tests shorten them). */
  timing?: Pick<
    SupervisorOptions,
    | "healthIntervalMs"
    | "unhealthyAfter"
    | "checkTimeoutMs"
    | "startTimeoutMs"
    | "backoff"
    | "crashLoop"
  >;
  postgresBinaries?: () => PostgresBinaries;
  /**
   * The API's port when it is free and none is recorded yet: 4310 by default, `null` for any
   * free port. Tests use `null` so that parallel runs never compete for one fixed port.
   */
  preferredServerPort?: number | null;
  /** Web origins the API accepts (the renderer's, set by DIW-111). */
  allowedOrigins?: readonly string[];
  webauthn?: { rpId: string; origins: readonly string[] };
}

/**
 * The embedded control plane (docs/03 §2.7): Postgres, the Temporal dev server and the API,
 * supervised in this process, with all data in one folder. Plain Node: the Electron layer
 * (src/main) only passes in the Keychain protector, paths and the IPC bridge.
 */
export class EmbeddedControlPlane {
  readonly layout: DataLayout;
  readonly logger: Logger;
  private readonly supervisor: Supervisor;
  private readonly temporal: TemporalComponent;
  private readonly logFile: RotatingLog | null;
  private lock: DataDirLock | null = null;
  private secretKey: Buffer | null = null;
  private serverUrl: string | null = null;
  private setup: SetupCodeInfo | null = null;

  constructor(options: EmbeddedControlPlaneOptions) {
    this.layout = dataLayout(options.dataDir);
    const level = options.logLevel ?? "info";
    let logFile: RotatingLog | null = null;
    try {
      mkdirSync(this.layout.logsDir, { recursive: true, mode: 0o700 });
      logFile = new RotatingLog(join(this.layout.logsDir, "control-plane.log"));
    } catch {
      // Reported by prepare() as data_dir_unwritable; until then, log to stderr.
    }
    this.logFile = logFile;
    this.logger = createLogger(level, logFile ?? process.stderr, "moca-desktop");
    const state = new ControlPlaneState(this.layout.stateFile);
    const postgres = new PostgresComponent({
      layout: this.layout,
      state,
      runtime: options.runtime,
      logger: this.logger,
      ...(options.postgresBinaries === undefined ? {} : { binaries: options.postgresBinaries }),
    });
    this.temporal = new TemporalComponent({
      layout: this.layout,
      state,
      runtime: options.runtime,
      logger: this.logger,
      temporalPath: options.temporalPath,
    });
    const server = new ServerComponent({
      layout: this.layout,
      state,
      runtime: options.runtime,
      logger: this.logger,
      embeddedEntry: options.embeddedEntry,
      databaseUrl: () => postgres.databaseUrl(),
      secretKey: () => {
        if (this.secretKey === null) throw new Error("secret key not loaded");
        return this.secretKey;
      },
      logLevel: level,
      ...(options.preferredServerPort === undefined
        ? {}
        : { preferredPort: options.preferredServerPort }),
      ...(options.allowedOrigins === undefined ? {} : { allowedOrigins: options.allowedOrigins }),
      ...(options.webauthn === undefined ? {} : { webauthn: options.webauthn }),
      onSetupCode: (info) => {
        this.setup = info;
        this.supervisor.notify();
      },
      onUrl: (url) => {
        this.serverUrl = url;
        this.supervisor.notify();
      },
    });
    this.supervisor = new Supervisor({
      ...options.timing,
      components: [postgres, this.temporal, server],
      logger: this.logger,
      prepare: async () => {
        await prepareLayout(this.layout);
        this.lock = await acquireDataDirLock(this.layout.controlPlane);
        try {
          await state.load();
          this.secretKey = await loadOrCreateSecretKey(
            this.layout.secretKeyFile,
            options.keyProtector,
          );
        } catch (error) {
          await this.lock.release();
          this.lock = null;
          throw error;
        }
      },
      release: async () => {
        this.secretKey?.fill(0);
        this.secretKey = null;
        await this.lock?.release();
        this.lock = null;
      },
      extras: () => ({
        serverUrl: this.serverUrl,
        setupCodeAvailable: this.setupCode() !== null,
      }),
    });
  }

  /** Starts everything; resolves with the status once `ready` or `failed`. */
  start(): Promise<ControlPlaneStatus> {
    return this.supervisor.start();
  }

  /** Ordered stop (API → Temporal → Postgres); resolves when nothing is left running. */
  async stop(): Promise<void> {
    await this.supervisor.stop();
  }

  /** After `failed`: starts again. */
  retry(): Promise<ControlPlaneStatus> {
    return this.supervisor.retry();
  }

  status(): ControlPlaneStatus {
    return this.supervisor.status();
  }

  subscribe(listener: StatusListener): () => void {
    return this.supervisor.subscribe(listener);
  }

  /**
   * The first-run setup code while it is valid (docs/14 §3), for the app window only. On this
   * Mac the API listens on loopback, so creating the owner here does not need it; it is shown
   * for creating the owner from another device.
   */
  setupCode(): SetupCodeInfo | null {
    if (this.setup === null) return null;
    return Date.parse(this.setup.expiresAt) > Date.now() ? this.setup : null;
  }

  /** Temporal's gRPC address for workers (DIW-108), once it is ready. */
  temporalAddress(): string {
    return this.temporal.address();
  }

  /** Closes the log file; call after {@link stop}. */
  closeLogs(): void {
    this.logFile?.close();
  }
}

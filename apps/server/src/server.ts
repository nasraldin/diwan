import type { FastifyInstance } from "fastify";
import type pg from "pg";
import type { Logger } from "pino";

import manifest from "../package.json" with { type: "json" };
import { type AuthServices, buildApp } from "./app.js";
import { deriveRecoveryCodeKey } from "./auth/recovery-codes.js";
import { SecretStore } from "./auth/secrets.js";
import { createAuthNotify } from "./auth/notify.js";
import { SessionService } from "./auth/sessions.js";
import { SetupCode } from "./auth/setup-code.js";
import { SignInService } from "./auth/sign-in.js";
import { AuthStore } from "./auth/store.js";
import { StreamRegistry } from "./auth/streams.js";
import { DEFAULT_HOST, DEFAULT_PORT, type LogLevel, SECRET_KEY_BYTES } from "./config.js";
import { createDatabase, createPool } from "./db/client.js";
import { MIGRATIONS_FOLDER, expectedMigrationCount, runMigrations } from "./db/migrate.js";
import { EventLog } from "./events/log.js";
import { EventNotifier } from "./events/notifier.js";
import { createLogger } from "./logger.js";
import { RunnerHub, type RunnerHubOptions } from "./runners/hub.js";
import { RunnerStore } from "./runners/store.js";
import { endedButRunning, reconcileRunnerHello } from "./runs/reconcile.js";
import { WorkspaceStore } from "./workspaces/store.js";
import { RunStore } from "./runs/store.js";

export interface ServerOptions {
  /** `postgres://…` — the Compose Postgres, or the embedded one the desktop app starts. */
  databaseUrl: string;
  /**
   * Defaults to 127.0.0.1. Any interface is allowed (0.0.0.0, a Tailscale address): every
   * route needs owner auth except the ones its contract marks public (docs/03 §2.1, docs/14).
   */
  host?: string;
  /** Defaults to 4310; 0 picks a free port. */
  port?: number;
  logLevel?: LogLevel;
  /** Web origins allowed to call the API (none by default; native clients send no Origin). */
  allowedOrigins?: readonly string[];
  /** Host names clients may use besides loopback and the listen address (Tailscale IP, MagicDNS name). */
  allowedHosts?: readonly string[];
  /** Socket peer addresses allowed to forward a client address. Empty by default. */
  trustedProxyAddresses?: readonly string[];
  /** Use this logger instead of creating one (the desktop app passes its own). */
  logger?: Logger;
  /** Where the SQL migrations are; the default is the copy shipped with this package. */
  migrationsFolder?: string;
  /**
   * The 32-byte server secret key that encrypts secrets at rest. Compose reads it from
   * `APP_SECRET_KEY_FILE`; the desktop app from the macOS Keychain (DIW-107).
   */
  secretKey: Buffer;
  /** WebAuthn relying party: rpID and the web origins ceremonies may come from. */
  webauthn?: { rpId: string; origins: readonly string[] };
  /** The clock; tests pass their own. Defaults to the real one. */
  now?: () => Date;
  /**
   * Ask for the setup code to create the owner even from a local request to a loopback-only
   * server. The embedded control plane sets it: on a Mac any local process (an agent, a tool
   * racing the owner on first launch) reaches loopback, so only the app window, which gets the
   * code over IPC, may create the owner (docs/14 §3). Off by default (Compose).
   */
  requireSetupCode?: boolean;
  /** Called with the first-run setup code and when it expires, to show it to the owner. */
  onSetupCode?: (code: string, expiresAt: Date) => void;
  /** How often event streams are pinged and their session rechecked; 30 s by default (tests shorten it). */
  streamPingIntervalMs?: number;
  /** Runner channel timings; the defaults follow docs/06 §6 (tests shorten them). */
  runnerHub?: Pick<
    RunnerHubOptions,
    | "heartbeatSeconds"
    | "offlineAfterMs"
    | "sweepIntervalMs"
    | "commandTimeoutMs"
    | "helloTimeoutMs"
    | "authTimeoutMs"
    | "pendingAuthMax"
    | "pendingAuthPerAddress"
  >;
}

export interface RunningServer {
  /** Base URL, e.g. `http://127.0.0.1:4310`. */
  url: string;
  app: FastifyInstance;
  eventLog: EventLog;
  /** Owner, devices, sessions and open streams. */
  auth: AuthServices;
  /** Machines and their connections; workflows start runs through `runners.hub`. */
  runners: { store: RunnerStore; hub: RunnerHub };
  runs: RunStore;
  logger: Logger;
  /** Stops accepting requests, ends every stream, and closes the database connections. */
  close(): Promise<void>;
}

/**
 * Starts the control-plane API. Both modes use this: `main.ts` for the Compose server, and
 * `embedded/run.ts` for the desktop app's embedded control plane (DIW-107), a Node.js child
 * process the app starts with the URL of its embedded Postgres. Pending migrations are
 * applied before the port opens.
 */
export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const logger = options.logger ?? createLogger(options.logLevel ?? "info");
  const migrationsFolder = options.migrationsFolder ?? MIGRATIONS_FOLDER;
  const host = options.host ?? DEFAULT_HOST;
  // Before anything opens: no database connection, no port.
  if (options.secretKey.length !== SECRET_KEY_BYTES) {
    throw new Error(`secretKey must be ${String(SECRET_KEY_BYTES)} bytes`);
  }
  const pool: pg.Pool = createPool(options.databaseUrl, logger);
  const notifier = new EventNotifier(options.databaseUrl, logger);
  let app: FastifyInstance | undefined;
  let hub: RunnerHub | undefined;

  const cleanup = async () => {
    hub?.stop();
    await app?.close();
    await notifier.stop();
    await pool.end();
  };

  try {
    await runMigrations(pool, logger, migrationsFolder);
    await notifier.start();
    const db = createDatabase(pool);
    const eventLog = new EventLog(db);
    const secrets = new SecretStore(db, options.secretKey);
    const recoveryCodeKey = deriveRecoveryCodeKey(options.secretKey);
    const now = options.now ?? (() => new Date());
    const store = new AuthStore(db);
    const streams = new StreamRegistry();
    const sessions = new SessionService({ db, store, streams, now });
    const notify = await createAuthNotify();
    const runnerStore = new RunnerStore(db);
    const runStore = new RunStore(db);
    const workspaceStore = new WorkspaceStore(db);
    hub = new RunnerHub({
      store: runnerStore,
      eventLog,
      logger,
      now,
      // Each run's row follows its events, and clients hear of it, in the same transaction.
      onRunEvents: async (runId, events, tx) => {
        const run = await runStore.applyEvents(runId, events, tx);
        if (run !== null) await eventLog.append({ type: "run.updated", payload: run }, tx);
      },
      onRunnerHello: (runnerId, activeRuns, tx) =>
        reconcileRunnerHello(runStore, eventLog, runnerId, activeRuns, tx),
      onRunnerHeartbeat: (runnerId, activeRuns) => endedButRunning(runnerId, activeRuns, db),
      ...options.runnerHub,
    });
    await hub.start();
    const auth: AuthServices = {
      store,
      streams,
      sessions,
      signIn: new SignInService({ store, sessions, eventLog, notify }),
      secrets,
    };
    // Only while there is no owner. Shown once the port is open, and never logged.
    let announce: (() => void) | undefined;
    const setupCode = (await store.ownerExists())
      ? null
      : SetupCode.create({
          now,
          onSetupCode: (code, expiresAt) => {
            announce = () => options.onSetupCode?.(code, expiresAt);
          },
        });
    app = await buildApp({
      logger,
      pool,
      eventLog,
      notifier,
      version: manifest.version,
      expectedMigrations: expectedMigrationCount(migrationsFolder),
      host,
      allowedOrigins: options.allowedOrigins ?? [],
      allowedHosts: options.allowedHosts ?? [],
      trustedProxyAddresses: options.trustedProxyAddresses ?? [],
      secrets,
      recoveryCodeKey,
      auth,
      now,
      ...(options.streamPingIntervalMs === undefined
        ? {}
        : { streamPingIntervalMs: options.streamPingIntervalMs }),
      ...(options.webauthn === undefined ? {} : { webauthn: options.webauthn }),
      setupCode,
      runners: { store: runnerStore, hub },
      runs: runStore,
      workspaces: workspaceStore,
      requireSetupCode: options.requireSetupCode ?? false,
    });
    await app.listen({ host, port: options.port ?? DEFAULT_PORT });
    const address = app.server.address();
    if (address === null || typeof address === "string")
      throw new Error("Server has no TCP address");
    const shown = address.family === "IPv6" ? `[${address.address}]` : address.address;
    const url = `http://${shown}:${String(address.port)}`;
    logger.info({ url, version: manifest.version }, "diwan server listening");
    announce?.();
    announce = undefined;

    let closing: Promise<void> | undefined;
    return {
      url,
      app,
      eventLog,
      auth,
      runners: { store: runnerStore, hub },
      runs: runStore,
      logger,
      close: () => (closing ??= cleanup()),
    };
  } catch (error) {
    await cleanup().catch((cleanupError: unknown) => {
      logger.warn({ err: cleanupError }, "cleanup after failed start also failed");
    });
    throw error;
  }
}

import { RUNNER_FRAME_MAX_BYTES } from "@diwan/contracts";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from "fastify";
import type pg from "pg";
import type { Logger } from "pino";

import { registerAuth, selectStreamProtocol } from "./auth/hook.js";
import type { SecretStore } from "./auth/secrets.js";
import type { SessionService } from "./auth/sessions.js";
import type { SetupCode } from "./auth/setup-code.js";
import type { SignInService } from "./auth/sign-in.js";
import type { AuthStore } from "./auth/store.js";
import type { StreamRegistry } from "./auth/streams.js";
import { Webauthn } from "./auth/webauthn.js";
import { DEFAULT_RP_ID } from "./config.js";
import type { EventLog } from "./events/log.js";
import type { EventNotifier } from "./events/notifier.js";
import { RequestRateLimitError, registerErrorHandling } from "./http/errors.js";
import { registerRequestGuard } from "./http/origin.js";
import { serializerCompiler, validatorCompiler } from "./http/zod.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerDeviceRoutes } from "./routes/devices.js";
import { registerEventRoutes } from "./routes/events.js";
import { registerOwnerRoutes } from "./routes/owner.js";
import { registerRunnerRoutes } from "./routes/runners.js";
import type { RunnerHub } from "./runners/hub.js";
import type { RunnerStore } from "./runners/store.js";
import { pauseRevokedRuns } from "./runs/reconcile.js";
import type { RunStore } from "./runs/store.js";
import { registerRunRoutes } from "./routes/runs.js";
import { registerSystemRoutes } from "./routes/system.js";
import { registerUsageRoutes } from "./routes/usage.js";
import { UsageStore } from "./usage/store.js";
import { registerWorkspaceRoutes } from "./routes/workspaces.js";
import type { WorkspaceStore } from "./workspaces/store.js";

export interface AppDependencies {
  logger: Logger;
  pool: pg.Pool;
  eventLog: EventLog;
  notifier: EventNotifier;
  version: string;
  expectedMigrations: number;
  /** Interface the server listens on; a client may use it as `Host` unless it is a wildcard. */
  host: string;
  allowedOrigins: readonly string[];
  allowedHosts: readonly string[];
  trustedProxyAddresses: readonly string[];
  /** Encrypted secrets (TOTP, code host tokens) under the server secret key. */
  secrets: SecretStore;
  /** The key recovery codes are hashed under, derived from the server secret key. */
  recoveryCodeKey: Buffer;
  /** Owner, devices and sessions; one stream registry per server. */
  auth: AuthServices;
  /** How often event streams are pinged and their session rechecked; 30 s by default. */
  streamPingIntervalMs?: number;
  /** The clock every auth decision uses; tests pass their own. */
  now: () => Date;
  /**
   * WebAuthn relying party: rpID and the web origins ceremonies may come from. Without it the
   * rpID is `localhost` with no origins, so every passkey check fails.
   */
  webauthn?: { rpId: string; origins: readonly string[] };
  /** The first-run setup code; null when the owner existed when the server started. */
  setupCode: SetupCode | null;
  /** Machines: their store and the hub that holds their connections. */
  runners: { store: RunnerStore; hub: RunnerHub };
  /** Runs: their rows (projected from run events). */
  runs: RunStore;
  /** Workspaces (first run B3). */
  workspaces: WorkspaceStore;
  /** Ask for the setup code even from local requests on loopback (embedded mode). */
  requireSetupCode?: boolean;
}

export interface AuthServices {
  store: AuthStore;
  sessions: SessionService;
  streams: StreamRegistry;
  /** The device part of every sign-in, and the failed-attempt lock. */
  signIn: SignInService;
  /** Encrypted secrets (TOTP); the same store as {@link AppDependencies.secrets}. */
  secrets: SecretStore;
}

/** Largest request body accepted (1 MiB). Event payloads are summaries, never files. */
const BODY_LIMIT = 1_048_576;
/** How long shutdown waits for WebSocket clients to answer the close before cutting them off. */
const CLOSE_GRACE_MS = 2_000;

/**
 * Builds the API: every route from `@diwan/contracts`, the event stream, and error handling.
 * Not listening yet; {@link startServer} does that.
 */
export async function buildApp(deps: AppDependencies): Promise<FastifyInstance> {
  const shutdown = new AbortController();
  // Fastify types its instance by logger; the base type keeps one FastifyInstance everywhere.
  const logger: FastifyBaseLogger = deps.logger;
  const app = Fastify({
    loggerInstance: logger,
    bodyLimit: BODY_LIMIT,
    trustProxy: deps.trustedProxyAddresses.length === 0 ? false : [...deps.trustedProxyAddresses],
    // Shutdown closes idle keep-alive connections too.
    forceCloseConnections: true,
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);
  registerRequestGuard(app, {
    host: deps.host,
    allowedOrigins: deps.allowedOrigins,
    allowedHosts: deps.allowedHosts,
  });
  await app.register(rateLimit, {
    global: false,
    max: 600,
    timeWindow: "1 minute",
    errorResponseBuilder: (_request, { ttl }) =>
      new RequestRateLimitError(Math.max(1, Math.ceil(ttl / 1_000))),
  });
  // Shared hooks run before route hooks. Limit requests after guarding Origin and Host, before auth.
  app.addHook("onRequest", app.rateLimit());
  registerAuth(app, { sessions: deps.auth.sessions });
  // An upgrade request answered with an error (bad cursor, refused origin) is written to a socket
  // Node's HTTP server no longer manages; end it here, or a client could hold it open and stall
  // shutdown.
  app.addHook("onResponse", (request, reply, done) => {
    if (request.headers.upgrade !== undefined && reply.statusCode >= 400) {
      request.raw.socket.destroy();
    }
    done();
  });

  await app.register(websocket, {
    // The stream answers the subprotocol `diwan`, never the token-bearing `diwan.bearer.*`.
    // Runner channel frames carry batches of run events (RUNNER_FRAME_MAX_BYTES, 1 MiB); owner
    // clients never send anything large on the event stream.
    options: { maxPayload: RUNNER_FRAME_MAX_BYTES, handleProtocols: selectStreamProtocol },
    // Bad cursors are answered before the upgrade (HTTP 400/409); this catches handler faults.
    errorHandler: (error, socket) => {
      deps.logger.warn({ err: error }, "event stream failed");
      socket.close(1011, "stream failed");
    },
    // Replaces the plugin's default: streams stop reading, clients get 1001, and any client that
    // does not answer the close within the grace period is cut off, so shutdown stays quick.
    preClose: function closeStreams(done) {
      shutdown.abort();
      const clients = [...this.websocketServer.clients];
      for (const client of clients) client.close(1001, "server shutting down");
      const pending = new Set(clients.filter((client) => client.readyState !== client.CLOSED));
      if (pending.size === 0) {
        done();
        return;
      }
      const timer = setTimeout(() => {
        for (const client of pending) client.terminate();
      }, CLOSE_GRACE_MS);
      timer.unref();
      for (const client of pending) {
        client.once("close", () => {
          pending.delete(client);
          if (pending.size === 0) {
            clearTimeout(timer);
            done();
          }
        });
      }
    },
  });

  registerSystemRoutes(app, {
    pool: deps.pool,
    version: deps.version,
    expectedMigrations: deps.expectedMigrations,
  });
  registerOwnerRoutes(app, {
    store: deps.auth.store,
    signIn: deps.auth.signIn,
    setupCode: deps.setupCode,
    recoveryCodeKey: deps.recoveryCodeKey,
    now: deps.now,
    host: deps.host,
    requireSetupCode: deps.requireSetupCode ?? false,
    eventLog: deps.eventLog,
  });
  registerAuthRoutes(app, {
    store: deps.auth.store,
    sessions: deps.auth.sessions,
    signIn: deps.auth.signIn,
    secrets: deps.secrets,
    recoveryCodeKey: deps.recoveryCodeKey,
    webauthn: new Webauthn(deps.webauthn ?? { rpId: DEFAULT_RP_ID, origins: [] }),
    eventLog: deps.eventLog,
    now: deps.now,
  });
  registerDeviceRoutes(app, {
    store: deps.auth.store,
    sessions: deps.auth.sessions,
    eventLog: deps.eventLog,
    now: deps.now,
  });
  registerRunnerRoutes(app, {
    store: deps.runners.store,
    auth: deps.auth.store,
    hub: deps.runners.hub,
    eventLog: deps.eventLog,
    now: deps.now,
    onRevoked: (runnerId, tx) => pauseRevokedRuns(deps.runs, deps.eventLog, runnerId, tx),
  });
  registerRunRoutes(app, {
    runs: deps.runs,
    runners: deps.runners.store,
    hub: deps.runners.hub,
    eventLog: deps.eventLog,
    now: deps.now,
  });
  registerWorkspaceRoutes(app, {
    store: deps.workspaces,
    eventLog: deps.eventLog,
    auth: deps.auth.store,
    now: deps.now,
  });
  registerUsageRoutes(app, {
    usage: new UsageStore(deps.runs.db),
    accounts: () => deps.runners.store.listAccounts(),
    now: deps.now,
  });
  registerEventRoutes(app, {
    eventLog: deps.eventLog,
    notifier: deps.notifier,
    shutdown: shutdown.signal,
    sessions: deps.auth.sessions,
    streams: deps.auth.streams,
    ...(deps.streamPingIntervalMs === undefined
      ? {}
      : { pingIntervalMs: deps.streamPingIntervalMs }),
  });
  return app;
}

import type { FastifyInstance } from "fastify";
import type pg from "pg";
import type { Logger } from "pino";

import manifest from "../package.json" with { type: "json" };
import { buildApp } from "./app.js";
import { DEFAULT_HOST, DEFAULT_PORT, type LogLevel, requireLoopbackHost } from "./config.js";
import { createDatabase, createPool } from "./db/client.js";
import { MIGRATIONS_FOLDER, expectedMigrationCount, runMigrations } from "./db/migrate.js";
import { EventLog } from "./events/log.js";
import { EventNotifier } from "./events/notifier.js";
import { createLogger } from "./logger.js";

export interface ServerOptions {
  /** `postgres://…` — the Compose Postgres, or the embedded one the desktop app starts. */
  databaseUrl: string;
  /** Defaults to 127.0.0.1. Must be loopback until owner auth (DIW-106): see `requireLoopbackHost`. */
  host?: string;
  /** Defaults to 4310; 0 picks a free port. */
  port?: number;
  logLevel?: LogLevel;
  /** Web origins allowed to call the API (none by default; native clients send no Origin). */
  allowedOrigins?: readonly string[];
  /** Host names clients may use besides loopback and the listen address (Tailscale IP, MagicDNS name). */
  allowedHosts?: readonly string[];
  /** Use this logger instead of creating one (the desktop app passes its own). */
  logger?: Logger;
  /** Where the SQL migrations are; the default is the copy shipped with this package. */
  migrationsFolder?: string;
}

export interface RunningServer {
  /** Base URL, e.g. `http://127.0.0.1:4310`. */
  url: string;
  app: FastifyInstance;
  eventLog: EventLog;
  logger: Logger;
  /** Stops accepting requests, ends every stream, and closes the database connections. */
  close(): Promise<void>;
}

/**
 * Starts the control-plane API. Both modes use this: `main.ts` for the Compose server, and
 * the desktop app's embedded control plane (DIW-107), which calls it in-process with the URL
 * of its embedded Postgres. Pending migrations are applied before the port opens.
 */
export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const logger = options.logger ?? createLogger(options.logLevel ?? "info");
  const migrationsFolder = options.migrationsFolder ?? MIGRATIONS_FOLDER;
  const host = options.host ?? DEFAULT_HOST;
  // Before anything opens: no database connection, no port.
  requireLoopbackHost(host);
  const pool: pg.Pool = createPool(options.databaseUrl, logger);
  const notifier = new EventNotifier(options.databaseUrl, logger);
  let app: FastifyInstance | undefined;

  const cleanup = async () => {
    await app?.close();
    await notifier.stop();
    await pool.end();
  };

  try {
    await runMigrations(pool, logger, migrationsFolder);
    await notifier.start();
    const eventLog = new EventLog(createDatabase(pool));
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
    });
    await app.listen({ host, port: options.port ?? DEFAULT_PORT });
    const address = app.server.address();
    if (address === null || typeof address === "string")
      throw new Error("Server has no TCP address");
    const shown = address.family === "IPv6" ? `[${address.address}]` : address.address;
    const url = `http://${shown}:${String(address.port)}`;
    logger.info({ url, version: manifest.version }, "diwan server listening");

    let closing: Promise<void> | undefined;
    return {
      url,
      app,
      eventLog,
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

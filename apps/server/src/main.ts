#!/usr/bin/env node
import { pathToFileURL } from "node:url";

import { ConfigError, configWarnings, loadConfig, loadSecretKey } from "./config.js";
import { createPool } from "./db/client.js";
import { runMigrations } from "./db/migrate.js";
import { createLogger } from "./logger.js";
import { type RunningServer, startServer } from "./server.js";

export type Command = "serve" | "migrate";

/**
 * The server process (Compose mode). `serve` (default) migrates and listens; `migrate` only
 * applies pending migrations and exits, for a one-shot migration step before a rollout.
 * Configuration comes from the environment (`.env.example`).
 */
export async function main(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
): Promise<RunningServer | undefined> {
  const command = argv[0] ?? "serve";
  if (command !== "serve" && command !== "migrate") {
    throw new Error(`Unknown command "${command}". Use "serve" or "migrate".`);
  }
  const config = loadConfig(env);
  const logger = createLogger(config.logLevel);
  if (command === "migrate") {
    const pool = createPool(config.databaseUrl, logger);
    try {
      await runMigrations(pool, logger);
    } finally {
      await pool.end();
    }
    return undefined;
  }
  if (config.secretKeyFile === null) throw new ConfigError(["APP_SECRET_KEY_FILE"]);
  for (const warning of configWarnings(config)) {
    logger.warn(warning.origins === undefined ? {} : { origins: warning.origins }, warning.message);
  }
  const { secretKeyFile, rpId, rpOrigins } = config;
  return startServer({
    databaseUrl: config.databaseUrl,
    host: config.host,
    port: config.port,
    logLevel: config.logLevel,
    allowedOrigins: config.allowedOrigins,
    allowedHosts: config.allowedHosts,
    trustedProxyAddresses: config.trustedProxyAddresses,
    logger,
    secretKey: loadSecretKey(secretKeyFile),
    webauthn: { rpId, origins: rpOrigins },
    onSetupCode: writeSetupCode,
  });
}

/** Compose mode shows the first-run setup code on stderr, where only the operator sees it. */
function writeSetupCode(code: string, expiresAt: Date): void {
  process.stderr.write(
    `diwan-server: setup code ${code} (valid until ${expiresAt.toISOString()})\n`,
  );
}

const isEntry =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntry) {
  try {
    const server = await main(process.argv.slice(2), process.env);
    if (server !== undefined) {
      const stop = (signal: NodeJS.Signals) => {
        server.logger.info({ signal }, "shutting down");
        void server.close().then(
          () => process.exit(0),
          (error: unknown) => {
            server.logger.error({ err: error }, "shutdown failed");
            process.exit(1);
          },
        );
      };
      process.once("SIGTERM", stop);
      process.once("SIGINT", stop);
    }
  } catch (error: unknown) {
    const message =
      error instanceof ConfigError || error instanceof Error ? error.message : String(error);
    process.stderr.write(`diwan-server: ${message}\n`);
    process.exitCode = 1;
  }
}

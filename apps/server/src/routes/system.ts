import { getHealth } from "@diwan/contracts";
import type { FastifyInstance } from "fastify";
import type pg from "pg";

import { appliedMigrationCount } from "../db/migrate.js";
import { registerRoute } from "../http/route.js";

export interface HealthOptions {
  pool: pg.Pool;
  version: string;
  /** Migrations this build ships; the database is `up` only once it has them all. */
  expectedMigrations: number;
}

export function registerSystemRoutes(app: FastifyInstance, options: HealthOptions): void {
  registerRoute(app, getHealth, async ({ log }) => {
    let migrated = false;
    try {
      migrated = (await appliedMigrationCount(options.pool)) >= options.expectedMigrations;
    } catch (error) {
      log.warn({ err: error }, "health check could not reach the database");
    }
    return migrated
      ? { status: 200, body: { status: "ok", database: "up", version: options.version } }
      : {
          status: 503,
          body: { status: "unavailable", database: "down", version: options.version },
        };
  });
}

import type { ExtractTablesWithRelations } from "drizzle-orm";
import { type NodePgDatabase, type NodePgTransaction, drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import type { Logger } from "pino";

import * as schema from "./schema.js";

export type Database = NodePgDatabase<typeof schema>;
/** An open Drizzle transaction on {@link Database}. */
export type DbTransaction = NodePgTransaction<
  typeof schema,
  ExtractTablesWithRelations<typeof schema>
>;
/** The database or an open transaction on it; event writes accept either. */
export type Executor = Database | DbTransaction;

/**
 * Opens a connection pool. Timeouts keep a dead database from hanging requests. An idle
 * connection that drops (database restart, terminated session) is logged, never a crash.
 */
export function createPool(databaseUrl: string, logger: Logger): pg.Pool {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    application_name: "diwan-server",
  });
  pool.on("error", (error) => {
    logger.warn({ err: error }, "idle database connection failed");
  });
  return pool;
}

export function createDatabase(pool: pg.Pool): Database {
  return drizzle(pool, { schema });
}

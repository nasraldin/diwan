import { fileURLToPath } from "node:url";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import type pg from "pg";
import type { Logger } from "pino";

/** Generated SQL migrations, shipped with the package (`apps/server/drizzle`). */
export const MIGRATIONS_FOLDER = fileURLToPath(new URL("../../drizzle", import.meta.url));

// Any constant works; it only has to be the same in every server process.
const MIGRATION_LOCK = 0x64697761; // "diwa"

/** How many migrations this build ships. Health reports `down` until the database has them all. */
export function expectedMigrationCount(folder = MIGRATIONS_FOLDER): number {
  return readMigrationFiles({ migrationsFolder: folder }).length;
}

/**
 * Applies pending migrations. Used by both modes: the Compose server on start (or
 * `node dist/main.js migrate`) and the embedded control plane in the desktop app. A session
 * advisory lock makes processes that start together wait for each other instead of racing.
 */
export async function runMigrations(
  pool: pg.Pool,
  logger: Logger,
  folder = MIGRATIONS_FOLDER,
): Promise<void> {
  const client = await pool.connect();
  let failure: unknown;
  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK]);
    const started = performance.now();
    await migrate(drizzle(client), { migrationsFolder: folder });
    logger.info(
      { migrations: expectedMigrationCount(folder), ms: Math.round(performance.now() - started) },
      "database migrated",
    );
  } catch (error) {
    failure = error;
  }
  try {
    await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK]);
  } catch (unlockError) {
    // The lock belongs to this session; destroying the session below releases it.
    failure ??= unlockError;
  }
  // A failed session is destroyed, never returned to the pool still holding the lock.
  if (failure === undefined) {
    client.release();
    return;
  }
  const error =
    failure instanceof Error ? failure : new Error("Migration failed", { cause: failure });
  client.release(error);
  throw error;
}

/** Number of migrations applied to the database, or 0 when none has run yet. */
export async function appliedMigrationCount(pool: pg.Pool): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT CASE WHEN to_regclass('drizzle.__drizzle_migrations') IS NULL THEN 0
       ELSE (SELECT count(*) FROM drizzle.__drizzle_migrations) END AS count`,
  );
  return Number(result.rows[0]?.count ?? 0);
}

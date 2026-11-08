import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { cp, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";

import { createTestDatabase, testLogger, type TestDatabase } from "../../test/database.js";
import { authHeaders, signUpOwner } from "../../test/auth.js";
import { StreamClient } from "../../test/server.js";
import { ConfigError } from "../config.js";
import { main } from "../main.js";
import { startServer } from "../server.js";
import {
  MIGRATIONS_FOLDER,
  appliedMigrationCount,
  expectedMigrationCount,
  runMigrations,
} from "./migrate.js";
import { createPool } from "./client.js";

const run = promisify(execFile);
const packageRoot = fileURLToPath(new URL("../../", import.meta.url));

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function freshDatabase(): Promise<TestDatabase> {
  const database = await createTestDatabase();
  cleanups.push(() => database.drop());
  return database;
}

/** A key file as `openssl rand -base64 32` writes it, for the process configured by the environment. */
async function secretKeyFile(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "diwan-key-"));
  cleanups.push(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "secret-key");
  await writeFile(path, `${randomBytes(32).toString("base64")}\n`);
  return path;
}

const ALL_TABLES = [
  "devices",
  "event_log_head",
  "events",
  "owner",
  "passkeys",
  "provider_accounts",
  "recovery_codes",
  "runner_connect_nonces",
  "runner_enrollments",
  "runner_runs",
  "runners",
  "secrets",
  "sessions",
  "webauthn_challenges",
];

async function tables(url: string): Promise<string[]> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const result = await client.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
  );
  await client.end();
  return result.rows.map((row) => row.table_name);
}

async function health(url: string): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`${url}/v1/health`);
  return { status: response.status, body: await response.json() };
}

describe("migrations", () => {
  it("run when the control plane is embedded (startServer in-process)", async () => {
    const database = await freshDatabase();
    expect(await tables(database.url)).toEqual([]);

    const server = await startServer({
      databaseUrl: database.url,
      port: 0,
      logger: testLogger,
      secretKey: randomBytes(32),
    });
    cleanups.push(() => server.close());

    expect(await tables(database.url)).toEqual(ALL_TABLES);
    expect(await health(server.url)).toEqual({
      status: 200,
      body: { status: "ok", database: "up", version: "0.0.0" },
    });
  });

  it("run when the server is a process configured by the environment (Compose)", async () => {
    const database = await freshDatabase();
    const keyFile = await secretKeyFile();

    // One-shot migration step, then the server itself; both read DATABASE_URL. Only serve
    // needs the secret key.
    await expect(
      main(["migrate"], { DATABASE_URL: database.url, DIWAN_LOG_LEVEL: "silent" }),
    ).resolves.toBeUndefined();
    expect(await tables(database.url)).toEqual(ALL_TABLES);
    const missingKey = await main([], {
      DATABASE_URL: database.url,
      DIWAN_PORT: "0",
      DIWAN_LOG_LEVEL: "silent",
    }).catch((error: unknown) => error);
    expect(missingKey).toBeInstanceOf(ConfigError);
    expect((missingKey as ConfigError).variables).toEqual(["DIWAN_SECRET_KEY_FILE"]);

    const server = await main([], {
      DATABASE_URL: database.url,
      DIWAN_SECRET_KEY_FILE: keyFile,
      DIWAN_PORT: "0",
      DIWAN_LOG_LEVEL: "silent",
    });
    if (server === undefined) throw new Error("serve returned no server");
    cleanups.push(() => server.close());
    expect((await health(server.url)).status).toBe(200);
  });

  it("are safe to run again, and from processes that start at the same time", async () => {
    const database = await freshDatabase();
    const pools = [1, 2, 3].map(() => createPool(database.url, testLogger));
    cleanups.push(() => Promise.all(pools.map((pool) => pool.end())).then(() => undefined));

    await Promise.all(pools.map((pool) => runMigrations(pool, testLogger)));
    const [first] = pools;
    if (first === undefined) throw new Error("no pool");
    await runMigrations(first, testLogger);

    expect(await appliedMigrationCount(first)).toBe(expectedMigrationCount());
    expect(expectedMigrationCount()).toBe(4);
  });

  it("let shutdown finish quickly with a stream open: the client gets 1001", async () => {
    const database = await freshDatabase();
    const server = await startServer({
      databaseUrl: database.url,
      port: 0,
      logger: testLogger,
      secretKey: randomBytes(32),
    });
    const { tokens } = await signUpOwner(server);
    const client = new StreamClient(server.url, "", { headers: authHeaders(tokens.accessToken) });
    await client.until(() => client.frames.length === 1);

    const started = Date.now();
    await server.close();
    await client.until(() => client.closed !== undefined);
    expect(client.closed?.code).toBe(1001);
    expect(Date.now() - started).toBeLessThan(2_500);
  });

  it("make health report the database down when the database lacks them", async () => {
    const database = await freshDatabase();
    const server = await startServer({
      databaseUrl: database.url,
      port: 0,
      logger: testLogger,
      secretKey: randomBytes(32),
    });
    cleanups.push(() => server.close());

    const admin = new pg.Client({ connectionString: database.url });
    await admin.connect();
    await admin.query("DROP SCHEMA drizzle CASCADE");
    await admin.end();

    expect(await health(server.url)).toEqual({
      status: 503,
      body: { status: "unavailable", database: "down", version: "0.0.0" },
    });
  });

  it("match the Drizzle schema (drizzle-kit finds nothing to generate)", async () => {
    // drizzle-kit needs a relative --out, and exits 0 even when it fails: check its output too.
    const work = await mkdtemp(join(tmpdir(), "diwan-drizzle-"));
    cleanups.push(() => rm(work, { recursive: true, force: true }));
    const out = join(work, "migrations");
    await cp(MIGRATIONS_FOLDER, out, { recursive: true });
    const before = await readdir(out, { recursive: true });

    const { stdout, stderr } = await run(
      join(packageRoot, "node_modules/.bin/drizzle-kit"),
      [
        "generate",
        "--dialect",
        "postgresql",
        "--schema",
        join(packageRoot, "src/db/schema.ts"),
        "--out",
        "migrations",
      ],
      { cwd: work },
    );

    expect(stderr).toBe("");
    expect(stdout).toContain("No schema changes");
    expect(await readdir(out, { recursive: true })).toEqual(before);
  }, 60_000);
});

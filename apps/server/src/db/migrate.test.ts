import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";

import { createTestDatabase, testLogger, type TestDatabase } from "../../test/database.js";
import { authHeaders, signUpOwner } from "../../test/auth.js";
import { FakeProcess } from "../../test/embedded-process.js";
import { StreamClient } from "../../test/server.js";
import { ConfigError } from "../config.js";
import type { EmbeddedStartInput } from "../embedded/protocol.js";
import { runEmbedded } from "../embedded/run.js";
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
  "limit_events",
  "owner",
  "passkeys",
  "provider_accounts",
  "recovery_codes",
  "runner_enrollments",
  "runner_runs",
  "runners",
  "runs",
  "secrets",
  "sessions",
  "usage_records",
  "webauthn_challenges",
  "workspaces",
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
  it("run when the control plane is embedded (the child entry, runEmbedded)", async () => {
    const database = await freshDatabase();
    expect(await tables(database.url)).toEqual([]);

    // What the desktop app sends its server child over IPC (03 §2.1 Modes).
    const start: EmbeddedStartInput = {
      type: "start",
      databaseUrl: database.url,
      host: "127.0.0.1",
      port: 0,
      logLevel: "silent",
      secretKey: randomBytes(32).toString("base64"),
    };
    const child = new FakeProcess();
    runEmbedded(child.asProcess());
    cleanups.push(async () => {
      child.emit("message", { type: "stop" });
      await child.exited;
    });
    child.emit("message", start);

    // The child reports `listening` only after the migrations ran: the port opens last.
    const listening = await child.next("listening");
    if (listening.type !== "listening") throw new Error("unreachable");
    expect(await tables(database.url)).toEqual(ALL_TABLES);
    expect(await health(listening.url)).toEqual({
      status: 200,
      body: { status: "ok", database: "up", version: "0.0.0" },
    });
  });

  it("run when startServer is called directly, the entry both modes share", async () => {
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
    expect(expectedMigrationCount()).toBe(7);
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

  it("backfill usage records and limit events from run events stored before DIW-114", async () => {
    const database = await freshDatabase();
    // The migrations up to 0004 (before usage records), as a database made before DIW-114 has.
    const work = await mkdtemp(join(tmpdir(), "diwan-before-usage-"));
    cleanups.push(() => rm(work, { recursive: true, force: true }));
    await cp(MIGRATIONS_FOLDER, work, { recursive: true });
    const journalPath = join(work, "meta/_journal.json");
    const journal = JSON.parse(await readFile(journalPath, "utf8")) as {
      entries: { tag: string }[];
    };
    const cut = journal.entries.findIndex((entry) => entry.tag === "0006_usage");
    for (const entry of journal.entries.slice(cut)) await rm(join(work, `${entry.tag}.sql`));
    journal.entries = journal.entries.slice(0, cut);
    await writeFile(journalPath, JSON.stringify(journal));
    const pool = createPool(database.url, testLogger);
    cleanups.push(() => pool.end());
    await runMigrations(pool, testLogger, work);

    const runner = "00000000-0000-4000-8000-0000000000a1";
    const claudeRun = "00000000-0000-4000-8000-0000000000b1";
    const codexRun = "00000000-0000-4000-8000-0000000000b2";
    const claude = "00000000-0000-4000-8000-0000000000c1";
    const codex = "00000000-0000-4000-8000-0000000000c2";
    await pool.query(
      `INSERT INTO runners (id, name, os, public_key, home_folder) VALUES ($1, 'This Mac', 'macos', 'k', '~/Diwan')`,
      [runner],
    );
    for (const [id, account, adapter] of [
      [claudeRun, claude, "claude-code"],
      [codexRun, codex, "codex"],
    ] as const) {
      await pool.query(
        `INSERT INTO runs (id, runner_id, provider_account_id, adapter, task_key, title, slug, workspace, project, branch, prompt, stage, state, activity)
         VALUES ($1, $2, $3, $4, 'RUN-1', 'T', 't', 'local', 'p', 'b', 'p', 'implement', 'running', '')`,
        [id, runner, account, adapter],
      );
    }
    const runEvent = (seq: number, runId: string, runSeq: number, type: string, payload: object) =>
      pool.query(
        `INSERT INTO events (seq, type, payload, run_id, run_seq) VALUES ($1, 'run.event', $2, $3, $4)`,
        [
          seq,
          JSON.stringify({ runId, seq: runSeq, at: "2026-11-09T10:00:00.000Z", type, payload }),
          runId,
          runSeq,
        ],
      );
    await runEvent(1, claudeRun, 0, "usage", {
      inputTokens: 1200,
      outputTokens: 340,
      cacheTokens: 5,
      costUsd: 0.42,
      exact: false,
    });
    await runEvent(2, claudeRun, 1, "rate_limited", { resetAt: "2026-11-09T14:00:00.000Z" });
    await runEvent(3, codexRun, 0, "usage", {
      inputTokens: 900,
      outputTokens: 40,
      cacheTokens: 300,
      costUsd: 0,
      exact: false,
    });

    // Usage outside today's bounds is left out rather than stopping the migration.
    await runEvent(4, codexRun, 1, "usage", {
      inputTokens: 1e15,
      outputTokens: -3,
      cacheTokens: 1.5,
      costUsd: 1e30,
      exact: false,
    });

    await runMigrations(pool, testLogger);
    const usage = await pool.query(
      "SELECT run_id, seq, provider_account_id, input_tokens, cost_micro_usd, exact FROM usage_records ORDER BY run_id",
    );
    expect(usage.rows).toEqual([
      {
        run_id: claudeRun,
        seq: 0,
        provider_account_id: claude,
        input_tokens: "1200",
        cost_micro_usd: "420000",
        exact: false,
      },
      // Codex's old “0, not exact” meant no price: it is unpriced now, not $0.
      {
        run_id: codexRun,
        seq: 0,
        provider_account_id: codex,
        input_tokens: "900",
        cost_micro_usd: null,
        exact: false,
      },
    ]);
    const limits = await pool.query(
      "SELECT run_id, provider_account_id, reset_at FROM limit_events",
    );
    expect(limits.rows).toEqual([
      {
        run_id: claudeRun,
        provider_account_id: claude,
        reset_at: new Date("2026-11-09T14:00:00Z"),
      },
    ]);
    const unpriced = await pool.query("SELECT id FROM runs WHERE cost_unpriced");
    expect(unpriced.rows).toEqual([{ id: codexRun }]);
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

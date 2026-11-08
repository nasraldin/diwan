import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, rename, unlink } from "node:fs/promises";
import { createRequire } from "node:module";
import { arch, platform } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import pg from "pg";
import type { Logger } from "pino";

import { writeFileAtomic } from "./files.js";
import { type GuardedProcess, type Runtime, childEnvironment, spawnGuarded } from "./guarded.js";
import type { DataLayout } from "./layout.js";
import { commandOf, isAlive, terminate } from "./processes.js";
import { RotatingLog } from "./rotating-log.js";
import type { ControlPlaneState } from "./state.js";
import { ControlPlaneFailure } from "./status.js";
import type { Component } from "./supervisor.js";

/** The database the API server uses. */
export const DATABASE_NAME = "diwan";
const SUPERUSER = "postgres";

export interface PostgresBinaries {
  initdb: string;
  postgres: string;
}

/**
 * The Postgres binaries that `embedded-postgres` ships for this platform. They are used
 * directly: importing `embedded-postgres` itself installs process-wide signal hooks that would
 * cut the control plane's ordered shutdown short.
 */
export function postgresBinaries(): PostgresBinaries {
  const entry = fileURLToPath(import.meta.resolve("embedded-postgres"));
  const require = createRequire(entry);
  const name = `@embedded-postgres/${platform()}-${arch()}`;
  let platformEntry: string;
  try {
    platformEntry = require.resolve(name);
  } catch (error) {
    throw new ControlPlaneFailure("binary_missing", "postgres", `${name} is not installed`, {
      cause: error,
    });
  }
  const bin = join(dirname(platformEntry), "..", "native", "bin");
  const binaries = { initdb: join(bin, "initdb"), postgres: join(bin, "postgres") };
  for (const path of Object.values(binaries)) {
    if (!existsSync(path)) {
      throw new ControlPlaneFailure("binary_missing", "postgres", `${path} is missing`);
    }
  }
  return binaries;
}

export interface PostgresOptions {
  layout: DataLayout;
  state: ControlPlaneState;
  runtime: Runtime;
  logger: Logger;
  binaries?: () => PostgresBinaries;
}

/**
 * Embedded Postgres (docs/13): PGDATA in the data folder, created by initdb on the first run
 * and reused after. It listens on 127.0.0.1 only, over TCP (no Unix socket), with a password
 * (scram-sha-256) made on the first run and kept owner-only next to PGDATA.
 */
export class PostgresComponent implements Component {
  readonly name = "postgres" as const;
  private readonly options: PostgresOptions;
  private readonly logger: Logger;
  private process: GuardedProcess | null = null;
  private port: number | null = null;
  private password: string | null = null;
  private log: RotatingLog | null = null;
  private exitListener: (() => void) | null = null;

  constructor(options: PostgresOptions) {
    this.options = options;
    this.logger = options.logger.child({ component: "postgres" });
  }

  /** Superuser URL of the `diwan` database. Contains the password: never log it. */
  databaseUrl(database = DATABASE_NAME): string {
    if (this.port === null || this.password === null) {
      throw new Error("postgres has not started");
    }
    return `postgres://${SUPERUSER}:${encodeURIComponent(this.password)}@127.0.0.1:${String(this.port)}/${database}`;
  }

  onExit(listener: () => void): void {
    this.exitListener = listener;
  }

  async start(signal: AbortSignal): Promise<void> {
    const binaries = (this.options.binaries ?? postgresBinaries)();
    this.log ??= new RotatingLog(join(this.options.layout.logsDir, "postgres.log"));
    this.password = await this.ensureInitialised(binaries, this.log);
    await this.reapOrphan(binaries);
    this.port = await this.options.state.port("postgres");
    const { postgresData } = this.options.layout;
    const process = spawnGuarded({
      ...this.options.runtime,
      program: binaries.postgres,
      args: [
        "-D",
        postgresData,
        "-p",
        String(this.port),
        "-c",
        "listen_addresses=127.0.0.1",
        "-c",
        "unix_socket_directories=",
        "-c",
        "logging_collector=off",
      ],
      // SIGINT is Postgres's fast shutdown: clients are disconnected, data is flushed.
      stopSignal: "SIGINT",
      graceMs: 20_000,
      env: childEnvironment(),
      log: this.log,
    });
    this.process = process;
    void process.exited.then((exit) => {
      if (this.process !== process) return;
      this.process = null;
      this.logger.warn({ exit }, "postgres exited");
      this.exitListener?.();
    });
    await this.waitUntilReady(process, signal);
    await this.ensureDatabase();
    this.logger.info({ port: this.port }, "postgres ready");
  }

  async stop(): Promise<void> {
    const process = this.process;
    this.process = null;
    if (process === null) return;
    const exit = await process.stop();
    this.logger.info({ exit }, "postgres stopped");
  }

  async check(): Promise<boolean> {
    if (this.process === null || this.port === null) return false;
    return this.query("postgres", "SELECT 1").then(
      () => true,
      () => false,
    );
  }

  private async query(
    database: string,
    sql: string,
    values: unknown[] = [],
  ): Promise<pg.QueryResult> {
    const client = new pg.Client({
      connectionString: this.databaseUrl(database),
      connectionTimeoutMillis: 2_000,
      application_name: "diwan-control-plane",
    });
    client.on("error", () => undefined);
    await client.connect();
    try {
      return await client.query(sql, values);
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  private async waitUntilReady(process: GuardedProcess, signal: AbortSignal): Promise<void> {
    for (;;) {
      if (process.done) {
        throw new ControlPlaneFailure("start_failed", "postgres", "exited while starting");
      }
      if (signal.aborted) {
        throw new ControlPlaneFailure("start_timeout", "postgres", "gave up waiting");
      }
      const ready = await this.query("postgres", "SELECT 1").then(
        () => true,
        () => false,
      );
      if (ready) return;
      await sleep(200);
    }
  }

  private async ensureDatabase(): Promise<void> {
    const found = await this.query("postgres", "SELECT 1 FROM pg_database WHERE datname = $1", [
      DATABASE_NAME,
    ]);
    if (found.rowCount === 0) {
      await this.query("postgres", `CREATE DATABASE ${DATABASE_NAME}`);
      this.logger.info({ database: DATABASE_NAME }, "database created");
    }
  }

  /**
   * Returns the superuser password, running initdb first when this folder has no finished
   * cluster. A PGDATA without the ready marker is a run of initdb that never finished: it is
   * moved aside (never deleted) and initdb runs again.
   */
  private async ensureInitialised(binaries: PostgresBinaries, log: RotatingLog): Promise<string> {
    const { postgresData, postgresReadyMarker, postgresPasswordFile } = this.options.layout;
    if (existsSync(postgresReadyMarker)) {
      try {
        return (await readFile(postgresPasswordFile, "utf8")).trim();
      } catch (error) {
        throw new ControlPlaneFailure(
          "start_failed",
          "postgres",
          "the database password file is missing",
          { cause: error },
        );
      }
    }
    if (existsSync(postgresData)) {
      const aside = `${postgresData}.incomplete-${String(Date.now())}`;
      this.logger.warn({ aside }, "moving a half-initialised database folder aside");
      await rename(postgresData, aside);
    }
    const password = randomBytes(24).toString("base64url");
    await writeFileAtomic(postgresPasswordFile, `${password}\n`);
    this.logger.info("initialising the database folder");
    await new Promise<void>((resolve, reject) => {
      const child = execFile(
        binaries.initdb,
        [
          `--pgdata=${postgresData}`,
          "--auth=scram-sha-256",
          `--username=${SUPERUSER}`,
          `--pwfile=${postgresPasswordFile}`,
          "--encoding=UTF8",
          "--no-locale",
          "--no-instructions",
        ],
        { env: childEnvironment() },
        (error) => {
          if (error === null) resolve();
          else {
            reject(
              new ControlPlaneFailure("start_failed", "postgres", "initdb failed", {
                cause: error,
              }),
            );
          }
        },
      );
      child.stdout?.on("data", (chunk: Buffer) => log.write(chunk));
      child.stderr?.on("data", (chunk: Buffer) => log.write(chunk));
    });
    await writeFileAtomic(postgresReadyMarker, `${new Date().toISOString()}\n`);
    return password;
  }

  /**
   * After an unclean exit: a Postgres still running on this PGDATA (its guard was killed) is
   * stopped; a `postmaster.pid` naming a process that is gone, or a different program that
   * reused the pid, is removed so Postgres can start.
   */
  private async reapOrphan(binaries: PostgresBinaries): Promise<void> {
    const { postgresData } = this.options.layout;
    const pidFile = join(postgresData, "postmaster.pid");
    let text: string;
    try {
      text = await readFile(pidFile, "utf8");
    } catch {
      return;
    }
    const pid = Number.parseInt(text.split("\n")[0] ?? "", 10);
    if (Number.isInteger(pid) && pid > 0 && isAlive(pid)) {
      const command = await commandOf(pid);
      if (command?.includes(binaries.postgres) === true && command.includes(postgresData)) {
        this.logger.warn({ pid }, "stopping a postgres left running by an earlier run");
        await terminate(pid, [
          ["SIGINT", 15_000],
          ["SIGQUIT", 5_000],
        ]);
        return;
      }
      this.logger.warn({ pid }, "postmaster.pid names another program; removing it");
    } else {
      this.logger.warn("removing a stale postmaster.pid");
    }
    await unlink(pidFile).catch(() => undefined);
  }
}

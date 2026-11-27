import { brand } from "@repo/contracts/brand";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, rename, unlink } from "node:fs/promises";
import { createRequire } from "node:module";
import { arch, platform } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import pg from "pg";
import type { Logger } from "pino";

import { writeFileAtomic } from "./files.js";
import { type GuardedProcess, type Runtime, childEnvironment, spawnGuarded } from "./guarded.js";
import type { DataLayout } from "./layout.js";
import { commandLine, commandOf, isAlive } from "./processes.js";
import { reapRecords } from "./records.js";
import { RotatingLog } from "./rotating-log.js";
import type { ControlPlaneState } from "./state.js";
import { ControlPlaneFailure } from "./status.js";
import type { Component } from "./supervisor.js";

/** The database the API server uses. */
export const DATABASE_NAME = brand.databaseName;
const SUPERUSER = "postgres";

export interface PostgresBinaries {
  initdb: string;
  postgres: string;
}

/**
 * The `@embedded-postgres` package for a platform, and its programs' file suffix. Windows packages
 * are named `windows-*`, and Windows on Arm uses the x64 one under Windows' x64 emulation: no
 * official PostgreSQL build exists for it (owner decision, DIW-888).
 */
export function postgresPackage(
  os: NodeJS.Platform,
  cpu: string,
): { name: string; suffix: "" | ".exe" } {
  if (os === "win32") return { name: "@embedded-postgres/windows-x64", suffix: ".exe" };
  return { name: `@embedded-postgres/${os}-${cpu}`, suffix: "" };
}

/**
 * The Postgres binaries that `embedded-postgres` ships for this platform. They are used
 * directly: importing `embedded-postgres` itself installs process-wide signal hooks that would
 * cut the control plane's ordered shutdown short.
 */
export function postgresBinaries(): PostgresBinaries {
  const entry = createRequire(import.meta.url).resolve("embedded-postgres");
  const require = createRequire(entry);
  const { name, suffix } = postgresPackage(platform(), arch());
  let platformEntry: string;
  try {
    platformEntry = require.resolve(name);
  } catch (error) {
    throw new ControlPlaneFailure("binary_missing", "postgres", `${name} is not installed`, {
      cause: error,
    });
  }
  const bin = join(dirname(platformEntry), "..", "native", "bin");
  const binaries = {
    initdb: join(bin, `initdb${suffix}`),
    postgres: join(bin, `postgres${suffix}`),
  };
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
  /** initdb while it runs (first start only), so stop() can end it too. */
  private initdb: GuardedProcess | null = null;
  private port: number | null = null;
  private password: string | null = null;
  private log: RotatingLog | null = null;
  private exitListener: (() => void) | null = null;

  constructor(options: PostgresOptions) {
    this.options = options;
    this.logger = options.logger.child({ component: "postgres" });
  }

  /** Superuser URL of the `moca` database. Contains the password: never log it. */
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
    // An initdb left running by an unclean exit must be gone before PGDATA is judged or moved.
    await this.reapInitdb(binaries);
    this.password = await this.ensureInitialised(binaries, this.log, signal);
    await this.reapOrphan(binaries);
    this.port = await this.options.state.port("postgres");
    // Cut off while it was preparing: spawn nothing.
    if (signal.aborted) throw new ControlPlaneFailure("start_timeout", "postgres", "gave up");
    const process = spawnGuarded({
      ...this.options.runtime,
      program: binaries.postgres,
      args: this.postgresArgs(this.port),
      // SIGINT is Postgres's fast shutdown: clients are disconnected, data is flushed.
      stopSignal: "SIGINT",
      graceMs: 20_000,
      env: childEnvironment(),
      log: this.log,
      record: this.postgresRecord(),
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
    const initdb = this.initdb;
    this.initdb = null;
    if (initdb !== null) {
      const exit = await initdb.stop();
      this.logger.info({ exit }, "initdb stopped");
    }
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
      application_name: "moca-control-plane",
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
  private async ensureInitialised(
    binaries: PostgresBinaries,
    log: RotatingLog,
    signal: AbortSignal,
  ): Promise<string> {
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
    // Under the guard like Postgres itself: stopped on stop(), on a start timeout, and when the
    // app dies, so a first run cut short leaves no initdb behind (only a folder without the
    // ready marker, which the next start moves aside).
    const initdb = spawnGuarded({
      ...this.options.runtime,
      program: binaries.initdb,
      args: this.initdbArgs(),
      stopSignal: "SIGTERM",
      graceMs: 5_000,
      env: childEnvironment(),
      log,
      // Published by the guard right after the spawn: if the app and this guard both die, the
      // next start finds it (reapInitdb) before it touches PGDATA.
      record: this.initdbRecord(),
    });
    this.initdb = initdb;
    const onAbort = () => {
      void initdb.stop();
    };
    if (signal.aborted) onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    try {
      const exit = await initdb.exited;
      if (signal.aborted) {
        throw new ControlPlaneFailure("start_timeout", "postgres", "initdb was stopped");
      }
      if (exit.code !== 0) {
        throw new ControlPlaneFailure(
          "start_failed",
          "postgres",
          `initdb failed (${String(exit.code ?? exit.signal)})`,
        );
      }
    } finally {
      signal.removeEventListener("abort", onAbort);
      if (this.initdb === initdb) this.initdb = null;
    }
    await writeFileAtomic(postgresReadyMarker, `${new Date().toISOString()}\n`);
    return password;
  }

  /** The exact argv of initdb (spawn and the reaper's expected command line). */
  private initdbArgs(): string[] {
    const { postgresData, postgresPasswordFile } = this.options.layout;
    return [
      `--pgdata=${postgresData}`,
      "--auth=scram-sha-256",
      `--username=${SUPERUSER}`,
      `--pwfile=${postgresPasswordFile}`,
      "--encoding=UTF8",
      "--no-locale",
      "--no-instructions",
    ];
  }

  /** The exact argv of Postgres on `port` (spawn and the reaper's expected command line). */
  private postgresArgs(port: number): string[] {
    return [
      "-D",
      this.options.layout.postgresData,
      "-p",
      String(port),
      "-c",
      "listen_addresses=127.0.0.1",
      "-c",
      "unix_socket_directories=",
      "-c",
      "logging_collector=off",
    ];
  }

  /** Where initdb's guard publishes its record (`run/initdb.<id>.json`). */
  private initdbRecord(): { dir: string; name: string } {
    return { dir: this.options.layout.runDir, name: "initdb" };
  }

  /** Where Postgres's guard publishes its record (`run/postgres.<id>.json`). */
  private postgresRecord(): { dir: string; name: string } {
    return { dir: this.options.layout.runDir, name: "postgres" };
  }

  /**
   * After an unclean exit during the first run (the app and initdb's guard both killed): stops
   * the initdb the guard recorded, if that pid still runs exactly this folder's initdb command
   * line and started when recorded.
   */
  private async reapInitdb(binaries: PostgresBinaries): Promise<void> {
    const expected = commandLine(binaries.initdb, this.initdbArgs());
    const { dir, name } = this.initdbRecord();
    for (const pid of await reapRecords(dir, name, expected, [["SIGTERM", 5_000]])) {
      this.logger.warn({ pid }, "stopping an initdb left running by an earlier run");
    }
  }

  /**
   * After an unclean exit, before a port is chosen (so the state still has the port the old
   * Postgres used):
   * - the Postgres the guard recorded is stopped if it runs exactly this folder's command line
   *   and started when recorded;
   * - a `postmaster.pid` whose pid is gone, or is an unrelated program that reused it, is removed
   *   so Postgres can start;
   * - a live process that names this PGDATA but is not exactly ours is left alone (never signal
   *   what we cannot identify): Postgres then refuses to start and the logs say why.
   */
  private async reapOrphan(binaries: PostgresBinaries): Promise<void> {
    const { postgresData } = this.options.layout;
    const recordedPort = this.options.state.ports.postgres;
    if (recordedPort !== undefined) {
      const expected = commandLine(binaries.postgres, this.postgresArgs(recordedPort));
      const { dir, name } = this.postgresRecord();
      const stopped = await reapRecords(dir, name, expected, [
        ["SIGINT", 15_000],
        ["SIGQUIT", 5_000],
      ]);
      for (const pid of stopped) {
        this.logger.warn({ pid }, "stopping a postgres left running by an earlier run");
      }
    }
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
      if (command === null || command.includes(postgresData)) {
        this.logger.warn({ pid }, "postmaster.pid names a process this app cannot identify");
        return;
      }
      this.logger.warn({ pid }, "postmaster.pid names another program; removing it");
    } else {
      this.logger.warn("removing a stale postmaster.pid");
    }
    await unlink(pidFile).catch(() => undefined);
  }
}

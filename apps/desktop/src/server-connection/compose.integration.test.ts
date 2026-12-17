import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { DeviceList, listDevices } from "@diwan/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MemoryKeyProtector } from "../../test/helpers.js";
import { OwnerSession } from "../main/session.js";
import { checkServer, serverUrl } from "./server-connection.js";

/**
 * DIW-115 end to end on real Docker: the Compose stack in deploy/ comes up with one command,
 * the desktop's A2 "On my server" check and owner creation work against it, and a nightly
 * backup set restores on a fresh stack with every row intact. Needs Docker with Compose; runs
 * when the Compose CI job or a local run sets APP_COMPOSE_TEST=1. It builds the server image,
 * tagged for this run and removed afterwards, and pulls Postgres and Temporal.
 * Run it from a checkout Docker can bind-mount:
 * Docker Desktop does not share /private (so not from /private/tmp or /var/folders):
 *
 *   APP_COMPOSE_TEST=1 pnpm --filter @diwan/desktop exec vitest run src/server-connection/compose.integration.test.ts
 */

const COMPOSE_FILE = fileURLToPath(
  new URL("../../../../deploy/docker-compose.yaml", import.meta.url),
);
const enabled = process.env["APP_COMPOSE_TEST"] === "1";
/** This run's own server image tag, removed afterwards; `diwan-server:local` is never touched. */
const RUN_TAG = `it-${randomBytes(4).toString("hex")}`;
const noTailscale = () => Promise.resolve(null);

interface Result {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs a program, optionally feeding `input` on stdin; never throws on a non-zero exit. */
function exec(
  program: string,
  args: string[],
  input?: Buffer | string,
  env?: NodeJS.ProcessEnv,
): Promise<Result> {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { env: { ...process.env, ...env }, stdio: "pipe" });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => err.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({
        code: code ?? 1,
        stdout: Buffer.concat(out).toString(),
        stderr: Buffer.concat(err).toString(),
      });
    });
    child.stdin.end(input);
  });
}

/** One Compose project from deploy/docker-compose.yaml on its own loopback port. */
class Stack {
  readonly project = `diwan-it-${randomBytes(4).toString("hex")}`;
  /** Set by {@link up}: Docker picks a free loopback port (APP_PUBLISH_PORT=0). */
  url = "";

  async compose(
    args: string[],
    input?: Buffer | string,
    env: NodeJS.ProcessEnv = {},
  ): Promise<Result> {
    return exec("docker", ["compose", "-f", COMPOSE_FILE, "-p", this.project, ...args], input, {
      APP_PUBLISH_PORT: "0",
      APP_SERVER_TAG: RUN_TAG,
      ...env,
    });
  }

  async ok(args: string[], input?: Buffer | string, env?: NodeJS.ProcessEnv): Promise<string> {
    const result = await this.compose(args, input, env);
    if (result.code !== 0) {
      throw new Error(
        `docker compose ${args.join(" ")} failed (${String(result.code)}):\n${result.stderr}`,
      );
    }
    return result.stdout;
  }

  /** The one command of deploy/README.md. */
  async up(): Promise<void> {
    await this.ok(["up", "-d", "--wait", "--wait-timeout", "300"]);
    const published = (await this.ok(["port", "server", "4310"])).trim();
    expect(published).toMatch(/^127\.0\.0\.1:\d+$/);
    this.url = `http://${published}`;
  }

  /** A secret file, read the way only an operator can (root in the one-shot secrets service). */
  async secret(name: string): Promise<string> {
    return (
      await this.ok([
        "run",
        "--rm",
        "--no-deps",
        "-T",
        "--entrypoint",
        "cat",
        "secrets",
        `/secrets/${name}`,
      ])
    ).trim();
  }

  psql(database: string, sql: string): Promise<string> {
    return this.ok([
      "exec",
      "-T",
      "postgres",
      "psql",
      "--no-psqlrc",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      database,
      "-At",
      "-c",
      sql,
    ]);
  }

  /** Exact row counts of every table in a database, as "schema.table=count" lines. */
  async rowCounts(database: string): Promise<string> {
    return this.psql(
      database,
      `SELECT table_schema || '.' || table_name || '=' ||
         (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text
       FROM information_schema.tables
       WHERE table_type = 'BASE TABLE' AND table_schema NOT IN ('pg_catalog', 'information_schema')
       ORDER BY 1`,
    );
  }

  temporal(args: string[]): Promise<string> {
    return this.ok([
      "run",
      "--rm",
      "--no-deps",
      "-T",
      "--entrypoint",
      "temporal",
      "temporal-namespace",
      ...args,
      "--address",
      "temporal:7233",
    ]);
  }

  async down(): Promise<void> {
    await this.compose(["down", "-v", "--remove-orphans"]);
  }
}

const OWNER = {
  fullName: "Layla Haddad",
  preferredName: "Layla",
  email: "layla@example.com",
  timezone: "Asia/Dubai",
  password: "correct horse battery staple",
  device: { name: "Layla’s MacBook", platform: "macos" as const, locale: "en" as const },
};

/** The archive of `set` with the line for `dump` taken out of its SHA256SUMS (built on the host). */
async function withoutSum(archive: Buffer, set: string, dump: string): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "diwan-sums-"));
  try {
    const tarFile = join(dir, "set.tar");
    await writeFile(tarFile, archive);
    const unpack = await exec("tar", ["-C", dir, "-xf", tarFile]);
    expect(unpack.code, unpack.stderr).toBe(0);
    const sums = join(dir, set, "SHA256SUMS");
    const kept = (await readFile(sums, "utf8"))
      .split("\n")
      .filter((line) => !line.endsWith(` ${dump}`) && !line.endsWith(`*${dump}`));
    await writeFile(sums, kept.join("\n"));
    const pack = await exec("tar", ["-C", dir, "-cf", join(dir, "out.tar"), set]);
    expect(pack.code, pack.stderr).toBe(0);
    return await readFile(join(dir, "out.tar"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// The tests share two stacks and run in file order (Vitest's default within a file): bringing a
// stack up takes minutes, so each test builds on the state the earlier ones left. Run the file
// whole; one test alone (-t) does not have that state.
describe.runIf(enabled)("Compose deploy (deploy/docker-compose.yaml)", () => {
  const first = new Stack();
  const second = new Stack();
  let recoveryCodes: string[] = [];

  beforeAll(async () => {
    // Build the server image once from this checkout (later `up`s reuse it).
    await first.ok(["build", "server"]);
  }, 900_000);

  afterAll(async () => {
    await Promise.all([first.down(), second.down()]);
    await exec("docker", ["image", "rm", `diwan-server:${RUN_TAG}`]);
  }, 300_000);

  it("comes up with one command: every service healthy, migrations applied, setup code on stderr", async () => {
    await first.up();
    const services = (
      await first.ok(["ps", "-a", "--format", "{{.Service}} {{.State}} {{.Health}} {{.ExitCode}}"])
    )
      .trim()
      .split("\n")
      .sort();
    expect(services).toEqual([
      "backup running healthy 0",
      "db-access exited  0",
      "postgres running healthy 0",
      "secrets exited  0",
      "server running healthy 0",
      "temporal running healthy 0",
      "temporal-namespace exited  0",
      "temporal-schema exited  0",
    ]);

    const health = await fetch(`${first.url}/v1/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ status: "ok", database: "up" });
    // Every migration the Go node ships is recorded in schema_migrations.
    const migrations = (
      await readdir(new URL("../../../../node/internal/store/migrations/", import.meta.url))
    ).filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name));
    expect(migrations.length).toBeGreaterThanOrEqual(4);
    expect((await first.psql("diwan", "SELECT count(*) FROM schema_migrations")).trim()).toBe(
      String(migrations.length),
    );

    // The setup code goes to the server's stderr only (docs/14 §3).
    const container = (await first.ok(["ps", "-q", "server"])).trim();
    const logs = await exec("docker", ["logs", container]);
    expect(logs.stderr).toMatch(
      /diwan-server: setup code [0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4} \(valid until /,
    );
    expect(logs.stdout).not.toMatch(/setup code/);

    // No secret value in what Docker shows (inspect: environment, command) or in any log.
    const values = await Promise.all(
      ["postgres-password", "diwan-db-password", "temporal-db-password", "diwan-secret-key"].map(
        (name) => first.secret(name),
      ),
    );
    const ids = (await first.ok(["ps", "-a", "-q"])).trim().split("\n");
    const inspect = (await exec("docker", ["inspect", ...ids])).stdout;
    const allLogs = await first.ok(["logs"]);
    for (const value of values) {
      expect(value.length).toBeGreaterThanOrEqual(44);
      expect(inspect).not.toContain(value);
      expect(allLogs).not.toContain(value);
    }
    // Only the API is published, and only on loopback.
    const published = (
      await exec("docker", ["inspect", "--format", "{{json .NetworkSettings.Ports}}", ...ids])
    ).stdout;
    expect(published.match(/"HostIp":"[^"]*"/g)?.sort()).toEqual(['"HostIp":"127.0.0.1"']);
  }, 600_000);

  it("lets the desktop's A2 check connect and create the owner with the setup code", async () => {
    await expect(checkServer(first.url, { tailnet: noTailscale })).resolves.toMatchObject({
      url: first.url,
      next: "create_owner",
      setupCodeRequired: true,
    });

    // B1 the way the app does it: the owner session (src/main/session.ts), which checks the
    // transport rule again before the password and setup code leave.
    const session = new OwnerSession({
      dataDir: await mkdtemp(join(tmpdir(), "diwan-compose-session-")),
      protector: new MemoryKeyProtector(),
      device: () => OWNER.device,
      onChange: () => undefined,
      transport: (url) => serverUrl(url, noTailscale),
    });
    await session.setServer(first.url, first.url);
    const input = {
      fullName: OWNER.fullName,
      preferredName: OWNER.preferredName,
      email: OWNER.email,
      password: OWNER.password,
      timezone: OWNER.timezone,
    };
    expect(await session.createOwner(input, null)).toMatchObject({
      ok: false,
      code: "setup_code_required",
    });

    const container = (await first.ok(["ps", "-q", "server"])).trim();
    const code = /setup code ([0-9A-Z-]{14})/.exec(
      (await exec("docker", ["logs", container])).stderr,
    )?.[1];
    expect(code).toBeDefined();
    const created = await session.createOwner(input, code ?? null);
    if (!created.ok) throw new Error(`createOwner answered ${created.code}`);
    recoveryCodes = created.recoveryCodes;
    expect(recoveryCodes).toHaveLength(10);
    expect(session.state()).toMatchObject({ status: "signed_in" });

    await expect(checkServer(first.url, { tailnet: noTailscale })).resolves.toMatchObject({
      next: "sign_in",
    });
  }, 120_000);

  const nightlySets = async (stack: Stack) =>
    (await stack.ok(["exec", "-T", "backup", "diwan-backup", "list"]))
      .trim()
      .split("\n")
      .filter((name) => /^\d{8}T\d{6}Z$/.test(name));
  const labelledSets = async (stack: Stack, label: string) =>
    (await stack.ok(["exec", "-T", "backup", "diwan-backup", "list"]))
      .trim()
      .split("\n")
      .filter((name) => name.endsWith(`Z-${label}`));

  it("schedules the nightly set at APP_BACKUP_AT in TZ, across clock changes", async () => {
    const nextRun = async (tz: string, at: string, now: number) =>
      Number(
        (
          await first.ok([
            "run",
            "--rm",
            "--no-deps",
            "-T",
            "-e",
            `TZ=${tz}`,
            "-e",
            `APP_BACKUP_AT=${at}`,
            "backup",
            "next-run",
            String(now),
          ])
        ).trim(),
      );
    const utc = (...parts: [number, number, number, number, number?]) =>
      Date.UTC(parts[0], parts[1] - 1, parts[2], parts[3], parts[4] ?? 0) / 1000;
    // Plain days.
    expect(await nextRun("UTC", "02:30", utc(2026, 11, 9, 1))).toBe(utc(2026, 11, 9, 2, 30));
    expect(await nextRun("UTC", "02:30", utc(2026, 11, 9, 3))).toBe(utc(2026, 11, 10, 2, 30));
    expect(await nextRun("Asia/Dubai", "02:30", utc(2026, 11, 9, 1))).toBe(
      utc(2026, 11, 9, 22, 30),
    );
    // New York springs forward at 02:00 on 2026-03-08: 02:30 does not exist that night, so the
    // set is taken at 03:00 EDT (07:00 UTC), from the evening before and from just before.
    expect(await nextRun("America/New_York", "02:30", utc(2026, 3, 7, 8))).toBe(utc(2026, 3, 8, 7));
    expect(await nextRun("America/New_York", "02:30", utc(2026, 3, 8, 5))).toBe(utc(2026, 3, 8, 7));
    expect(await nextRun("America/New_York", "02:30", utc(2026, 3, 8, 7))).toBe(
      utc(2026, 3, 9, 6, 30),
    );
    // It falls back at 02:00 on 2026-11-01: 01:30 happens twice; the set runs at the first only.
    expect(await nextRun("America/New_York", "01:30", utc(2026, 11, 1, 4))).toBe(
      utc(2026, 11, 1, 5, 30),
    );
    expect(await nextRun("America/New_York", "01:30", utc(2026, 11, 1, 5, 31))).toBe(
      utc(2026, 11, 2, 6, 30),
    );
    // Berlin: 02:30 is skipped on 2026-03-29 (→ 03:00 CEST) and doubled on 2026-10-25 (→ the CEST one).
    expect(await nextRun("Europe/Berlin", "02:30", utc(2026, 3, 29, 0))).toBe(utc(2026, 3, 29, 1));
    expect(await nextRun("Europe/Berlin", "02:30", utc(2026, 10, 25, 0))).toBe(
      utc(2026, 10, 25, 0, 30),
    );
    expect(await nextRun("Europe/Berlin", "02:30", utc(2026, 10, 25, 0, 31))).toBe(
      utc(2026, 10, 26, 1, 30),
    );
  }, 300_000);

  it("reads the backup age and retry settings from the environment and refuses bad values", async () => {
    // Set the way deploy/.env sets them: through the Compose file, not on the container.
    const nextRun = (env: NodeJS.ProcessEnv) =>
      first.compose(["run", "--rm", "--no-deps", "-T", "backup", "next-run", "0"], undefined, env);
    const accepted = await nextRun({
      APP_BACKUP_MAX_AGE_HOURS: "48",
      APP_BACKUP_RETRY_SECONDS: "600",
    });
    expect(accepted.code, accepted.stderr).toBe(0);
    for (const [name, value] of [
      ["APP_BACKUP_MAX_AGE_HOURS", "0"],
      ["APP_BACKUP_MAX_AGE_HOURS", "soon"],
      ["APP_BACKUP_RETRY_SECONDS", "-5"],
      ["APP_BACKUP_RETRY_SECONDS", "1.5"],
    ] as const) {
      const refused = await nextRun({ [name]: value });
      expect(refused.code, `${name}=${value}`).not.toBe(0);
      expect(refused.stderr).toContain(`${name} must be a whole number from 1`);
    }
    // A mistyped zone would quietly run the set at a UTC hour: it is refused instead.
    expect((await nextRun({ APP_BACKUP_TZ: "Asia/Dubai" })).code).toBe(0);
    for (const zone of ["Asia/Dubay", "../etc/passwd", "UTC; date"]) {
      const refused = await nextRun({ APP_BACKUP_TZ: zone });
      expect(refused.code, zone).not.toBe(0);
      expect(refused.stderr, zone).toContain("APP_BACKUP_TZ");
    }
  }, 120_000);

  it("takes the nightly set by itself at APP_BACKUP_AT", async () => {
    const before = await nightlySets(first);
    expect(before).toHaveLength(1); // the one taken at the first start
    const due = new Date(Date.now() + 120_000);
    const at = `${String(due.getUTCHours()).padStart(2, "0")}:${String(due.getUTCMinutes()).padStart(2, "0")}`;
    await first.ok(["up", "-d", "--no-deps", "backup"], undefined, { APP_BACKUP_AT: at });
    expect(await first.ok(["logs", "backup"])).toContain(`nightly sets at ${at} (UTC)`);
    const deadline = Date.now() + 240_000;
    let nightly: string | undefined;
    while (nightly === undefined && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 5_000));
      nightly = (await nightlySets(first)).find((name) => !before.includes(name));
    }
    expect(nightly).toBeDefined();
    // Taken at the scheduled minute (the set is named by its UTC start time).
    expect(nightly?.slice(9, 13)).toBe(at.replace(":", ""));
    // A whole set: the three dumps, its manifest and sums, and every dump matches its sum.
    const contents = await first.ok(["exec", "-T", "backup", "ls", `/backups/${nightly ?? ""}`]);
    expect(contents.trim().split("\n").sort()).toEqual([
      "MANIFEST",
      "SHA256SUMS",
      "diwan.dump",
      "temporal.dump",
      "temporal_visibility.dump",
    ]);
    await first.ok([
      "exec",
      "-T",
      "-w",
      `/backups/${nightly ?? ""}`,
      "backup",
      "sha256sum",
      "--check",
      "--strict",
      "SHA256SUMS",
    ]);
  }, 480_000);

  it("catches up at start when the newest nightly set is too old, and stays healthy", async () => {
    // As after two days with the stack down: every nightly set is from long ago.
    await first.ok([
      "exec",
      "-T",
      "backup",
      "sh",
      "-c",
      'i=0; for n in $(diwan-backup list | grep -E "^[0-9]{8}T[0-9]{6}Z$"); do i=$((i+1)); mv "/backups/$n" "/backups/2020010${i}T000000Z"; done',
    ]);
    expect(await nightlySets(first)).toEqual(["20200102T000000Z", "20200101T000000Z"]);
    const unhealthy = await first.compose(["exec", "-T", "backup", "diwan-backup", "check"]);
    expect(unhealthy.code).not.toBe(0);
    // A new backup container, as after the host comes back.
    await first.ok([
      "up",
      "-d",
      "--wait",
      "--wait-timeout",
      "120",
      "--force-recreate",
      "--no-deps",
      "backup",
    ]);
    expect(await first.ok(["logs", "backup"])).toMatch(/older than 26 h; taking one now/);
    const nightly = await nightlySets(first);
    expect(nightly).toHaveLength(3);
    expect(nightly[0]).not.toMatch(/^2020/);
    await first.ok(["exec", "-T", "backup", "diwan-backup", "check"]);
  }, 300_000);

  it("keeps nightly and labelled sets apart: manual sets never prune the nightly history", async () => {
    for (let i = 0; i < 3; i += 1) {
      await first.ok([
        "exec",
        "-T",
        "-e",
        "APP_BACKUP_KEEP_LABELLED=2",
        "backup",
        "diwan-backup",
        "now",
      ]);
    }
    expect(await labelledSets(first, "manual")).toHaveLength(2);
    expect(await nightlySets(first)).toHaveLength(3);
    await first.ok(["exec", "-T", "-e", "APP_BACKUP_KEEP=2", "backup", "diwan-backup", "prune"]);
    const nightly = await nightlySets(first);
    expect(nightly).toHaveLength(2);
    expect(nightly[1]).toBe("20200102T000000Z");
    expect(await labelledSets(first, "manual")).toHaveLength(2);
  }, 300_000);

  it("refuses to publish the API beyond loopback and the tailnet unless asked for", async () => {
    for (const address of ["0.0.0.0", "::", "192.168.1.20", "203.0.113.7", "100.128.0.1"]) {
      const refused = await first.compose(
        ["run", "--rm", "--no-deps", "-T", "secrets"],
        undefined,
        { APP_PUBLISH_ADDRESS: address },
      );
      expect(refused.code, address).not.toBe(0);
      expect(refused.stderr, address).toMatch(/APP_PUBLISH_ALL_INTERFACES=yes/);
    }
    for (const address of ["127.0.0.1", "100.101.102.103", "fd7a:115c:a1e0::1"]) {
      await first.ok(["run", "--rm", "--no-deps", "-T", "secrets"], undefined, {
        APP_PUBLISH_ADDRESS: address,
      });
    }
    await first.ok(["run", "--rm", "--no-deps", "-T", "secrets"], undefined, {
      APP_PUBLISH_ADDRESS: "0.0.0.0",
      APP_PUBLISH_ALL_INTERFACES: "yes",
    });
  }, 120_000);

  it("restores a backup set on a fresh stack: every row count equal, owner and workflow back", async () => {
    // A Temporal workflow with no worker: it stays Running, so it must survive the move.
    await first.temporal([
      "workflow",
      "start",
      "-n",
      "default",
      "--task-queue",
      "diwan-restore-probe",
      "--type",
      "RestoreProbe",
      "--workflow-id",
      "restore-probe",
    ]);

    // Writers stopped, so the counts are exactly what the set holds.
    await first.ok(["stop", "server", "temporal"]);
    const counts = {
      diwan: await first.rowCounts("diwan"),
      temporal: await first.rowCounts("temporal"),
      temporal_visibility: await first.rowCounts("temporal_visibility"),
    };
    expect(counts.diwan).toMatch(/^public\.owner=1$/m);
    expect(counts.diwan).toMatch(/^public\.devices=1$/m);
    await first.ok(["exec", "-T", "backup", "diwan-backup", "now", "move"]);
    const set =
      (await first.ok(["exec", "-T", "backup", "diwan-backup", "list"])).trim().split("\n")[0] ??
      "";
    expect(set).toMatch(/Z-move$/);
    const sums = (await first.ok(["exec", "-T", "backup", "diwan-backup", "sums", set])).trim();
    const archive = await new Promise<Buffer>((resolve, reject) => {
      const child = spawn("docker", [
        "compose",
        "-f",
        COMPOSE_FILE,
        "-p",
        first.project,
        "exec",
        "-T",
        "backup",
        "diwan-backup",
        "export",
        set,
      ]);
      const chunks: Buffer[] = [];
      child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) resolve(Buffer.concat(chunks));
        else reject(new Error(`export exited ${String(code)}`));
      });
    });
    const key = await first.secret("diwan-secret-key");

    // The fresh stack gets the old server secret key before its first start (deploy/README.md).
    await second.ok(["run", "--rm", "-T", "secrets", "import-secret-key"], `${key}\n`);
    await second.up();
    expect(await second.secret("diwan-secret-key")).toBe(key);

    // Refused while the server and Temporal hold connections; refused for the wrong sums value.
    const busy = await second.compose(["exec", "-T", "backup", "diwan-restore", "-"], archive);
    expect(busy.code).not.toBe(0);
    expect(busy.stderr).toMatch(/docker compose stop server temporal/);
    // A refused restore opens the databases to their roles again.
    expect(
      (
        await second.ok([
          "exec",
          "-T",
          "backup",
          "sh",
          "-c",
          'PGPASSWORD="$(cat /run/diwan-secrets/diwan-db-password)" psql -h postgres -U diwan -d diwan -Atc "SELECT 1"',
        ])
      ).trim(),
    ).toBe("1");
    await second.ok(["stop", "server", "temporal"]);
    const wrong = await second.compose(
      ["exec", "-T", "backup", "diwan-restore", "--expect-sha256", "0".repeat(64), "-"],
      archive,
    );
    expect(wrong.code).not.toBe(0);
    expect(wrong.stderr).toMatch(/is not the set you expected/);
    // A SHA256SUMS that leaves a dump out would let that dump go unchecked: refused.
    const unlisted = await second.compose(
      ["exec", "-T", "backup", "diwan-restore", "-"],
      await withoutSum(archive, set, "temporal_visibility.dump"),
    );
    expect(unlisted.code).not.toBe(0);
    expect(unlisted.stderr).toMatch(/does not list temporal_visibility\.dump/);

    await second.ok(
      ["exec", "-T", "backup", "diwan-restore", "--expect-sha256", sums, "-"],
      archive,
    );
    expect(await second.rowCounts("diwan")).toBe(counts.diwan);
    expect(await second.rowCounts("temporal")).toBe(counts.temporal);
    expect(await second.rowCounts("temporal_visibility")).toBe(counts.temporal_visibility);
    // The restore saved what it replaced.
    expect(await second.ok(["exec", "-T", "backup", "diwan-backup", "list"])).toMatch(
      /Z-pre-restore$/m,
    );

    await second.up();
    await expect(checkServer(second.url, { tailnet: noTailscale })).resolves.toMatchObject({
      next: "sign_in",
    });
    // A recovery code is an HMAC under the secret key: it works only if the key came along too.
    const phone = new OwnerSession({
      dataDir: await mkdtemp(join(tmpdir(), "diwan-compose-phone-")),
      protector: new MemoryKeyProtector(),
      device: () => ({ name: "Layla’s iPhone", platform: "ios", locale: "en" }),
      onChange: () => undefined,
    });
    await phone.setServer(second.url, second.url);
    expect(await phone.signInWithRecoveryCode(recoveryCodes[0] ?? "")).toEqual({ ok: true });
    const devices = DeviceList.parse((await phone.call(listDevices, {})).body);
    expect(devices.devices.map((device) => device.platform)).toContain("ios");
    const described = JSON.parse(
      await second.temporal([
        "workflow",
        "describe",
        "-n",
        "default",
        "--workflow-id",
        "restore-probe",
        "--output",
        "json",
      ]),
    ) as { workflowExecutionInfo?: { status?: string } };
    expect(described.workflowExecutionInfo?.status).toBe("WORKFLOW_EXECUTION_STATUS_RUNNING");
  }, 900_000);

  const canConnect = async (stack: Stack) =>
    (
      await stack.psql(
        "postgres",
        `SELECT string_agg(datname || '=' || has_database_privilege(
           CASE datname WHEN 'diwan' THEN 'diwan' ELSE 'temporal' END, datname, 'CONNECT'), ',' ORDER BY datname)
         FROM pg_database WHERE datname IN ('diwan', 'temporal', 'temporal_visibility')`,
      )
    ).trim();
  const OPEN = "diwan=true,temporal=true,temporal_visibility=true";

  it("opens the databases again when a restore is stopped by a signal (TERM)", async () => {
    await second.ok(["stop", "server", "temporal"]);
    const set =
      (await second.ok(["exec", "-T", "backup", "diwan-backup", "list"])).trim().split("\n")[0] ??
      "";
    // Test double: the pre-restore set stalls, so the signal lands while the databases are
    // closed. It lives in the backups volume: Docker mounts /tmp noexec.
    await second.ok([
      "exec",
      "-T",
      "backup",
      "sh",
      "-c",
      'mkdir -p /backups/.stub && printf "#!/bin/sh\\nexec sleep 60\\n" >/backups/.stub/diwan-backup && chmod +x /backups/.stub/diwan-backup',
    ]);
    const restore = second.compose([
      "exec",
      "-T",
      "-e",
      "PATH=/backups/.stub:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
      "backup",
      "diwan-restore",
      set,
    ]);
    const deadline = Date.now() + 30_000;
    while ((await canConnect(second)) === OPEN && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    expect(await canConnect(second)).toBe("diwan=false,temporal=false,temporal_visibility=false");
    await second.ok([
      "exec",
      "-T",
      "backup",
      "sh",
      "-c",
      'pkill -TERM -f "^/bin/sh /usr/local/bin/diwan-restore"; pkill -TERM -x sleep',
    ]);
    const stopped = await restore;
    expect(stopped.code).toBe(143);
    expect(await canConnect(second)).toBe(OPEN);
    await second.ok(["exec", "-T", "backup", "rm", "-rf", "/backups/.stub"]);
    await second.up();
  }, 180_000);

  it("heals databases a killed restore left closed on the next up", async () => {
    // What a SIGKILL mid-restore leaves behind: every role locked out of its database.
    await second.ok(["stop", "server", "temporal"]);
    await second.psql(
      "postgres",
      "REVOKE CONNECT ON DATABASE diwan FROM PUBLIC, diwan; REVOKE CONNECT ON DATABASE temporal FROM PUBLIC, temporal; REVOKE CONNECT ON DATABASE temporal_visibility FROM PUBLIC, temporal",
    );
    expect(await canConnect(second)).toBe("diwan=false,temporal=false,temporal_visibility=false");
    await second.up();
    expect(await canConnect(second)).toBe(OPEN);
    expect(await second.ok(["logs", "db-access"])).toMatch(/reopened diwan to diwan/);
    await expect(checkServer(second.url, { tailnet: noTailscale })).resolves.toMatchObject({
      next: "sign_in",
    });
  }, 300_000);

  it("loads a crafted dump as the database's own role, so it cannot gain superuser", async () => {
    // A dump whose table check calls a function that tries RESET ROLE and CREATE ROLE … SUPERUSER
    // while its rows are loaded. Restored as the superuser with --role, it would succeed.
    const craft = `
set -eu
export PGHOST=postgres PGUSER=postgres PGPASSWORD="$(cat /run/diwan-secrets/postgres-password)"
psql -q -v ON_ERROR_STOP=1 -d postgres -c 'CREATE DATABASE evil_source OWNER diwan'
PGUSER=diwan PGPASSWORD="$(cat /run/diwan-secrets/diwan-db-password)" psql -q -v ON_ERROR_STOP=1 -d evil_source <<'SQL'
CREATE FUNCTION escalate(x int) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE 'RESET ROLE';
    EXECUTE 'CREATE ROLE evil SUPERUSER';
  EXCEPTION WHEN others THEN NULL;
  END;
  RETURN true;
END $$;
CREATE TABLE probe (x int CHECK (escalate(x)));
INSERT INTO probe VALUES (1);
SQL
set_dir=/backups/20200101T000000Z-crafted
mkdir -p "$set_dir"
pg_dump --format=custom --dbname=evil_source --file="$set_dir/diwan.dump"
pg_dump --format=custom --dbname=temporal --file="$set_dir/temporal.dump"
pg_dump --format=custom --dbname=temporal_visibility --file="$set_dir/temporal_visibility.dump"
cd "$set_dir" && sha256sum -- *.dump >SHA256SUMS
`;
    await second.ok(["exec", "-T", "backup", "sh", "-c", craft]);
    await second.ok(["stop", "server", "temporal"]);
    await second.ok(["exec", "-T", "backup", "diwan-restore", "20200101T000000Z-crafted"]);
    expect((await second.psql("diwan", "SELECT count(*) FROM probe")).trim()).toBe("1");
    expect(
      (
        await second.psql("postgres", "SELECT count(*) FROM pg_roles WHERE rolname = 'evil'")
      ).trim(),
    ).toBe("0");
    expect(
      (
        await second.psql("postgres", "SELECT rolsuper FROM pg_roles WHERE rolname = 'diwan'")
      ).trim(),
    ).toBe("f");
  }, 300_000);
});

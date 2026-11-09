import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import type { CreateOwnerResult, RecoveryCodeSignInRequest } from "@diwan/contracts";
import { SignInResult, signInWithRecoveryCode } from "@diwan/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { callRoute, checkServer, createOwner } from "./server-connection.js";

/**
 * DIW-115 end to end on real Docker: the Compose stack in deploy/ comes up with one command,
 * the desktop's A2 "On my server" check and owner creation work against it, and a nightly
 * backup set restores on a fresh stack with every row intact. Needs Docker with Compose; runs
 * only with DIWAN_COMPOSE_TEST=1 (it builds the server image and pulls Postgres and Temporal):
 *
 *   DIWAN_COMPOSE_TEST=1 pnpm --filter @diwan/desktop exec vitest run src/server-connection/compose.integration.test.ts
 */

const COMPOSE_FILE = fileURLToPath(
  new URL("../../../../deploy/docker-compose.yaml", import.meta.url),
);
const enabled = process.env["DIWAN_COMPOSE_TEST"] === "1";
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
  /** Set by {@link up}: Docker picks a free loopback port (DIWAN_PUBLISH_PORT=0). */
  url = "";

  async compose(
    args: string[],
    input?: Buffer | string,
    env: NodeJS.ProcessEnv = {},
  ): Promise<Result> {
    return exec("docker", ["compose", "-f", COMPOSE_FILE, "-p", this.project, ...args], input, {
      DIWAN_PUBLISH_PORT: "0",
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
  credential: null,
};

describe.runIf(enabled)("Compose deploy (deploy/docker-compose.yaml)", () => {
  const first = new Stack();
  const second = new Stack();
  let owner: CreateOwnerResult;

  beforeAll(async () => {
    // Build the server image once from this checkout (later `up`s reuse it).
    await first.ok(["build", "server"]);
  }, 900_000);

  afterAll(async () => {
    await Promise.all([first.down(), second.down()]);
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
    // Every migration in apps/server/drizzle's journal is applied.
    const journal = JSON.parse(
      await readFile(
        new URL("../../../server/drizzle/meta/_journal.json", import.meta.url),
        "utf8",
      ),
    ) as { entries: unknown[] };
    expect(journal.entries.length).toBeGreaterThanOrEqual(4);
    expect(
      (await first.psql("diwan", "SELECT count(*) FROM drizzle.__drizzle_migrations")).trim(),
    ).toBe(String(journal.entries.length));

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

    const refused = await createOwner(first.url, OWNER);
    expect(refused).toMatchObject({
      ok: false,
      status: 403,
      error: { code: "setup_code_required" },
    });

    const container = (await first.ok(["ps", "-q", "server"])).trim();
    const code = /setup code ([0-9A-Z-]{14})/.exec(
      (await exec("docker", ["logs", container])).stderr,
    )?.[1];
    expect(code).toBeDefined();
    const created = await createOwner(first.url, { ...OWNER, setupCode: code ?? null });
    if (!created.ok)
      throw new Error(`createOwner answered ${String(created.status)} ${created.error.code}`);
    owner = created.result;
    expect(owner.recoveryCodes.codes).toHaveLength(10);

    await expect(checkServer(first.url, { tailnet: noTailscale })).resolves.toMatchObject({
      next: "sign_in",
    });
  }, 120_000);

  it("takes the nightly set at DIWAN_BACKUP_AT in TZ and keeps the newest DIWAN_BACKUP_KEEP", async () => {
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
            `DIWAN_BACKUP_AT=${at}`,
            "backup",
            "next-run",
            String(now),
          ])
        ).trim(),
      );
    // 2026-11-09 01:00 UTC → 02:30 UTC the same day; 03:00 UTC → 02:30 UTC the next day.
    expect(await nextRun("UTC", "02:30", Date.UTC(2026, 10, 9, 1) / 1000)).toBe(
      Date.UTC(2026, 10, 9, 2, 30) / 1000,
    );
    expect(await nextRun("UTC", "02:30", Date.UTC(2026, 10, 9, 3) / 1000)).toBe(
      Date.UTC(2026, 10, 10, 2, 30) / 1000,
    );
    // 02:30 in Dubai (UTC+4) is 22:30 UTC the day before.
    expect(await nextRun("Asia/Dubai", "02:30", Date.UTC(2026, 10, 9, 1) / 1000)).toBe(
      Date.UTC(2026, 10, 9, 22, 30) / 1000,
    );

    for (let i = 0; i < 3; i += 1) {
      await first.ok([
        "exec",
        "-T",
        "-e",
        "DIWAN_BACKUP_KEEP=2",
        "backup",
        "diwan-backup",
        "now",
        "keep",
      ]);
    }
    const sets = (await first.ok(["exec", "-T", "backup", "diwan-backup", "list"]))
      .trim()
      .split("\n");
    expect(sets).toHaveLength(2);
    expect(sets.every((name) => name.endsWith("Z-keep"))).toBe(true);
    await first.ok(["exec", "-T", "backup", "diwan-backup", "check"]);

    // The service itself: due a minute or two from now, it takes the nightly set on its own.
    const due = new Date(Date.now() + 120_000);
    const at = `${String(due.getUTCHours()).padStart(2, "0")}:${String(due.getUTCMinutes()).padStart(2, "0")}`;
    await first.ok(["up", "-d", "--no-deps", "backup"], undefined, { DIWAN_BACKUP_AT: at });
    expect(await first.ok(["logs", "backup"])).toContain(`nightly sets at ${at} (UTC)`);
    const deadline = Date.now() + 240_000;
    let nightly: string | undefined;
    while (nightly === undefined && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 5_000));
      const listed = (await first.ok(["exec", "-T", "backup", "diwan-backup", "list"]))
        .trim()
        .split("\n");
      nightly = listed.find((name) => /^\d{8}T\d{6}Z$/.test(name));
    }
    expect(nightly).toBeDefined();
    // Taken at the scheduled minute (the set is named by its UTC start time).
    expect(nightly?.slice(9, 13)).toBe(at.replace(":", ""));
  }, 480_000);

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
    await second.ok(["stop", "server", "temporal"]);
    const wrong = await second.compose(
      ["exec", "-T", "backup", "diwan-restore", "--expect-sha256", "0".repeat(64), "-"],
      archive,
    );
    expect(wrong.code).not.toBe(0);
    expect(wrong.stderr).toMatch(/is not the set you expected/);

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
    const signIn = await callRoute(
      second.url,
      signInWithRecoveryCode,
      {
        recoveryCode: owner.recoveryCodes.codes[0] ?? "",
        device: { name: "Layla’s iPhone", platform: "ios", locale: "en" },
        credential: null,
      } satisfies RecoveryCodeSignInRequest,
      {},
    );
    expect(signIn.status).toBe(200);
    expect(SignInResult.parse(signIn.body).device.platform).toBe("ios");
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

import { type ChildProcess, execFile, spawn } from "node:child_process";
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { type Server, createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, inject, it, onTestFinished } from "vitest";

import {
  GUARD_SOURCE,
  MemoryKeyProtector,
  allLogs,
  buildInitdbStandIn,
  emptyDataDir,
  eventually,
  processesMentioning,
  testControlPlane,
  waitForStatus,
} from "../../test/helpers.js";
import { registerProcess } from "../../test/teardown.js";
import type { EmbeddedControlPlane } from "./control-plane.js";
import { dataLayout } from "./layout.js";
import { acquireDataDirLock } from "./lock.js";
import { postgresBinaries } from "./postgres.js";
import { commandLine, commandOf, startTimeOf, terminateIdentified } from "./processes.js";
import type { ComponentName, ControlPlaneStatus } from "./status.js";

/**
 * Real processes end to end: embedded Postgres, the pinned Temporal dev server and the API in
 * its own Node process, on a fresh data folder each time. No doubles except the key protector
 * (Electron's safeStorage needs Electron; the e2e test covers it).
 */

const running: EmbeddedControlPlane[] = [];
const fixtures: ChildProcess[] = [];

afterEach(async () => {
  for (const fixture of fixtures.splice(0)) fixture.kill("SIGKILL");
  await Promise.all(running.splice(0).map((each) => each.stop()));
});

function track(controlPlane: EmbeddedControlPlane): EmbeddedControlPlane {
  running.push(controlPlane);
  return controlPlane;
}

/**
 * Starts the control plane and requires it to be ready, so that a failed start is reported as
 * itself (with its error) and not as a later symptom such as a missing process.
 */
async function startReady(controlPlane: EmbeddedControlPlane): Promise<ControlPlaneStatus> {
  const status = await controlPlane.start();
  expect(status.error, "start").toBeNull();
  expect(status.phase).toBe("ready");
  return status;
}

function untrack(controlPlane: EmbeddedControlPlane): void {
  running.splice(running.indexOf(controlPlane), 1);
}

const component = (status: ControlPlaneStatus, name: ComponentName) => {
  const found = status.components.find((each) => each.name === name);
  if (found === undefined) throw new Error(name);
  return found;
};

function run(program: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(program, args, (error, stdout, stderr) => {
      if (error === null) resolve(stdout);
      else reject(new Error(`${error.message}\n${stderr}`));
    });
  });
}

const temporalCli = (args: string[]): Promise<string> => run(inject("temporalPath"), args);

async function health(url: string | null): Promise<number> {
  if (url === null) return 0;
  try {
    const response = await fetch(`${url}/v1/health`);
    await response.body?.cancel();
    return response.status;
  } catch {
    return 0;
  }
}

/** Listens on 127.0.0.1:`port` the way another program would; fails if it is already taken. */
function listenOn(port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen({ port, host: "127.0.0.1", exclusive: true }, () => {
      resolve(server);
    });
  });
}

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** The real Temporal, Postgres or API process (not its guard) of a data folder. */
async function pidOf(dataDir: string, name: ComponentName): Promise<number> {
  const layout = dataLayout(dataDir);
  const lines = await processesMentioning(dataDir);
  const match = lines.find((line) => {
    switch (name) {
      case "temporal":
        return line.command.startsWith(inject("temporalPath"));
      case "postgres":
        // The program itself, not its guard (whose arguments name it too).
        return (
          /^\S*\/postgres -D /.test(line.command) && line.command.includes(layout.postgresData)
        );
      case "server":
        return line.command.includes("--diwan-data-dir") && !line.command.includes(FIXTURE);
    }
  });
  if (match === undefined) throw new Error(`no ${name} process`);
  return match.pid;
}

function createOwner(url: string | null, setupCode: string | null): Promise<Response> {
  return fetch(`${url ?? ""}/v1/owner`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...OWNER_BODY, setupCode }),
  });
}

const OWNER_BODY = {
  fullName: "Layla Haddad",
  preferredName: "Layla",
  email: "layla@example.com",
  timezone: "Asia/Dubai",
  password: "correct horse battery staple",
  device: { name: "Layla’s MacBook", platform: "macos", locale: "en" },
  credential: null,
};

describe("embedded control plane on a fresh data folder", () => {
  it("starts postgres, temporal and the server, in order, with no Docker", async () => {
    const dataDir = await emptyDataDir();
    const controlPlane = track(testControlPlane(dataDir));
    const transitions: string[] = [];
    controlPlane.subscribe((status) => {
      const line = [status.phase, ...status.components.map((each) => `${each.name}:${each.state}`)];
      if (transitions.at(-1) !== line.join(" ")) transitions.push(line.join(" "));
    });

    const status = await controlPlane.start();

    expect(status.phase).toBe("ready");
    expect(status.components.map((each) => [each.name, each.state])).toEqual([
      ["postgres", "ready"],
      ["temporal", "ready"],
      ["server", "ready"],
    ]);
    expect(status.serverUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(await health(status.serverUrl)).toBe(200);
    // Ordered: each component was ready before the next one started.
    const first = (text: string) => transitions.findIndex((line) => line.includes(text));
    expect(first("postgres:ready")).toBeLessThan(first("temporal:starting"));
    expect(first("temporal:ready")).toBeLessThan(first("server:starting"));
    expect(
      await temporalCli([
        "operator",
        "cluster",
        "health",
        "--address",
        controlPlane.temporalAddress(),
      ]),
    ).toMatch(/SERVING/);
  });

  it("listens on 127.0.0.1 only, and Temporal's HTTP API refuses a foreign Host", async () => {
    const dataDir = await emptyDataDir();
    const controlPlane = track(testControlPlane(dataDir));
    await startReady(controlPlane);
    // Every socket any of our processes listens on, Temporal's internal services included.
    for (const name of ["postgres", "temporal", "server"] as const) {
      const pid = String(await pidOf(dataDir, name));
      const sockets = (await run("lsof", ["-nP", "-a", "-p", pid, "-iTCP", "-sTCP:LISTEN"]))
        .split("\n")
        .filter((line) => line.includes("(LISTEN)"));
      expect(sockets.length, name).toBeGreaterThan(0);
      for (const socket of sockets) expect(socket, name).toMatch(/ 127\.0\.0\.1:\d+ \(LISTEN\)/);
    }
    // No Unix socket either: Postgres is TCP-only.
    const { ports } = JSON.parse(await readFile(dataLayout(dataDir).stateFile, "utf8")) as {
      ports: { postgres: number };
    };
    expect(await readdir("/tmp")).not.toContain(`.s.PGSQL.${String(ports.postgres)}`);
    // The data folder and everything secret in it is owner-only.
    const layout = dataLayout(dataDir);
    for (const path of [layout.root, layout.controlPlane, layout.logsDir]) {
      expect((await stat(path)).mode & 0o777, path).toBe(0o700);
    }
    for (const path of [layout.secretKeyFile, layout.postgresPasswordFile, layout.stateFile]) {
      expect((await stat(path)).mode & 0o777, path).toBe(0o600);
    }
    const state = JSON.parse(await readFile(dataLayout(dataDir).stateFile, "utf8")) as {
      ports: Record<string, number>;
    };
    const lsof = await run("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN"]);
    for (const port of Object.values(state.ports)) {
      const lines = lsof.split("\n").filter((line) => line.includes(`:${String(port)} (LISTEN)`));
      expect(lines.length, `port ${String(port)}`).toBeGreaterThan(0);
      for (const line of lines) expect(line).toContain(`127.0.0.1:${String(port)}`);
    }
    const http = String(state.ports["temporalHttp"] ?? 0);
    const url = `http://127.0.0.1:${http}/api/v1/namespaces/default`;
    const local = await fetch(url);
    await local.body?.cancel();
    expect(local.status).toBe(200);
    // A page that rebinds a domain to 127.0.0.1 sends its own Host. fetch() cannot set Host; curl can.
    const rebound = await run("curl", [
      "-s",
      "-o",
      "/dev/null",
      "-w",
      "%{http_code}",
      "-H",
      `Host: attacker.example:${http}`,
      url,
    ]);
    expect(rebound).toBe("403");
  });

  it("hands the setup code to the app, never to a log; no secret reaches the logs", async () => {
    const dataDir = await emptyDataDir();
    const protector = new MemoryKeyProtector();
    const controlPlane = track(testControlPlane(dataDir, { keyProtector: protector }));
    const status = await startReady(controlPlane);
    expect(status.setupCodeAvailable).toBe(true);
    const code = controlPlane.setupCode()?.code ?? "";
    expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    expect(JSON.stringify(controlPlane.status())).not.toContain(code);
    // Any other local process reaches 127.0.0.1 too, but without the code it cannot take the owner.
    const refused = await createOwner(status.serverUrl, null);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ code: "setup_code_required" });

    const layout = dataLayout(dataDir);
    const encrypted = await readFile(layout.secretKeyFile);
    const key = (await protector.decrypt(encrypted)).plainText;
    expect(Buffer.from(key, "base64")).toHaveLength(32);
    expect(encrypted.toString("latin1")).not.toContain(key);
    const password = (await readFile(layout.postgresPasswordFile, "utf8")).trim();

    await controlPlane.stop();
    const logs = await allLogs(dataDir);
    expect(logs).toContain("control plane phase");
    for (const secret of [code, key, password, encodeURIComponent(password)]) {
      expect(logs).not.toContain(secret);
    }
  });
});

describe("restart safety", () => {
  it("keeps the owner, the ports and a running workflow across a restart", async () => {
    const dataDir = await emptyDataDir();
    const protector = new MemoryKeyProtector();
    const first = track(testControlPlane(dataDir, { keyProtector: protector }));
    const started = await startReady(first);
    // Embedded: even loopback needs the code, which only the app gets (docs/14 §3).
    const created = await createOwner(started.serverUrl, first.setupCode()?.code ?? null);
    await created.body?.cancel();
    expect(created.status).toBe(201);
    const address = first.temporalAddress();
    await temporalCli([
      "workflow",
      "start",
      "--address",
      address,
      "--type",
      "RestartProbe",
      "--task-queue",
      "diw-107",
      "--workflow-id",
      "restart-probe",
    ]);
    const keyBefore = await readFile(dataLayout(dataDir).secretKeyFile);
    await first.stop();
    untrack(first);

    const second = track(testControlPlane(dataDir, { keyProtector: protector }));
    const restarted = await second.start();
    expect(restarted.phase).toBe("ready");
    expect(restarted.serverUrl).toBe(started.serverUrl);
    expect(second.temporalAddress()).toBe(address);
    expect(restarted.setupCodeAvailable).toBe(false);
    const auth = (await (await fetch(`${restarted.serverUrl ?? ""}/v1/auth/status`)).json()) as {
      ownerExists: boolean;
    };
    expect(auth.ownerExists).toBe(true);
    const described = await temporalCli([
      "workflow",
      "describe",
      "--address",
      address,
      "--workflow-id",
      "restart-probe",
      "-o",
      "json",
    ]);
    expect(described).toContain("WORKFLOW_EXECUTION_STATUS_RUNNING");
    // The same key: made once, never replaced.
    expect(await readFile(dataLayout(dataDir).secretKeyFile)).toEqual(keyBefore);
  });

  it("stops in order and leaves no process behind", async () => {
    const dataDir = await emptyDataDir();
    const controlPlane = track(testControlPlane(dataDir));
    await startReady(controlPlane);
    // Two guards, postgres (and its workers), temporal, the API.
    expect((await processesMentioning(dataDir)).length).toBeGreaterThanOrEqual(5);
    await controlPlane.stop();
    expect(controlPlane.status().phase).toBe("stopped");
    expect(await processesMentioning(dataDir)).toEqual([]);
    expect(await readdir(dataLayout(dataDir).controlPlane)).not.toContain("lock");
    const logs = await allLogs(dataDir);
    const stopped = (name: string) => logs.indexOf(`"msg":"${name} stopped"`);
    expect(stopped("API")).toBeGreaterThan(-1);
    expect(stopped("API")).toBeLessThan(stopped("temporal"));
    expect(stopped("temporal")).toBeLessThan(stopped("postgres"));
  });

  it("leaves no process behind when the app itself is killed with SIGKILL", async () => {
    const dataDir = await emptyDataDir();
    const app = await startFixture(dataDir, new MemoryKeyProtector());
    await fixtureReady(app);
    expect((await processesMentioning(dataDir)).length).toBeGreaterThanOrEqual(6);

    app.kill("SIGKILL");
    // The guards and the API see their IPC channel close and stop everything.
    await eventually(async () => (await processesMentioning(dataDir)).length === 0, 40_000);
  });

  it("recovers after an unclean exit that left postgres and temporal running", async () => {
    const dataDir = await emptyDataDir();
    const protector = new MemoryKeyProtector();
    const app = await startFixture(dataDir, protector);
    await fixtureReady(app);
    const postgres = await pidOf(dataDir, "postgres");
    const temporal = await pidOf(dataDir, "temporal");
    // Kill the app and both guards at once: postgres and temporal become real orphans.
    const guards = (await processesMentioning(dataDir)).filter(
      (line) => line.command.includes(GUARD_SOURCE) && !line.command.includes(FIXTURE),
    );
    expect(guards).toHaveLength(2);
    // These orphans exist on purpose; if an assertion below fails, still stop them (R4), by
    // identity like everything else.
    const orphans = await Promise.all(
      [postgres, temporal].map(async (pid) => ({
        pid,
        command: (await commandOf(pid)) ?? "",
        startedAt: (await startTimeOf(pid)) ?? "",
      })),
    );
    onTestFinished(async () => {
      await Promise.all(orphans.map((each) => terminateIdentified(each, [["SIGTERM", 10_000]])));
    });
    // Keep the Linux fixture alive after its log pipe loses its reader. The recovery
    // path must identify and stop the orphan even when it cannot handle SIGTERM.
    if (process.platform === "linux") process.kill(temporal, "SIGSTOP");
    // Guards first: killing the app first would let them see the channel close and clean up.
    for (const guard of guards) process.kill(guard.pid, "SIGKILL");
    app.kill("SIGKILL");
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(processAlive(postgres)).toBe(true);
    expect(processAlive(temporal)).toBe(true);

    // Left behind: a live postgres on PGDATA and a live temporal on its store.
    const controlPlane = track(testControlPlane(dataDir, { keyProtector: protector }));
    const status = await controlPlane.start();
    expect(status.phase).toBe("ready");
    expect(processAlive(postgres)).toBe(false);
    expect(processAlive(temporal)).toBe(false);
    expect(await health(status.serverUrl)).toBe(200);
    const logs = await allLogs(dataDir);
    expect(logs).toContain("stopping a postgres left running by an earlier run");
    expect(logs).toContain("stopping a temporal left running by an earlier run");
  });

  it("removes a postmaster.pid that names another program", async () => {
    const dataDir = await emptyDataDir();
    const protector = new MemoryKeyProtector();
    const first = track(testControlPlane(dataDir, { keyProtector: protector }));
    await startReady(first);
    await first.stop();
    untrack(first);
    const layout = dataLayout(dataDir);
    // This test's own pid: alive, and not a postgres.
    await writeFile(
      join(layout.postgresData, "postmaster.pid"),
      `${String(process.pid)}\n${layout.postgresData}\n`,
    );
    const second = track(testControlPlane(dataDir, { keyProtector: protector }));
    const status = await second.start();
    expect(status.error).toBeNull();
    expect(status.phase).toBe("ready");
    expect(await allLogs(dataDir)).toContain("postmaster.pid names another program");
  });

  it("re-initialises a half-initialised database folder, keeping the old one aside", async () => {
    const dataDir = await emptyDataDir();
    const layout = dataLayout(dataDir);
    // initdb was cut off: PGDATA exists, the ready marker does not.
    await mkdir(layout.postgresData, { recursive: true });
    await writeFile(join(layout.postgresData, "PG_VERSION"), "18\n");
    const controlPlane = track(testControlPlane(dataDir));
    expect((await controlPlane.start()).phase).toBe("ready");
    const aside = (await readdir(layout.controlPlane)).filter((name) =>
      name.startsWith("postgres.incomplete-"),
    );
    expect(aside).toHaveLength(1);
  });

  it("refuses a second control plane on the same data folder", async () => {
    const dataDir = await emptyDataDir();
    const first = track(testControlPlane(dataDir));
    await startReady(first);
    const second = track(testControlPlane(dataDir));
    const refused = await second.start();
    expect(refused.phase).toBe("failed");
    expect(refused.error).toEqual({
      code: "data_dir_locked",
      component: null,
      messageKey: "controlPlane.error.data_dir_locked",
    });
    expect(first.status().phase).toBe("ready");
    expect(await health(first.status().serverUrl)).toBe(200);
  });
});

/** A stand-in for initdb that creates PGDATA and never finishes (a slow or cut-off first run). */
const slowInitdb = (dataDir: string): Promise<string> =>
  buildInitdbStandIn(dataDir, postgresBinaries().initdb);

const isInitdb = (program: string) => async () =>
  (await processesMentioning(program)).some((line) => line.command.startsWith(`${program} `));

describe("first-run initdb is supervised (R2 regression)", () => {
  it("a start timeout during initdb leaves no process; the next launch recovers the folder", async () => {
    const dataDir = await emptyDataDir();
    const protector = new MemoryKeyProtector();
    const initdb = await slowInitdb(dataDir);
    const first = track(
      testControlPlane(dataDir, {
        keyProtector: protector,
        postgresBinaries: () => ({ ...postgresBinaries(), initdb }),
        timing: { startTimeoutMs: 1_500 },
      }),
    );
    const status = await first.start();
    expect(status.error).toMatchObject({ code: "start_timeout", component: "postgres" });
    // Nothing left running at the moment the failure is reported.
    expect(await processesMentioning(dataDir)).toEqual([]);
    await first.stop();
    untrack(first);
    // The lock was given back after initdb exited.
    const lock = await acquireDataDirLock(dataLayout(dataDir).controlPlane);
    await lock.release();

    const second = track(testControlPlane(dataDir, { keyProtector: protector }));
    expect((await second.start()).phase).toBe("ready");
    const aside = (await readdir(dataLayout(dataDir).controlPlane)).filter((name) =>
      name.startsWith("postgres.incomplete-"),
    );
    expect(aside).toHaveLength(1);
  });

  it("stop() during initdb ends it before it resolves", async () => {
    const dataDir = await emptyDataDir();
    const initdb = await slowInitdb(dataDir);
    const controlPlane = track(
      testControlPlane(dataDir, { postgresBinaries: () => ({ ...postgresBinaries(), initdb }) }),
    );
    const starting = controlPlane.start();
    await eventually(isInitdb(initdb));
    await controlPlane.stop();
    expect(await processesMentioning(dataDir)).toEqual([]);
    expect((await starting).phase).not.toBe("ready");
  });

  it("leaves no initdb behind when the app is killed -9 during the first run", async () => {
    const dataDir = await emptyDataDir();
    const initdb = await slowInitdb(dataDir);
    const app = await startFixture(dataDir, new MemoryKeyProtector(), initdb);
    await eventually(isInitdb(initdb));
    app.kill("SIGKILL");
    await eventually(async () => (await processesMentioning(dataDir)).length === 0, 30_000);
    expect(await processesMentioning(dataDir)).toEqual([]);
  });
});

describe("an initdb orphaned by an unclean first run (R7 regression)", () => {
  it("is stopped before the next start moves PGDATA aside and initialises again", async () => {
    const dataDir = await emptyDataDir();
    const protector = new MemoryKeyProtector();
    // The same initdb program on both starts: slow while `<program>.slow` exists, real after.
    const initdb = await slowInitdb(dataDir);
    const app = await startFixture(dataDir, protector, initdb);
    await eventually(isInitdb(initdb));
    const old = (await processesMentioning(initdb)).find((line) =>
      line.command.startsWith(`${initdb} `),
    );
    const guard = (await processesMentioning(initdb)).find(
      (line) => line.command.includes(GUARD_SOURCE) && !line.command.includes(FIXTURE),
    );
    if (old === undefined || guard === undefined) throw new Error("no initdb or guard");
    const oldIdentity = {
      pid: old.pid,
      command: old.command,
      startedAt: (await startTimeOf(old.pid)) ?? "",
    };
    onTestFinished(async () => {
      await terminateIdentified(oldIdentity, [["SIGTERM", 2_000]]);
    });
    // The app and initdb's guard die together: nothing is left to stop initdb.
    process.kill(guard.pid, "SIGKILL");
    app.kill("SIGKILL");
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(processAlive(old.pid)).toBe(true);

    // Next launch, same initdb program, now fast.
    await rm(`${initdb}.slow`);
    const controlPlane = track(
      testControlPlane(dataDir, {
        keyProtector: protector,
        postgresBinaries: () => ({ ...postgresBinaries(), initdb }),
      }),
    );
    expect((await controlPlane.start()).phase).toBe("ready");
    expect(processAlive(old.pid)).toBe(false);
    expect(await allLogs(dataDir)).toContain("stopping an initdb left running by an earlier run");
  });
});

describe("health supervision", () => {
  it.each(["temporal", "postgres", "server"] as const)(
    "restarts %s after kill -9 and comes back ready",
    async (name) => {
      const dataDir = await emptyDataDir();
      const controlPlane = track(testControlPlane(dataDir));
      await startReady(controlPlane);
      const pid = await pidOf(dataDir, name);
      process.kill(pid, "SIGKILL");

      const recovered = await waitForStatus(
        controlPlane,
        (status) => status.phase === "ready" && component(status, name).restarts >= 1,
      );
      expect(component(recovered, name).state).toBe("ready");
      expect(await pidOf(dataDir, name)).not.toBe(pid);
      await eventually(async () => (await health(controlPlane.status().serverUrl)) === 200);
      if (name === "server") expect(controlPlane.setupCode()).not.toBeNull();
    },
  );

  it("moves the API to another port when another program takes it between the check and the bind", async () => {
    const dataDir = await emptyDataDir();
    const controlPlane = track(testControlPlane(dataDir));
    const stateFile = dataLayout(dataDir).stateFile;
    // Another program binds the API's port the moment it is chosen and saved, before the API
    // process (which first applies migrations) listens on it.
    const squatting = (async () => {
      await waitForStatus(
        controlPlane,
        (status) => component(status, "server").state === "starting",
      );
      for (;;) {
        const saved = await readFile(stateFile, "utf8").catch(() => "{}");
        const port = (JSON.parse(saved) as { ports?: { server?: number } }).ports?.server;
        if (port !== undefined) return { port, squatter: await listenOn(port) };
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    })();
    const status = await controlPlane.start();
    const { port, squatter } = await squatting;
    onTestFinished(
      () =>
        new Promise<void>((resolve) => {
          squatter.close(() => {
            resolve();
          });
        }),
    );

    expect(status.error).toBeNull();
    expect(status.phase).toBe("ready");
    expect(status.serverUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(status.serverUrl).not.toBe(`http://127.0.0.1:${String(port)}`);
    expect(await health(status.serverUrl)).toBe(200);
    const saved = JSON.parse(await readFile(stateFile, "utf8")) as { ports: { server: number } };
    expect(`http://127.0.0.1:${String(saved.ports.server)}`).toBe(status.serverUrl);
    expect(await allLogs(dataDir)).toContain("the API port was taken; trying another");
  });

  it("fails with binary_missing, and stops what it started, when Temporal is missing", async () => {
    const dataDir = await emptyDataDir();
    const controlPlane = track(
      testControlPlane(dataDir, { temporalPath: join(dataDir, "no-such-temporal") }),
    );
    const status = await controlPlane.start();
    expect(status.phase).toBe("failed");
    expect(status.error).toMatchObject({ code: "binary_missing", component: "temporal" });
    expect(component(status, "postgres").state).toBe("stopped");
    expect(await processesMentioning(dataDir)).toEqual([]);
  });

  it("fails with secret_key_unavailable when the Keychain cannot protect the key", async () => {
    const dataDir = await emptyDataDir();
    const protector = new MemoryKeyProtector();
    protector.available = false;
    const controlPlane = track(testControlPlane(dataDir, { keyProtector: protector }));
    const status = await controlPlane.start();
    expect(status.error).toMatchObject({ code: "secret_key_unavailable" });
    expect(await processesMentioning(dataDir)).toEqual([]);
    // The lock was given back.
    expect(await readdir(dataLayout(dataDir).controlPlane)).not.toContain("lock");
  });
});

const FIXTURE = fileURLToPath(
  new URL("../../test/fixtures/run-control-plane.mjs", import.meta.url),
);

/**
 * Runs a control plane in its own Node process, with `protector`'s key, and registers it (pid,
 * exact command line, start time) so teardown can stop it if a test fails before it does.
 */
async function startFixture(
  dataDir: string,
  protector: MemoryKeyProtector,
  initdb?: string,
): Promise<ChildProcess> {
  const args = [
    FIXTURE,
    dataDir,
    inject("temporalPath"),
    GUARD_SOURCE,
    protector.key.toString("hex"),
    ...(initdb === undefined ? [] : [initdb]),
  ];
  const child = spawn(process.execPath, args, { stdio: ["ignore", "pipe", "inherit"] });
  fixtures.push(child);
  const pid = child.pid;
  const startedAt = pid === undefined ? null : await startTimeOf(pid);
  if (pid !== undefined && startedAt !== null) {
    await registerProcess(inject("testRoot"), {
      pid,
      command: commandLine(process.execPath, args),
      startedAt,
    });
  }
  return child;
}

function fixtureReady(child: ChildProcess): Promise<void> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    child.stdout?.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const status = JSON.parse(line) as ControlPlaneStatus;
        if (status.phase === "ready") resolve();
        if (status.phase === "failed") reject(new Error(JSON.stringify(status.error)));
      }
    });
    child.once("exit", () => {
      reject(new Error("fixture exited"));
    });
  });
}

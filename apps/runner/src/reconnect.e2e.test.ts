/**
 * Acceptance: “reconnect without losing events” (DIW-108). A real server process on a real
 * Postgres is killed with SIGKILL in the middle of a run; the runner keeps the run going, keeps
 * its events on disk, and once the server is back every event is stored exactly once, in order.
 * The second case also restarts the runner itself while the server is down.
 */
import { type ChildProcess, fork } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readdir } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";

import { RunnerEnrollment, RunnerList, type RunSpec } from "@diwan/contracts";
import pg from "pg";
import { pino } from "pino";
import { afterEach, beforeEach, describe, expect, inject, it } from "vitest";

import { FakeAdapter, emit } from "../test/fake-adapter.js";
import { homeWithMainClone, runSpec } from "../test/repo.js";
import { FileKeyStore } from "./keystore.js";
import { type KeyStores, RunnerDaemon, enroll } from "./runner.js";

const logger = pino({ level: process.env["DIWAN_TEST_LOG"] ?? "silent" });
const cleanups: (() => Promise<void>)[] = [];
beforeEach(() => {
  phases = [];
  testStart = Date.now();
  watched = undefined;
});
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      probe.close(() => {
        resolve(port);
      });
    });
  });

/** Per-phase timings of the current test, printed with any timeout. */
let phases: string[] = [];
let testStart = Date.now();
/** The run being watched, so a timeout can say what reached the database. */
let watched: { databaseUrl: string; runId: string } | undefined;

function mark(label: string): void {
  phases.push(`${label}@${String(Date.now() - testStart)}ms`);
}

async function diagnostics(): Promise<string> {
  let stored = "no run watched";
  if (watched !== undefined) {
    const rows = await storedRunEvents(watched.databaseUrl, watched.runId).catch(
      (error: unknown) => [{ run_seq: -1, type: `unreadable: ${String(error)}` }],
    );
    stored = `${String(rows.length)} stored; last: ${rows
      .slice(-5)
      .map((row) => `${String(row.run_seq)}:${row.type}`)
      .join(", ")}`;
  }
  return `${stored}; phases: ${phases.join(" → ")}`;
}

async function until(
  predicate: () => Promise<boolean> | boolean,
  label: string,
  ms = 20_000,
): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await predicate())) {
    if (Date.now() > deadline)
      throw new Error(`timed out waiting for ${label}: ${await diagnostics()}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  mark(label);
}

/** A promise with a deadline, so a hang fails with diagnostics instead of the test timeout. */
async function within<T>(promise: Promise<T>, label: string, ms = 20_000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          void diagnostics().then((text) => {
            reject(new Error(`timed out waiting for ${label}: ${text}`));
          });
        }, ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    mark(label);
  }
}

async function createDatabase(): Promise<string> {
  const admin = inject("adminDatabaseUrl");
  const name = `diwan_e2e_${randomBytes(6).toString("hex")}`;
  const client = new pg.Client({ connectionString: admin, connectionTimeoutMillis: 5_000 });
  await client.connect();
  await client.query(`CREATE DATABASE ${name}`);
  await client.end();
  cleanups.push(async () => {
    const dropper = new pg.Client({ connectionString: admin, connectionTimeoutMillis: 5_000 });
    await dropper.connect();
    await dropper.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await dropper.end();
  });
  const url = new URL(admin);
  url.pathname = `/${name}`;
  return url.toString();
}

/** The server as a separate process (Compose-like), killable with SIGKILL. */
class ServerProcess {
  readonly url: string;
  private readonly child: ChildProcess;
  private nextId = 0;

  private constructor(child: ChildProcess, url: string) {
    this.child = child;
    this.url = url;
  }

  static async start(databaseUrl: string, port: number, secretKey: string): Promise<ServerProcess> {
    const child = fork(join(import.meta.dirname, "..", "test", "server-process.mjs"), [], {
      env: {
        ...process.env,
        DIWAN_E2E_DATABASE_URL: databaseUrl,
        DIWAN_E2E_PORT: String(port),
        DIWAN_E2E_SECRET_KEY: secretKey,
      },
      stdio: ["ignore", "inherit", "inherit", "ipc"],
    });
    const url = await within(
      new Promise<string>((resolve, reject) => {
        child.once("message", (message: { ready?: string }) => {
          if (message.ready === undefined) reject(new Error("server did not start"));
          else resolve(message.ready);
        });
        child.once("exit", (code) => {
          reject(new Error(`server exited with ${String(code)}`));
        });
      }),
      "server ready",
      30_000,
    ).catch((error: unknown) => {
      child.kill("SIGKILL");
      throw error;
    });
    const server = new ServerProcess(child, url);
    cleanups.push(() => server.kill());
    return server;
  }

  startRun(runnerId: string, spec: RunSpec): Promise<void> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const onMessage = (message: { id?: number; ok?: boolean; error?: string }) => {
        if (message.id !== id) return;
        this.child.off("message", onMessage);
        if (message.ok === true) resolve();
        else reject(new Error(message.error));
      };
      this.child.on("message", onMessage);
      this.child.send({ id, runnerId, spec });
    });
  }

  /** A crash: no shutdown, no close frames, no last acks. */
  async kill(): Promise<void> {
    if (this.child.exitCode !== null || this.child.signalCode !== null) return;
    const exited = new Promise((resolve) => this.child.once("exit", resolve));
    this.child.kill("SIGKILL");
    await exited;
  }
}

/** Run folders still in the outbox (the `.ended` tombstones do not count). */
async function pendingRuns(outbox: string): Promise<number> {
  return (await readdir(outbox)).filter((name) => !name.startsWith(".")).length;
}

async function storedRunEvents(
  databaseUrl: string,
  runId: string,
): Promise<{ run_seq: number; type: string }[]> {
  const client = new pg.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 5_000 });
  await client.connect();
  try {
    const { rows } = await client.query<{ run_seq: number; type: string }>(
      "SELECT run_seq, payload->>'type' AS type FROM events WHERE run_id = $1 ORDER BY seq",
      [runId],
    );
    return rows;
  } finally {
    await client.end();
  }
}

async function storedRunSeqs(databaseUrl: string, runId: string): Promise<number[]> {
  watched = { databaseUrl, runId };
  return (await storedRunEvents(databaseUrl, runId)).map((row) => row.run_seq);
}

/** A real server process, an owner, and an enrolled machine with a main clone. */
async function setup() {
  const databaseUrl = await createDatabase();
  const port = await freePort();
  const secretKey = randomBytes(32).toString("base64");
  const server = await ServerProcess.start(databaseUrl, port, secretKey);

  const owner = await fetch(`${server.url}/v1/owner`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fullName: "Layla Haddad",
      preferredName: "Layla",
      email: "layla@example.com",
      timezone: "Asia/Dubai",
      password: "correct horse battery staple",
      device: { name: "Layla’s MacBook", platform: "macos", locale: "en" },
      credential: null,
    }),
  });
  const { tokens } = (await owner.json()) as { tokens: { accessToken: string } };
  const auth = { authorization: `Bearer ${tokens.accessToken}` };
  const enrollment = RunnerEnrollment.parse(
    await (
      await fetch(`${server.url}/v1/runners/enrollments`, { method: "POST", headers: auth })
    ).json(),
  );

  const { home, cleanup } = await homeWithMainClone();
  cleanups.push(cleanup);
  const keyStores: KeyStores = {
    identity: new FileKeyStore(join(home.internal, "test-keys", "identity")),
    secrets: new FileKeyStore(join(home.internal, "test-keys", "secrets")),
  };
  const { runner } = await enroll({
    serverUrl: server.url,
    token: enrollment.token,
    home: home.root,
    name: "MacBook",
    keyStores,
  });
  const runnerState = async () => {
    const response = await fetch(`${server.url}/v1/runners`, { headers: auth }).catch(() => null);
    if (response?.status !== 200) return null;
    return RunnerList.parse(await response.json()).runners[0]?.state ?? null;
  };
  return {
    databaseUrl,
    port,
    secretKey,
    server,
    home,
    keyStores,
    runnerId: runner.id,
    runnerState,
    auth,
  };
}

/** An agent that reports `steps` activities, 25 ms apart, then updates the handoff and finishes. */
function slowAgent(steps: number): FakeAdapter {
  return new FakeAdapter(
    () => `
      ${emit({ type: "started", payload: { adapter: "fake", adapterVersion: "1.0.0" } })}
      let step = 0;
      const timer = setInterval(() => {
        step += 1;
        console.log(JSON.stringify({ type: "activity", payload: { summary: "Step " + step } }));
        if (step === ${String(steps)}) {
          clearInterval(timer);
          require("node:fs").writeFileSync("HANDOFF.md", "# Handoff\\n\\nDone.\\n");
          ${emit({ type: "finished", payload: { outcome: "succeeded" } })}
        }
      }, 25);`,
  );
}

const startDaemon = (home: string, keyStores: KeyStores, adapter: FakeAdapter) =>
  RunnerDaemon.start({
    home,
    adapters: [adapter],
    keyStores,
    logger,
    // An empty PATH: a quick scan (every tool missing); the scan has its own tests.
    scan: { env: { PATH: "" } },
    minBackoffMs: 100,
    maxBackoffMs: 400,
  });

// Real server + Postgres + multi-MB outbox replay: needs headroom when turbo runs other
// packages in parallel (quiet machine ~15–20 s; under load the 30 s package default is short).
describe("reconnect without losing events", { timeout: 90_000 }, () => {
  it("survives the server being killed mid-run: every event stored once, in order", async () => {
    const context = await setup();
    const steps = 60;
    const daemon = await startDaemon(context.home.root, context.keyStores, slowAgent(steps));
    cleanups.push(() => daemon.stop());
    await until(async () => (await context.runnerState()) === "online", "runner online");

    const spec = runSpec();
    await context.server.startRun(context.runnerId, spec);
    // Let some events reach the database, then crash the server in the middle of the run.
    await until(
      async () => (await storedRunSeqs(context.databaseUrl, spec.runId)).length >= 10,
      "events stored",
    );
    await context.server.kill();
    const atCrash = (await storedRunSeqs(context.databaseUrl, spec.runId)).length;
    expect(atCrash).toBeLessThan(steps);

    // The run goes on and ends while the server is down; its events wait on disk.
    await within(daemon.runs.settled(spec.runId), "run settled");
    expect(daemon.state).not.toBe("online");
    expect(await pendingRuns(context.home.outbox)).toBe(1);

    const restarted = await ServerProcess.start(
      context.databaseUrl,
      context.port,
      context.secretKey,
    );
    await until(
      async () => (await storedRunSeqs(context.databaseUrl, spec.runId)).length === steps + 3,
      "events stored",
    );
    // started, 60 activities, checkpoint, finished: seq 0…62, each once, in log order.
    expect(await storedRunSeqs(context.databaseUrl, spec.runId)).toEqual(
      Array.from({ length: steps + 3 }, (_, index) => index),
    );
    await until(async () => (await pendingRuns(context.home.outbox)) === 0, "outbox empty");
    await until(async () => (await context.runnerState()) === "online", "runner online");
    await restarted.kill();
  });

  it("survives the runner restarting while the server is down: events replay from disk", async () => {
    const context = await setup();
    const steps = 20;
    const first = await startDaemon(context.home.root, context.keyStores, slowAgent(steps));
    await until(async () => (await context.runnerState()) === "online", "runner online");
    const spec = runSpec();
    await context.server.startRun(context.runnerId, spec);
    await until(
      async () => (await storedRunSeqs(context.databaseUrl, spec.runId)).length >= 3,
      "events stored",
    );
    await context.server.kill();
    await within(first.runs.settled(spec.runId), "run settled");
    await first.stop();

    // A new runner process over the same Diwan folder, then the server comes back.
    const second = await startDaemon(context.home.root, context.keyStores, slowAgent(steps));
    cleanups.push(() => second.stop());
    const restarted = await ServerProcess.start(
      context.databaseUrl,
      context.port,
      context.secretKey,
    );
    await until(
      async () => (await storedRunSeqs(context.databaseUrl, spec.runId)).length === steps + 3,
      "events stored",
    );
    expect(await storedRunSeqs(context.databaseUrl, spec.runId)).toEqual(
      Array.from({ length: steps + 3 }, (_, index) => index),
    );
    await until(async () => (await pendingRuns(context.home.outbox)) === 0, "outbox empty");
    await restarted.kill();
  });

  it("replays a large backlog after an outage: batches stay within a frame", async () => {
    const context = await setup();
    const steps = 120;
    const agent = new FakeAdapter(
      () => `
        ${emit({ type: "started", payload: { adapter: "fake", adapterVersion: "1.0.0" } })}
        process.stdin.once("data", () => {
          for (let step = 1; step <= ${String(steps)}; step += 1) {
            console.log(JSON.stringify({ type: "activity", payload: { summary: String(step).padEnd(16000, "x") } }));
          }
          require("node:fs").writeFileSync("HANDOFF.md", "# Handoff\\n\\nDone.\\n");
          ${emit({ type: "finished", payload: { outcome: "succeeded" } })}
          // Not process.exit(): it would cut off stdout still in the pipe.
          process.stdin.destroy();
        });`,
    );
    const daemon = await startDaemon(context.home.root, context.keyStores, agent);
    cleanups.push(() => daemon.stop());
    await until(async () => (await context.runnerState()) === "online", "runner online");
    const spec = runSpec();
    await context.server.startRun(context.runnerId, spec);
    await until(
      async () => (await storedRunSeqs(context.databaseUrl, spec.runId)).length === 1,
      "events stored",
    );
    // About 2 MB of output piles up while the server is down …
    await context.server.kill();
    expect(await daemon.runs.send(spec.runId, "go")).toBeNull();
    await within(daemon.runs.settled(spec.runId), "run settled");
    // … and goes out in frames the server accepts once it is back.
    const restarted = await ServerProcess.start(
      context.databaseUrl,
      context.port,
      context.secretKey,
    );
    await until(
      async () => (await storedRunSeqs(context.databaseUrl, spec.runId)).length === steps + 3,
      "events stored",
      60_000,
    );
    await until(async () => (await context.runnerState()) === "online", "runner online", 30_000);
    await restarted.kill();
  });
});

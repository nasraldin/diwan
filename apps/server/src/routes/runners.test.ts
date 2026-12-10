import { randomBytes, randomUUID } from "node:crypto";

import {
  ProviderAccountList,
  type RunEvent,
  Runner,
  RunnerCloseCode,
  RunnerEnrollment,
  RunnerList,
  type RunSpec,
  RUNNER_FRAME_MAX_BYTES,
  type RunnerMessage,
} from "@diwan/contracts";
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";

import { authHeaders, signUpOwner } from "../../test/auth.js";
import { createTestClock } from "../../test/clock.js";
import {
  ChannelClient,
  TOOLS,
  type Answer,
  enrollTestRunner,
  hello,
  newRunnerKeys,
  signedAnswer,
} from "../../test/runner.js";
import { type TestServer, type TestServerOptions, startTestServer } from "../../test/server.js";
import {
  RunOwnershipError,
  RunnerCommandFailedError,
  RunnerUnavailableError,
} from "../runners/hub.js";

const MINUTE = 60_000;
const servers: TestServer[] = [];
const clients: ChannelClient[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

async function start(options: TestServerOptions = {}): Promise<TestServer> {
  const server = await startTestServer(options);
  servers.push(server);
  return server;
}

function connect(server: TestServer, answer: Answer): ChannelClient {
  const client = new ChannelClient(server.url, answer);
  clients.push(client);
  return client;
}

/** Enrolls a runner and opens its channel with a hello. */
async function online(server: TestServer, accessToken?: string) {
  const enrolled = await enrollTestRunner(server, accessToken);
  const client = connect(server, signedAnswer(enrolled.runnerId, enrolled.keys.privateKey));
  expect(await client.settled()).toBe("welcome");
  client.send(hello());
  await until(async () =>
    (await getRunners(server, enrolled.accessToken)).some(
      (runner) => runner.id === enrolled.runnerId && runner.state === "online",
    ),
  );
  return { ...enrolled, client };
}

async function getRunners(server: TestServer, token: string): Promise<Runner[]> {
  const response = await fetch(`${server.url}/v1/runners`, { headers: authHeaders(token) });
  expect(response.status).toBe(200);
  return RunnerList.parse(await response.json()).runners;
}

async function getAccounts(server: TestServer, token: string) {
  const response = await fetch(`${server.url}/v1/provider-accounts`, {
    headers: authHeaders(token),
  });
  expect(response.status).toBe(200);
  return ProviderAccountList.parse(await response.json()).accounts;
}

async function until(predicate: () => Promise<boolean> | boolean, ms = 5_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await predicate())) {
    if (Date.now() > deadline) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

async function query<T>(server: TestServer, text: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: server.database.url });
  await client.connect();
  try {
    return (await client.query(text, values)).rows as T[];
  } finally {
    await client.end();
  }
}

function spec(runId: string): RunSpec {
  return {
    folder: null,
    runId,
    adapter: "fake",
    providerAccountId: randomUUID(),
    workspace: "home",
    project: "ajrly",
    taskKey: "AJR-142",
    slug: "refund-rules",
    baseBranch: "main",
    prompt: "Add the refund rules.",
    secrets: [],
  };
}

const runEvent = (
  runId: string,
  seq: number,
  type: "activity" | "finished" = "activity",
): RunEvent =>
  type === "finished"
    ? { runId, seq, at: new Date().toISOString(), type, payload: { outcome: "succeeded" } }
    : {
        runId,
        seq,
        at: new Date().toISOString(),
        type,
        payload: { summary: `step ${String(seq)}` },
      };

describe("enrollment", () => {
  it("needs a signed-in owner, and gives a dwe_ token for 15 minutes", async () => {
    const clock = createTestClock();
    const server = await start({ clock });
    const refused = await fetch(`${server.url}/v1/runners/enrollments`, { method: "POST" });
    expect(refused.status).toBe(401);

    const owner = await signUpOwner(server);
    const response = await fetch(`${server.url}/v1/runners/enrollments`, {
      method: "POST",
      headers: authHeaders(owner.tokens.accessToken),
    });
    expect(response.status).toBe(201);
    const enrollment = RunnerEnrollment.parse(await response.json());
    expect(enrollment.token).toMatch(/^dwe_/);
    expect(new Date(enrollment.expiresAt).getTime() - clock.now().getTime()).toBe(15 * MINUTE);
    // Only the hash is stored.
    const rows = await query<{ token_hash: string }>(
      server,
      "SELECT token_hash FROM runner_enrollments",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.token_hash).not.toContain(enrollment.token);
  });

  it("is a step-up operation: an old sign-in must re-authenticate", async () => {
    const clock = createTestClock();
    const server = await start({ clock });
    const owner = await signUpOwner(server);
    clock.advance(11 * MINUTE);
    const response = await fetch(`${server.url}/v1/runners/enrollments`, {
      method: "POST",
      headers: authHeaders(owner.tokens.accessToken),
    });
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: "reauth_required" });
  });

  async function newToken(server: TestServer, accessToken: string): Promise<string> {
    const response = await fetch(`${server.url}/v1/runners/enrollments`, {
      method: "POST",
      headers: authHeaders(accessToken),
    });
    return RunnerEnrollment.parse(await response.json()).token;
  }

  const enroll = (server: TestServer, token: string, publicKey = newRunnerKeys().publicKey) =>
    fetch(`${server.url}/v1/runners`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, name: "MacBook", os: "macos", publicKey }),
    });

  it("works once per token, and never after it expires", async () => {
    const clock = createTestClock();
    const server = await start({ clock });
    const owner = await signUpOwner(server);
    const token = await newToken(server, owner.tokens.accessToken);

    const first = await enroll(server, token);
    expect(first.status).toBe(201);
    const runner = Runner.parse(await first.json());
    expect(runner).toMatchObject({
      name: "MacBook",
      state: "offline",
      homeFolder: "~/Diwan",
    });

    const again = await enroll(server, token);
    expect(again.status).toBe(401);
    expect(await again.json()).toMatchObject({ code: "enrollment_invalid" });

    const late = await newToken(server, owner.tokens.accessToken);
    clock.advance(15 * MINUTE);
    const expired = await enroll(server, late);
    expect(expired.status).toBe(401);
    expect(await expired.json()).toMatchObject({ code: "enrollment_invalid" });

    const unknown = await enroll(server, `dwe_${randomBytes(32).toString("base64url")}`);
    expect(unknown.status).toBe(401);
  });

  it("refuses a public key that is not Ed25519, without using up the token", async () => {
    const server = await start();
    const owner = await signUpOwner(server);
    const token = await newToken(server, owner.tokens.accessToken);
    const bad = await enroll(server, token, randomBytes(44).toString("base64url"));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({
      code: "bad_request",
      issues: [{ path: ["body", "publicKey"], message: "validation.runnerPublicKey" }],
    });
    expect((await enroll(server, token)).status).toBe(201);
  });
});

describe("runner channel authentication", () => {
  it("opens once the runner signs this socket's challenge", async () => {
    const server = await start();
    const { runnerId, keys } = await enrollTestRunner(server);
    const client = connect(server, signedAnswer(runnerId, keys.privateKey));
    expect(await client.settled()).toBe("welcome");
    const welcome = client.messages.find((m) => m.kind === "welcome");
    expect(welcome).toMatchObject({ runnerId, heartbeatSeconds: 15 });
  });

  it("refuses a signature made for another socket's nonce (no replay)", async () => {
    const server = await start();
    const { runnerId, keys } = await enrollTestRunner(server);
    let captured: RunnerMessage | undefined;
    const first = connect(
      server,
      (nonce) => (captured = signedAnswer(runnerId, keys.privateKey)(nonce)),
    );
    expect(await first.settled()).toBe("welcome");
    const replay = connect(server, () => captured);
    expect(await replay.settled()).toBe(RunnerCloseCode.unauthorized);
  });

  it("refuses a wrong key, an unknown runner, garbage and silence, all with 4401", async () => {
    const server = await start({ runnerHub: { authTimeoutMs: 300 } });
    const { runnerId, keys } = await enrollTestRunner(server);
    const stranger = newRunnerKeys();
    const answers: Answer[] = [
      signedAnswer(runnerId, stranger.privateKey),
      signedAnswer(randomUUID(), keys.privateKey),
      () => hello(),
      () => undefined,
    ];
    for (const answer of answers) {
      expect(await connect(server, answer).settled()).toBe(RunnerCloseCode.unauthorized);
    }
  });

  it("cannot be locked out: a flood of idle and forged sockets stores nothing and the runner still connects", async () => {
    const server = await start({ runnerHub: { pendingAuthMax: 16 } });
    const { runnerId, keys } = await enrollTestRunner(server);
    const forger = newRunnerKeys();
    // Idle sockets that never answer, and forged answers, well past the pending limit.
    const flood = [
      ...Array.from({ length: 60 }, () => connect(server, () => undefined)),
      ...Array.from({ length: 60 }, () =>
        connect(server, signedAnswer(runnerId, forger.privateKey)),
      ),
    ];
    await Promise.all(
      flood.map((client) =>
        client.until(() => client.messages.length > 0 || client.closed !== undefined),
      ),
    );
    const real = connect(server, signedAnswer(runnerId, keys.privateKey));
    expect(await real.settled()).toBe("welcome");
    const counts = await query<{ n: string }>(
      server,
      "SELECT (SELECT count(*) FROM runners) + (SELECT count(*) FROM runner_enrollments) AS n",
    );
    // One runner and its used enrollment: the flood wrote nothing.
    expect(Number(counts[0]?.n)).toBe(2);
  });

  it("a second connection replaces the first", async () => {
    const server = await start();
    const { runnerId, keys } = await online(server);
    const replacement = connect(server, signedAnswer(runnerId, keys.privateKey));
    expect(await replacement.settled()).toBe("welcome");
    const first = clients[0];
    await first?.until(() => first.closed !== undefined);
    expect(first?.closed?.code).toBe(RunnerCloseCode.replaced);
  });

  it("closes a connection that sends no hello, or something that is not a message", async () => {
    const server = await start({ runnerHub: { helloTimeoutMs: 200 } });
    const { runnerId, keys } = await enrollTestRunner(server);
    const silent = connect(server, signedAnswer(runnerId, keys.privateKey));
    await silent.until(() => silent.closed !== undefined);
    expect(silent.closed?.code).toBe(RunnerCloseCode.protocolError);

    const noisy = connect(server, signedAnswer(runnerId, keys.privateKey));
    expect(await noisy.settled()).toBe("welcome");
    noisy.socket.send("{not json");
    await noisy.until(() => noisy.closed !== undefined);
    expect(noisy.closed?.code).toBe(RunnerCloseCode.protocolError);
  });
});

describe("registration, heartbeat and scan", () => {
  it("hello registers the scan table; the runner shows online with its tools", async () => {
    const server = await start();
    const { accessToken } = await online(server);
    const [runner] = await getRunners(server, accessToken);
    expect(runner).toMatchObject({
      name: "MacBook",
      os: "macos",
      homeFolder: "/Users/layla/Diwan",
      maxConcurrency: 2,
      state: "online",
      adapters: [{ id: "fake", version: "1.0.0" }],
    });
    expect(runner?.tools).toEqual(TOOLS);
    expect(runner?.lastHeartbeatAt).not.toBeNull();
    const events = await server.eventLog.list(0, 100);
    expect(events.events.some((event) => event.type === "runner.updated")).toBe(true);
  });

  it("answers heartbeats and goes offline on disconnect", async () => {
    const server = await start();
    const { accessToken, client } = await online(server);
    client.send({ kind: "heartbeat", activeRuns: [] });
    await client.until(() => client.messages.some((message) => message.kind === "heartbeat.ack"));
    await client.close();
    await until(async () => (await getRunners(server, accessToken))[0]?.state === "offline");
  });

  it("drops a runner that stops sending heartbeats", async () => {
    const server = await start({ runnerHub: { offlineAfterMs: 300, sweepIntervalMs: 50 } });
    const { accessToken, client } = await online(server);
    await client.until(() => client.closed !== undefined, 3_000);
    await until(async () => (await getRunners(server, accessToken))[0]?.state === "offline");
  });

  it("turns signed-in agent CLIs into implicit localCli accounts, and follows sign-out and sign-in", async () => {
    const server = await start();
    const { accessToken, runnerId, client } = await online(server);
    let accounts = await getAccounts(server, accessToken);
    expect(accounts).toEqual([
      expect.objectContaining({
        provider: "claude",
        kind: "localCli",
        label: "local:claude-code@MacBook",
        state: "active",
        runnerId,
      }),
    ]);
    expect(accounts[0]).not.toHaveProperty("secretRef");

    const signedOut = TOOLS.map((tool) =>
      tool.name === "claude-code"
        ? { ...tool, signedIn: false, status: "signed_out" as const }
        : tool.name === "codex"
          ? { ...tool, signedIn: true, status: "signed_in" as const }
          : tool,
    );
    client.send({ kind: "scan", tools: signedOut });
    await until(async () => (await getAccounts(server, accessToken)).length === 2);
    accounts = await getAccounts(server, accessToken);
    expect(accounts.map((account) => [account.label, account.state])).toEqual([
      ["local:claude-code@MacBook", "error"],
      ["local:codex@MacBook", "active"],
    ]);

    client.send({ kind: "scan", tools: TOOLS });
    await until(async () =>
      (await getAccounts(server, accessToken)).every((account) =>
        account.label.startsWith("local:claude")
          ? account.state === "active"
          : account.state === "error",
      ),
    );
    const events = (await server.eventLog.list(0, 200)).events;
    expect(events.filter((event) => event.type === "provider_account.updated")).toHaveLength(5);
  });
});

describe("runs", () => {
  it("sends a run to its runner and stores its events once, acking each batch", async () => {
    const server = await start();
    const { runnerId, client } = await online(server);
    const runId = randomUUID();
    await server.runners.hub.startRun(runnerId, spec(runId));
    expect(client.messages.some((message) => message.kind === "run.start")).toBe(true);

    const batch = [runEvent(runId, 0), runEvent(runId, 1), runEvent(runId, 2)];
    client.send({ kind: "run.events", runId, events: batch });
    await client.until(() => client.messages.some((m) => m.kind === "run.ack" && m.seq === 2));
    // Replayed after a reconnect: stored once, acked again.
    client.send({ kind: "run.events", runId, events: [...batch, runEvent(runId, 3, "finished")] });
    await client.until(() => client.messages.some((m) => m.kind === "run.ack" && m.seq === 3));

    const stored = (await server.eventLog.list(0, 100)).events.flatMap((event) =>
      event.type === "run.event" ? [event.payload.seq] : [],
    );
    expect(stored).toEqual([0, 1, 2, 3]);
    const [run] = await query<{ ended_at: Date | null }>(
      server,
      "SELECT ended_at FROM runner_runs WHERE run_id = $1",
      [runId],
    );
    expect(run?.ended_at).not.toBeNull();
  });

  it("refuses events for a run that is not this runner's", async () => {
    const server = await start();
    const { client } = await online(server);
    const runId = randomUUID();
    client.send({ kind: "run.events", runId, events: [runEvent(runId, 0)] });
    await client.until(() =>
      client.messages.some((m) => m.kind === "run.refused" && m.runId === runId),
    );
    const stored = (await server.eventLog.list(0, 100)).events.filter(
      (e) => e.type === "run.event",
    );
    expect(stored).toEqual([]);
  });

  it("closes a runner that mixes runs in one batch", async () => {
    const server = await start();
    const { runnerId, client } = await online(server);
    const runId = randomUUID();
    await server.runners.hub.startRun(runnerId, spec(runId));
    client.send({ kind: "run.events", runId, events: [runEvent(randomUUID(), 0)] });
    await client.until(() => client.closed !== undefined);
    expect(client.closed?.code).toBe(RunnerCloseCode.protocolError);
  });

  it("reports the runner's refusal, an offline runner, and a run owned by another runner", async () => {
    const server = await start();
    const { runnerId, client } = await online(server);
    client.onCommand = (message) =>
      message.kind === "run.start"
        ? {
            kind: "command.result",
            commandId: message.commandId,
            error: { code: "at_capacity", message: "2 runs already" },
          }
        : undefined;
    const runId = randomUUID();
    await expect(server.runners.hub.startRun(runnerId, spec(runId))).rejects.toBeInstanceOf(
      RunnerCommandFailedError,
    );
    await expect(
      server.runners.hub.startRun(randomUUID(), spec(randomUUID())),
    ).rejects.toBeInstanceOf(RunnerUnavailableError);
    await expect(server.runners.hub.stopRun(randomUUID())).rejects.toBeInstanceOf(
      RunOwnershipError,
    );

    client.onCommand = (message) =>
      "commandId" in message
        ? { kind: "command.result", commandId: message.commandId, error: null }
        : undefined;
    // The refused run is free again; this time the runner accepts it.
    await server.runners.hub.startRun(runnerId, spec(runId));
    await server.runners.hub.pauseRun(runId);
    await server.runners.hub.sendToRun(runId, "Use the 30-day window.");
    await server.runners.hub.stopRun(runId);
    expect(client.messages.map((message) => message.kind)).toEqual(
      expect.arrayContaining(["run.pause", "run.send", "run.stop"]),
    );
  });
});

describe("review regressions", () => {
  it("accepts a full batch of large events (frames up to 1 MiB)", async () => {
    const server = await start();
    const { runnerId, client } = await online(server);
    const runId = randomUUID();
    await server.runners.hub.startRun(runnerId, spec(runId));
    const big = "x".repeat(4_000);
    const events: RunEvent[] = Array.from({ length: 100 }, (_, seq) => ({
      runId,
      seq,
      at: new Date().toISOString(),
      type: "activity",
      payload: { summary: `${big} ${String(seq)}` },
    }));
    client.send({ kind: "run.events", runId, events });
    await client.until(() => client.messages.some((m) => m.kind === "run.ack" && m.seq === 99));
    expect(client.closed).toBeUndefined();
  });

  it("closes a frame over 1 MiB with 1009, so runners must batch by size", async () => {
    const server = await start();
    const { client } = await online(server);
    client.socket.send("x".repeat(RUNNER_FRAME_MAX_BYTES + 1));
    await client.until(() => client.closed !== undefined);
    expect(client.closed?.code).toBe(1009);
  });

  it("does not send a run again once it has events, even if retried", async () => {
    const server = await start();
    const { runnerId, client } = await online(server);
    const runId = randomUUID();
    await server.runners.hub.startRun(runnerId, spec(runId));
    client.send({ kind: "run.events", runId, events: [runEvent(runId, 0)] });
    await client.until(() => client.messages.some((m) => m.kind === "run.ack"));
    await server.runners.hub.startRun(runnerId, spec(runId));
    expect(client.messages.filter((m) => m.kind === "run.start")).toHaveLength(1);
  });

  it("frees a run its runner refused, so another runner can take it", async () => {
    const server = await start();
    const first = await online(server);
    first.client.onCommand = (message) =>
      message.kind === "run.start"
        ? {
            kind: "command.result",
            commandId: message.commandId,
            error: { code: "unknown_adapter", message: "no fake adapter" },
          }
        : undefined;
    const second = await enrollTestRunner(server, first.accessToken);
    const other = connect(server, signedAnswer(second.runnerId, second.keys.privateKey));
    expect(await other.settled()).toBe("welcome");
    other.send(hello());
    await until(async () =>
      (await getRunners(server, first.accessToken)).every((r) => r.state === "online"),
    );
    const runId = randomUUID();
    await expect(server.runners.hub.startRun(first.runnerId, spec(runId))).rejects.toBeInstanceOf(
      RunnerCommandFailedError,
    );
    await server.runners.hub.startRun(second.runnerId, spec(runId));
  });

  it("a revoked runner's messages are no longer handled", async () => {
    const server = await start();
    const { runnerId, accessToken, client } = await online(server);
    const runId = randomUUID();
    await server.runners.hub.startRun(runnerId, spec(runId));
    await fetch(`${server.url}/v1/runners/${runnerId}/revoke`, {
      method: "POST",
      headers: authHeaders(accessToken),
    });
    client.send({ kind: "run.events", runId, events: [runEvent(runId, 0)] });
    await client.until(() => client.closed !== undefined);
    const stored = (await server.eventLog.list(0, 100)).events.filter(
      (e) => e.type === "run.event",
    );
    expect(stored).toEqual([]);
  });

  it("a heartbeat puts back online a runner a late update marked offline", async () => {
    const server = await start();
    const { runnerId, accessToken, client } = await online(server);
    await query(server, "UPDATE runners SET state = 'offline' WHERE id = $1", [runnerId]);
    client.send({ kind: "heartbeat", activeRuns: [] });
    await until(async () => (await getRunners(server, accessToken))[0]?.state === "online");
  });

  it("R3: sockets stay counted while their signature is verified, so lookups stay bounded", async () => {
    const server = await start({ runnerHub: { pendingAuthMax: 2, pendingAuthPerAddress: 1 } });
    const { runnerId, keys } = await enrollTestRunner(server);
    const store = server.runners.store;
    const realFind = store.find.bind(store);
    let inFlight = 0;
    let most = 0;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    store.find = async (...args: Parameters<typeof store.find>) => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      await gate;
      inFlight -= 1;
      return realFind(...args);
    };
    // One after another: each socket has answered (its lookup is held) before the next arrives.
    for (let index = 0; index < 25; index += 1) {
      const socket = connect(server, signedAnswer(runnerId, keys.privateKey));
      await socket.until(() => socket.messages.length > 0);
      await expect.poll(() => inFlight + (socket.closed === undefined ? 0 : 1)).toBeGreaterThan(0);
    }
    expect(most).toBeLessThanOrEqual(2);
    release();
    store.find = realFind;
  });

  it("R3: waiters for a verification slot go when their socket goes, and on stop", async () => {
    const server = await start({
      runnerHub: { pendingAuthMax: 2, pendingAuthPerAddress: 1, authTimeoutMs: 100 },
    });
    const { runnerId, keys } = await enrollTestRunner(server);
    const store = server.runners.store;
    const realFind = store.find.bind(store);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    store.find = async (...args: Parameters<typeof store.find>) => {
      await gate;
      return realFind(...args);
    };
    const sockets: ChannelClient[] = [];
    for (let index = 0; index < 40; index += 1) {
      const socket = connect(server, signedAnswer(runnerId, keys.privateKey));
      sockets.push(socket);
      await socket.until(() => socket.messages.length > 0);
    }
    // Every socket is evicted or past its deadline: nothing may still wait for a slot.
    await Promise.all(sockets.map((socket) => socket.until(() => socket.closed !== undefined)));
    expect(server.runners.hub.waitingForVerification).toBe(0);
    release();
    store.find = realFind;
  });

  it("a runner still gets in while a flood of sockets is going on", async () => {
    const server = await start({ runnerHub: { pendingAuthMax: 16 } });
    const { runnerId, keys } = await enrollTestRunner(server);
    const flood = new AbortController();
    const flooding = (async () => {
      while (!flood.signal.aborted) {
        connect(server, () => undefined);
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    })();
    await new Promise((resolve) => setTimeout(resolve, 100));
    const real = connect(server, signedAnswer(runnerId, keys.privateKey));
    expect(await real.settled()).toBe("welcome");
    flood.abort();
    await flooding;
  });
});

describe("revocation", () => {
  it("disables every local CLI on the revoked machine once and leaves the other machine active", async () => {
    const server = await start();
    const first = await online(server);
    const second = await online(server, first.accessToken);
    first.client.send({
      kind: "scan",
      tools: TOOLS.map((tool) =>
        tool.name === "codex" ? { ...tool, signedIn: true, status: "signed_in" } : tool,
      ),
    });
    await until(async () => (await getAccounts(server, first.accessToken)).length === 3);
    const accounts = await getAccounts(server, first.accessToken);
    const targetIds = accounts
      .filter((account) => account.runnerId === first.runnerId)
      .map((account) => account.id);
    expect(targetIds).toHaveLength(2);
    expect(accounts.every((account) => account.state === "active")).toBe(true);
    const before = (await server.eventLog.list(0, 100)).events.length;
    const revoke = () =>
      fetch(`${server.url}/v1/runners/${first.runnerId}/revoke`, {
        method: "POST",
        headers: authHeaders(first.accessToken),
      });

    for (const response of await Promise.all([revoke(), revoke()])) {
      expect(response.status).toBe(200);
      expect(Runner.parse(await response.json()).state).toBe("offline");
    }

    const updated = await getAccounts(server, first.accessToken);
    expect(updated).toEqual(
      accounts.map((account) =>
        targetIds.includes(account.id) ? { ...account, state: "disabled" } : account,
      ),
    );
    expect(await getRunners(server, first.accessToken)).toEqual([
      expect.objectContaining({ id: second.runnerId, state: "online" }),
    ]);
    const events = (await server.eventLog.list(0, 100)).events.slice(before);
    expect(events.map((event) => event.type)).toEqual([
      "runner.updated",
      "provider_account.updated",
      "provider_account.updated",
    ]);
    const disabled = events.filter((event) => event.type === "provider_account.updated");
    expect(disabled.map((event) => event.payload.id).sort()).toEqual(targetIds.sort());
    expect(disabled.every((event) => event.payload.state === "disabled")).toBe(true);
  });

  it("keeps the machine and its account active when revocation cannot publish its event", async () => {
    const server = await start();
    const { runnerId, accessToken, client } = await online(server);
    const initialAccounts = await getAccounts(server, accessToken);
    const initialEvents = (await server.eventLog.list(0, 100)).events;
    const revoke = () =>
      fetch(`${server.url}/v1/runners/${runnerId}/revoke`, {
        method: "POST",
        headers: authHeaders(accessToken),
      });

    await query(
      server,
      "ALTER TABLE events ADD CONSTRAINT refuse_account_event CHECK (type <> 'provider_account.updated') NOT VALID",
    );
    const failed = await revoke();
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({
      code: "internal",
      issues: [],
      retryAfterSeconds: null,
    });
    expect(await getRunners(server, accessToken)).toEqual([
      expect.objectContaining({ id: runnerId, state: "online" }),
    ]);
    expect(await getAccounts(server, accessToken)).toEqual(initialAccounts);
    expect((await server.eventLog.list(0, 100)).events).toEqual(initialEvents);
    expect(client.closed).toBeUndefined();

    await query(server, "ALTER TABLE events DROP CONSTRAINT refuse_account_event");
    const retried = await revoke();
    expect(retried.status).toBe(200);
    expect(Runner.parse(await retried.json()).state).toBe("offline");
    expect((await getAccounts(server, accessToken)).map(({ state }) => state)).toEqual([
      "disabled",
    ]);
    await client.until(() => client.closed?.code === RunnerCloseCode.unauthorized);
  });

  it("closes the connection with 4401, disables its accounts and refuses its key", async () => {
    const server = await start();
    const { runnerId, keys, accessToken, client } = await online(server);
    const response = await fetch(`${server.url}/v1/runners/${runnerId}/revoke`, {
      method: "POST",
      headers: authHeaders(accessToken),
    });
    expect(response.status).toBe(200);
    expect(Runner.parse(await response.json()).state).toBe("offline");
    await client.until(() => client.closed !== undefined);
    expect(client.closed?.code).toBe(RunnerCloseCode.unauthorized);
    expect(await getRunners(server, accessToken)).toEqual([]);
    expect((await getAccounts(server, accessToken)).map((account) => account.state)).toEqual([
      "disabled",
    ]);
    expect(await connect(server, signedAnswer(runnerId, keys.privateKey)).settled()).toBe(
      RunnerCloseCode.unauthorized,
    );

    const unknown = await fetch(`${server.url}/v1/runners/${randomUUID()}/revoke`, {
      method: "POST",
      headers: authHeaders(accessToken),
    });
    expect(unknown.status).toBe(404);
  });
});

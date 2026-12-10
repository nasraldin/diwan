import { randomUUID } from "node:crypto";

import {
  ApiError,
  EventPage,
  ProviderAccountList,
  Run,
  RunEventPage,
  type RunEvent,
  RunList,
  type RunSpec,
  type RunnerMessage,
  type ServerMessage,
} from "@diwan/contracts";
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";

import { authHeaders } from "../../test/auth.js";
import {
  type Answer,
  ChannelClient,
  enrollTestRunner,
  hello,
  signedAnswer,
} from "../../test/runner.js";
import { type TestServer, startTestServer } from "../../test/server.js";

const servers: TestServer[] = [];
const clients: ChannelClient[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

async function until(predicate: () => Promise<boolean> | boolean, ms = 5_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await predicate())) {
    if (Date.now() > deadline) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

/** A server, the owner signed in, and one machine online with Claude Code signed in. */
async function setup(options: Parameters<typeof startTestServer>[0] = {}) {
  const server = await startTestServer(options);
  servers.push(server);
  const enrolled = await enrollTestRunner(server);
  const answer: Answer = signedAnswer(enrolled.runnerId, enrolled.keys.privateKey);
  const client = new ChannelClient(server.url, answer);
  clients.push(client);
  expect(await client.settled()).toBe("welcome");
  client.send(hello());
  const token = enrolled.accessToken;
  const call = (path: string, init: RequestInit = {}) =>
    fetch(`${server.url}${path}`, {
      ...init,
      headers: {
        ...authHeaders(token),
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      },
    });
  let accountId = "";
  await until(async () => {
    const accounts = ProviderAccountList.parse(
      await (await call("/v1/provider-accounts")).json(),
    ).accounts;
    accountId = accounts.find((account) => account.runnerId === enrolled.runnerId)?.id ?? "";
    return accountId !== "";
  });
  const start = (body: Record<string, unknown> = {}) =>
    call("/v1/runs", {
      method: "POST",
      body: JSON.stringify({
        runnerId: enrolled.runnerId,
        providerAccountId: accountId,
        folder: "/Users/layla/Projects/Ajrly",
        title: "Refund rules for partial cancellations",
        prompt: "Add the refund rules for partial cancellations.",
        ...body,
      }),
    });
  const getRun = async (id: string) => Run.parse(await (await call(`/v1/runs/${id}`)).json());
  /** The machine connects again (a restarted runner) and says it still has `activeRuns`. */
  const reconnect = async (activeRuns: string[]) => {
    const again = new ChannelClient(server.url, answer);
    clients.push(again);
    expect(await again.settled()).toBe("welcome");
    again.send({ ...hello(), activeRuns } as RunnerMessage);
    return again;
  };
  return {
    server,
    client,
    call,
    start,
    getRun,
    reconnect,
    token,
    runnerId: enrolled.runnerId,
    accountId,
  };
}

const starts = (client: ChannelClient) =>
  client.messages.flatMap((message: ServerMessage) =>
    message.kind === "run.start" ? [message.spec] : [],
  );

async function checkEventLogWhileRunLocked<T>(
  context: Awaited<ReturnType<typeof setup>>,
  runId: string,
  start: () => T,
): Promise<T> {
  const locker = new pg.Client({ connectionString: context.server.database.url });
  await locker.connect();
  let pending: T;
  try {
    await locker.query("BEGIN");
    await locker.query("SELECT id FROM runs WHERE id = $1 FOR UPDATE", [runId]);
    const lockedBy = await locker.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
    const pid = lockedBy.rows[0]?.pid;
    expect(pid).toBeDefined();
    pending = start();
    await until(async () => {
      await locker.query("SELECT pg_stat_clear_snapshot()");
      const waiting = await locker.query(
        "SELECT 1 FROM pg_stat_activity WHERE $1::int = ANY(pg_blocking_pids(pid))",
        [pid],
      );
      return waiting.rowCount === 1;
    });
    await locker.query("SELECT 1 FROM event_log_head FOR UPDATE NOWAIT");
  } finally {
    try {
      await locker.query("ROLLBACK");
    } finally {
      await locker.end();
    }
  }
  return pending;
}

let at = Date.parse("2026-11-09T10:00:00Z");
const event = (runId: string, seq: number, type: RunEvent["type"], payload: unknown): RunEvent =>
  ({ runId, seq, at: new Date((at += 1000)).toISOString(), type, payload }) as RunEvent;

describe("runs on a local folder (DIW-113)", () => {
  it("starts a run on the machine, keeps its row from its events and publishes run.updated", async () => {
    const { server, client, call, start, getRun, runnerId } = await setup();
    const response = await start();
    expect(response.status).toBe(201);
    const run = Run.parse(await response.json());
    expect(run).toMatchObject({
      runnerId,
      adapter: "claude-code",
      taskKey: "RUN-1",
      title: "Refund rules for partial cancellations",
      branch: "diwan/RUN-1-refund-rules-for-partial-cancellations",
      folder: "/Users/layla/Projects/Ajrly",
      workItemId: null,
      profileId: null,
      state: "starting",
    });
    const [spec] = starts(client);
    expect(spec).toMatchObject<Partial<RunSpec>>({
      runId: run.id,
      adapter: "claude-code",
      folder: "/Users/layla/Projects/Ajrly",
      workspace: "local",
      project: "ajrly",
      taskKey: "RUN-1",
      slug: "refund-rules-for-partial-cancellations",
      baseBranch: "HEAD",
      prompt: "Add the refund rules for partial cancellations.",
    });

    const usage = {
      inputTokens: 100,
      outputTokens: 40,
      cacheTokens: 0,
      costUsd: 0.12,
      exact: true,
    };
    client.send({
      kind: "run.events",
      runId: run.id,
      events: [
        event(run.id, 0, "started", { adapter: "claude-code", adapterVersion: "2.0.0" }),
        event(run.id, 1, "activity", { summary: "Writing tests for refund rules" }),
        event(run.id, 2, "usage", usage),
        event(run.id, 3, "usage", { ...usage, costUsd: 0.3 }),
        event(run.id, 4, "checkpoint", { sha: "a3f9c21" }),
      ],
    });
    await until(async () => (await getRun(run.id)).checkpointSha === "a3f9c21");
    expect(await getRun(run.id)).toMatchObject({
      state: "running",
      activity: "Writing tests for refund rules",
      usage: { inputTokens: 200, outputTokens: 80, costUsd: 0.42, exact: true },
    });
    expect(RunList.parse(await (await call("/v1/runs")).json()).runs.map((r) => r.id)).toEqual([
      run.id,
    ]);

    // A replay changes nothing; the finish ends the run.
    client.send({
      kind: "run.events",
      runId: run.id,
      events: [
        event(run.id, 3, "usage", usage),
        event(run.id, 5, "finished", { outcome: "succeeded" }),
      ],
    });
    await until(async () => (await getRun(run.id)).state === "succeeded");
    const ended = await getRun(run.id);
    expect(ended.usage.costUsd).toBe(0.42);
    expect(ended.endedAt).not.toBeNull();
    expect(ended.durationMs).toBeGreaterThan(0);
    expect(RunList.parse(await (await call("/v1/runs")).json()).runs).toEqual([]);
    expect(
      RunList.parse(await (await call("/v1/runs?scope=recent")).json()).runs.map((r) => r.id),
    ).toEqual([run.id]);

    const timeline = RunEventPage.parse(await (await call(`/v1/runs/${run.id}/events`)).json());
    expect(timeline.events.map((each) => each.seq)).toEqual([0, 1, 2, 3, 4, 5]);
    const later = RunEventPage.parse(
      await (await call(`/v1/runs/${run.id}/events?after=4`)).json(),
    );
    expect(later.events.map((each) => each.type)).toEqual(["finished"]);

    const updates = EventPage.parse((await server.eventLog.list(0, 500)) as unknown).events.flatMap(
      (each) => (each.type === "run.updated" ? [each.payload.state] : []),
    );
    // One update per stored batch: created, the first batch, then the finish.
    expect(updates).toEqual(["starting", "running", "succeeded"]);
  });

  it("needs a signed-in owner and an agent account on that machine", async () => {
    const { server, start, runnerId } = await setup();
    const anonymous = await fetch(`${server.url}/v1/runs`);
    expect(anonymous.status).toBe(401);
    expect((await start({ runnerId: randomUUID() })).status).toBe(404);
    expect((await start({ providerAccountId: randomUUID() })).status).toBe(404);
    const relative = await start({ folder: "Projects/Ajrly" });
    expect(relative.status).toBe(400);
    expect(ApiError.parse(await relative.json()).issues).toContainEqual({
      path: ["body", "folder"],
      message: "validation.absolutePath",
    });
    expect(runnerId).toBeTruthy();
  });

  it("reports a machine's refusal with its reason and fails the run; an offline machine is 502", async () => {
    const { client, call, start, getRun } = await setup();
    client.onCommand = (message) =>
      message.kind === "run.start"
        ? {
            kind: "command.result",
            commandId: message.commandId,
            error: { code: "worktree_failed", message: "not a git repository" },
          }
        : undefined;
    const refused = await start();
    expect(refused.status).toBe(409);
    expect(ApiError.parse(await refused.json())).toMatchObject({
      code: "run_refused",
      issues: [
        { path: ["runner", "worktree_failed"], message: "validation.runRefusedWorktreeFailed" },
      ],
    });
    const [failed] = RunList.parse(await (await call("/v1/runs?scope=recent")).json()).runs;
    expect((await getRun(failed?.id ?? "")).state).toBe("failed");

    // Retry: a failed run continues from its checkpoint in a new run on the same branch.
    client.onCommand = (message) =>
      "commandId" in message
        ? { kind: "command.result", commandId: message.commandId, error: null }
        : undefined;
    const retried = await call(`/v1/runs/${failed?.id ?? ""}/resume`, { method: "POST" });
    expect(retried.status).toBe(201);
    expect(Run.parse(await retried.json())).toMatchObject({
      handoffFrom: failed?.id,
      branch: failed?.branch,
    });
    expect((await getRun(failed?.id ?? "")).state).toBe("handed_off");

    await client.close();
    const offline = await start();
    expect(offline.status).toBe(502);
    expect(ApiError.parse(await offline.json()).code).toBe("runner_unavailable");
  });

  it("pauses, resumes on the same branch from the handoff, and stops", async () => {
    const { client, call, start, getRun } = await setup();
    const run = Run.parse(await (await start()).json());
    client.send({
      kind: "run.events",
      runId: run.id,
      events: [event(run.id, 0, "started", { adapter: "claude-code", adapterVersion: "2" })],
    });
    await until(async () => (await getRun(run.id)).state === "running");

    const paused = await call(`/v1/runs/${run.id}/pause`, { method: "POST" });
    expect(paused.status).toBe(200);
    expect(Run.parse(await paused.json()).state).toBe("paused");
    expect(client.messages.some((m) => m.kind === "run.pause" && m.runId === run.id)).toBe(true);
    // The agent's last words after the pause don't undo it.
    client.send({
      kind: "run.events",
      runId: run.id,
      events: [event(run.id, 1, "activity", { summary: "Stopped after a checkpoint" })],
    });
    await until(async () => (await getRun(run.id)).activity === "Stopped after a checkpoint");
    expect((await getRun(run.id)).state).toBe("paused");
    const again = await call(`/v1/runs/${run.id}/pause`, { method: "POST" });
    expect(again.status).toBe(409);
    expect(ApiError.parse(await again.json()).code).toBe("run_already_paused");

    // R2: no continuation until the machine has sent the run's last event (its checkpoint).
    const early = await call(`/v1/runs/${run.id}/resume`, { method: "POST" });
    expect(early.status).toBe(409);
    expect(ApiError.parse(await early.json()).code).toBe("run_still_stopping");
    client.send({
      kind: "run.events",
      runId: run.id,
      events: [
        event(run.id, 2, "checkpoint", { sha: "b4e0d12" }),
        event(run.id, 3, "paused", { reason: "requested" }),
      ],
    });
    await until(async () => (await getRun(run.id)).checkpointSha === "b4e0d12");
    expect((await getRun(run.id)).pauseReason).toBe("requested");

    const resumed = await call(`/v1/runs/${run.id}/resume`, { method: "POST" });
    expect(resumed.status).toBe(201);
    const next = Run.parse(await resumed.json());
    expect(next).toMatchObject({
      handoffFrom: run.id,
      taskKey: run.taskKey,
      branch: run.branch,
      state: "starting",
    });
    expect((await getRun(run.id)).state).toBe("handed_off");
    const continued = starts(client).find((spec) => spec.runId === next.id);
    expect(continued).toMatchObject({
      slug: "refund-rules-for-partial-cancellations",
      newBranch: false,
    });
    expect(continued?.prompt).toContain("continues a paused run");

    const stopped = await call(`/v1/runs/${next.id}/stop`, { method: "POST" });
    expect(stopped.status).toBe(200);
    expect(client.messages.some((m) => m.kind === "run.stop" && m.runId === next.id)).toBe(true);
    client.send({
      kind: "run.events",
      runId: next.id,
      events: [event(next.id, 0, "finished", { outcome: "cancelled" })],
    });
    await until(async () => (await getRun(next.id)).state === "cancelled");
    expect((await call(`/v1/runs/${next.id}/stop`, { method: "POST" })).status).toBe(409);
  });

  it("stops a paused run without its machine, and keeps a paused run paused when resuming fails", async () => {
    const { client, call, start, getRun } = await setup();
    const run = Run.parse(await (await start()).json());
    await call(`/v1/runs/${run.id}/pause`, { method: "POST" });
    client.send({
      kind: "run.events",
      runId: run.id,
      events: [event(run.id, 0, "paused", { reason: "requested" })],
    });
    await until(async () => {
      const response = await call(`/v1/runs/${run.id}/events`);
      return RunEventPage.parse(await response.json()).events.length === 1;
    });
    client.onCommand = (message) =>
      message.kind === "run.start"
        ? {
            kind: "command.result",
            commandId: message.commandId,
            error: { code: "at_capacity", message: "busy" },
          }
        : "commandId" in message
          ? { kind: "command.result", commandId: message.commandId, error: null }
          : undefined;
    expect((await call(`/v1/runs/${run.id}/resume`, { method: "POST" })).status).toBe(409);
    expect((await getRun(run.id)).state).toBe("paused");

    const before = client.messages.length;
    const stopped = await call(`/v1/runs/${run.id}/stop`, { method: "POST" });
    expect(Run.parse(await stopped.json()).state).toBe("cancelled");
    expect(client.messages.slice(before).some((m) => m.kind === "run.stop")).toBe(false);
  });

  it("asks the machine for a new branch, and words a retry differently from a resume (R9)", async () => {
    const { client, call, start } = await setup();
    const run = Run.parse(await (await start()).json());
    expect(starts(client).find((spec) => spec.runId === run.id)?.newBranch).toBe(true);
    client.send({
      kind: "run.events",
      runId: run.id,
      events: [event(run.id, 0, "finished", { outcome: "failed" })],
    });
    await until(async () => {
      const response = await call(`/v1/runs/${run.id}`);
      return Run.parse(await response.json()).state === "failed";
    });
    const retried = Run.parse(
      await (await call(`/v1/runs/${run.id}/resume`, { method: "POST" })).json(),
    );
    const spec = starts(client).find((each) => each.runId === retried.id);
    expect(spec?.newBranch).toBe(false);
    expect(spec?.prompt).toContain("retries a run that failed");
  });
});

describe("runs whose machine is gone (DIW-113 R1)", () => {
  const running = async (context: Awaited<ReturnType<typeof setup>>) => {
    const run = Run.parse(await (await context.start()).json());
    context.client.send({
      kind: "run.events",
      runId: run.id,
      events: [event(run.id, 0, "started", { adapter: "claude-code", adapterVersion: "2" })],
    });
    await until(async () => (await context.getRun(run.id)).state === "running");
    return run;
  };

  it("pauses a run its machine paused by itself (runner shut down), resumable at once", async () => {
    const context = await setup();
    const run = await running(context);
    context.client.send({
      kind: "run.events",
      runId: run.id,
      events: [
        event(run.id, 1, "checkpoint", { sha: "c0ffee1" }),
        event(run.id, 2, "paused", { reason: "runner_stopping" }),
      ],
    });
    await until(async () => (await context.getRun(run.id)).state === "paused");
    expect((await context.getRun(run.id)).pauseReason).toBe("runner_stopping");
    const resumed = await context.call(`/v1/runs/${run.id}/resume`, { method: "POST" });
    expect(resumed.status).toBe(201);
  });

  it("pauses the runs a machine comes back without (restarted or reset), with the reason", async () => {
    const context = await setup();
    const lost = await running(context);
    const kept = await running(context);
    // The owner paused this one; the machine went away before it sent its last event.
    await context.call(`/v1/runs/${kept.id}/pause`, { method: "POST" });
    await context.client.close();
    await context.reconnect([]);
    await until(async () => (await context.getRun(lost.id)).state === "paused");
    expect(await context.getRun(lost.id)).toMatchObject({
      state: "paused",
      pauseReason: "machine_lost",
    });
    expect((await context.getRun(kept.id)).pauseReason).toBe("requested");
    // Both can be continued: the machine holds nothing of them.
    expect((await context.call(`/v1/runs/${lost.id}/resume`, { method: "POST" })).status).toBe(201);
    expect((await context.call(`/v1/runs/${kept.id}/resume`, { method: "POST" })).status).toBe(201);
  });

  it("keeps a run the machine still has, and lets its replayed events speak", async () => {
    const context = await setup();
    const run = await running(context);
    await context.client.close();
    const again = await context.reconnect([run.id]);
    again.send({
      kind: "run.events",
      runId: run.id,
      events: [event(run.id, 1, "activity", { summary: "Still at it" })],
    });
    await until(async () => (await context.getRun(run.id)).activity === "Still at it");
    expect((await context.getRun(run.id)).state).toBe("running");
  });

  it("stops a run whose machine is offline here, and stops it there when the machine is back", async () => {
    const context = await setup();
    const run = await running(context);
    await context.client.close();
    const stopped = await context.call(`/v1/runs/${run.id}/stop`, { method: "POST" });
    expect(stopped.status).toBe(200);
    expect(Run.parse(await stopped.json()).state).toBe("cancelled");
    const again = await context.reconnect([run.id]);
    await again.until(() =>
      again.messages.some((m) => m.kind === "run.stop" && m.runId === run.id),
    );
    // Its late finish doesn't change how it ended.
    again.send({
      kind: "run.events",
      runId: run.id,
      events: [event(run.id, 1, "finished", { outcome: "failed" })],
    });
    await again.until(() => again.messages.some((m) => m.kind === "run.ack" && m.runId === run.id));
    expect((await context.getRun(run.id)).state).toBe("cancelled");
  });

  it("stops and pauses a run the machine answers it doesn't have", async () => {
    const context = await setup();
    const unknown = (message: ServerMessage) =>
      "commandId" in message && (message.kind === "run.stop" || message.kind === "run.pause")
        ? ({
            kind: "command.result",
            commandId: message.commandId,
            error: { code: "unknown_run", message: "no such run" },
          } as RunnerMessage)
        : "commandId" in message
          ? ({ kind: "command.result", commandId: message.commandId, error: null } as RunnerMessage)
          : undefined;
    const first = await running(context);
    const second = await running(context);
    context.client.onCommand = unknown;
    const paused = await context.call(`/v1/runs/${first.id}/pause`, { method: "POST" });
    expect(paused.status).toBe(200);
    expect(Run.parse(await paused.json())).toMatchObject({
      state: "paused",
      pauseReason: "machine_lost",
    });
    const stopped = await context.call(`/v1/runs/${second.id}/stop`, { method: "POST" });
    expect(stopped.status).toBe(200);
    expect(Run.parse(await stopped.json()).state).toBe("cancelled");
  });

  it("pauses a revoked machine's runs, and stops them here", async () => {
    const context = await setup();
    const run = await running(context);
    const revoked = await context.call(`/v1/runners/${context.runnerId}/revoke`, {
      method: "POST",
    });
    expect(revoked.status).toBeLessThan(300);
    expect(await context.getRun(run.id)).toMatchObject({
      state: "paused",
      pauseReason: "machine_revoked",
    });
    const stopped = await context.call(`/v1/runs/${run.id}/stop`, { method: "POST" });
    expect(Run.parse(await stopped.json()).state).toBe("cancelled");
  });

  it("leaves the event log writable while revocation waits to settle its runs", async () => {
    const context = await setup();
    const first = await running(context);
    const second = await running(context);
    const revoked = await checkEventLogWhileRunLocked(context, first.id, () =>
      context.call(`/v1/runners/${context.runnerId}/revoke`, { method: "POST" }),
    );
    expect(revoked.status).toBe(200);
    const events = (await context.server.eventLog.list(0, 500)).events;
    const paused = events.flatMap((item) =>
      item.type === "run.updated" && item.payload.pauseReason === "machine_revoked"
        ? [item.payload.id]
        : [],
    );
    expect(paused).toEqual([first.id, second.id]);
  });

  it("leaves the event log writable while an event batch waits to update the run", async () => {
    const context = await setup();
    const run = await running(context);
    const cursor = await context.server.eventLog.head();
    const activity = "Reconciled the outstanding invoices";
    await checkEventLogWhileRunLocked(context, run.id, () => {
      context.client.send({
        kind: "run.events",
        runId: run.id,
        events: [event(run.id, 1, "activity", { summary: activity })],
      });
    });
    await context.client.until(() =>
      context.client.messages.some(
        (message) => message.kind === "run.ack" && message.runId === run.id && message.seq === 1,
      ),
    );
    expect((await context.getRun(run.id)).activity).toBe(activity);
    const batch = await context.server.eventLog.list(cursor, 10);
    expect(batch.events.map(({ type }) => type)).toEqual(["run.event", "run.updated"]);
  });

  it("refuses with a code that says what is wrong (R6)", async () => {
    const context = await setup();
    const run = await running(context);
    const resume = await context.call(`/v1/runs/${run.id}/resume`, { method: "POST" });
    expect(resume.status).toBe(409);
    expect(ApiError.parse(await resume.json()).code).toBe("run_not_paused");
    context.client.send({
      kind: "run.events",
      runId: run.id,
      events: [event(run.id, 1, "finished", { outcome: "succeeded" })],
    });
    await until(async () => (await context.getRun(run.id)).state === "succeeded");
    for (const action of ["pause", "stop", "resume"]) {
      const response = await context.call(`/v1/runs/${run.id}/${action}`, { method: "POST" });
      expect(ApiError.parse(await response.json()).code).toBe("run_not_active");
    }
  });

  it("R10: a run paused at a provider limit is paused (rate_limited) and can be resumed", async () => {
    const context = await setup();
    const run = await running(context);
    context.client.send({
      kind: "run.events",
      runId: run.id,
      events: [
        event(run.id, 1, "rate_limited", { resetAt: "2026-11-09T14:00:00.000Z" }),
        event(run.id, 2, "checkpoint", { sha: "d00dfee" }),
        event(run.id, 3, "paused", { reason: "rate_limited" }),
      ],
    });
    await until(async () => (await context.getRun(run.id)).state === "paused");
    expect((await context.getRun(run.id)).pauseReason).toBe("rate_limited");
    const resumed = await context.call(`/v1/runs/${run.id}/resume`, { method: "POST" });
    expect(resumed.status).toBe(201);
  });

  it("R11: refuses to resume a run whose machine was removed, before creating anything", async () => {
    const context = await setup();
    const run = await running(context);
    await context.call(`/v1/runners/${context.runnerId}/revoke`, { method: "POST" });
    const resumed = await context.call(`/v1/runs/${run.id}/resume`, { method: "POST" });
    expect(resumed.status).toBe(409);
    expect(ApiError.parse(await resumed.json()).code).toBe("run_machine_removed");
    const recent = RunList.parse(await (await context.call("/v1/runs?scope=recent")).json());
    expect(recent.runs.map((each) => each.id)).toEqual([run.id]);
    expect((await context.getRun(run.id)).state).toBe("paused");
  });

  it("R12: a Stop that timed out reaches the still-connected machine at its next heartbeat", async () => {
    const context = await setup({ runnerHub: { commandTimeoutMs: 300 } });
    const run = await running(context);
    // A slow machine: it never answers the stop.
    context.client.onCommand = (message) =>
      message.kind === "run.stop"
        ? undefined
        : "commandId" in message
          ? { kind: "command.result", commandId: message.commandId, error: null }
          : undefined;
    const stopped = await context.call(`/v1/runs/${run.id}/stop`, { method: "POST" });
    expect(Run.parse(await stopped.json()).state).toBe("cancelled");
    const stops = () =>
      context.client.messages.filter((m) => m.kind === "run.stop" && m.runId === run.id).length;
    expect(stops()).toBe(1);
    context.client.send({ kind: "heartbeat", activeRuns: [run.id] });
    await context.client.until(() => stops() === 2);
    // Once per connection, not on every heartbeat.
    context.client.send({ kind: "heartbeat", activeRuns: [run.id] });
    await context.client.until(
      () => context.client.messages.filter((m) => m.kind === "heartbeat.ack").length >= 2,
    );
    expect(stops()).toBe(2);
  });

  it("R13: a crashed runner's replayed question or limit doesn't undo a pause", async () => {
    const context = await setup();
    const run = await running(context);
    await context.call(`/v1/runs/${run.id}/pause`, { method: "POST" });
    context.client.send({
      kind: "run.events",
      runId: run.id,
      events: [
        event(run.id, 1, "question", { questionId: randomUUID(), text: "Soft delete?" }),
        event(run.id, 2, "rate_limited", { resetAt: null }),
      ],
    });
    await until(async () => {
      const page = RunEventPage.parse(
        await (await context.call(`/v1/runs/${run.id}/events`)).json(),
      );
      return page.events.length === 3;
    });
    expect(await context.getRun(run.id)).toMatchObject({
      state: "paused",
      pauseReason: "requested",
    });
  });
});

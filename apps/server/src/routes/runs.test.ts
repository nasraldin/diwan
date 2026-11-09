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
  type ServerMessage,
} from "@diwan/contracts";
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
async function setup() {
  const server = await startTestServer();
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
  return { server, client, call, start, getRun, runnerId: enrolled.runnerId, accountId };
}

const starts = (client: ChannelClient) =>
  client.messages.flatMap((message: ServerMessage) =>
    message.kind === "run.start" ? [message.spec] : [],
  );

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
    expect((await call(`/v1/runs/${run.id}/pause`, { method: "POST" })).status).toBe(409);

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
    expect(continued).toMatchObject({ slug: "refund-rules-for-partial-cancellations" });
    expect(continued?.prompt).toContain("HANDOFF.md");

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
});

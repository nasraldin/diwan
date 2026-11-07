import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";

import { StreamClient, type TestServer, startTestServer } from "../../test/server.js";
import { notification, runActivity } from "../../test/samples.js";

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

afterAll(async () => {
  await server.stop();
});

describe("GET /v1/events/stream (WebSocket)", () => {
  it("replays the log, says caught_up, then streams new events live", async () => {
    const before = await server.eventLog.head();
    const written = await server.eventLog.append([notification("one"), notification("two")]);
    const client = new StreamClient(server.url, `?after=${String(before)}`);

    await client.until(() => client.frames.some((frame) => frame.kind === "caught_up"));
    expect(client.frames).toEqual([
      { kind: "event", event: written[0] },
      { kind: "event", event: written[1] },
      { kind: "caught_up", lastSeq: written[1]?.seq },
    ]);

    const [live] = await server.eventLog.append(
      runActivity(1, "Writing tests for refund rules", crypto.randomUUID()),
    );
    await client.until(() => client.frames.length === 4);
    expect(client.frames[3]).toEqual({ kind: "event", event: live });
    await client.close();
  });

  it("delivers every event in seq order to several clients during a burst", async () => {
    const before = await server.eventLog.head();
    const clients = [
      new StreamClient(server.url, `?after=${String(before)}`),
      new StreamClient(server.url, `?after=${String(before)}`),
    ];
    await Promise.all(clients.map((client) => client.until(() => client.frames.length > 0)));

    // Concurrent writers, as from the server and Temporal workers at once.
    await Promise.all(
      Array.from({ length: 30 }, (_unused, index) =>
        server.eventLog.append([notification(`burst ${String(index)}`)]),
      ),
    );
    const expected = Array.from({ length: 30 }, (_unused, index) => before + 1 + index);
    for (const client of clients) {
      await client.until(() => client.seqs().length === 30);
      expect(client.seqs()).toEqual(expected);
      await client.close();
    }
  });

  it("resumes after a disconnect from the last seq received, without repeats or gaps", async () => {
    const before = await server.eventLog.head();
    const first = new StreamClient(server.url, `?after=${String(before)}`);
    await server.eventLog.append([notification("a"), notification("b")]);
    await first.until(() => first.seqs().length === 2);
    const last = first.seqs().at(-1) ?? 0;
    await first.close();

    await server.eventLog.append([notification("c")]); // written while away
    const second = new StreamClient(server.url, `?after=${String(last)}`);
    await second.until(() => second.frames.some((frame) => frame.kind === "caught_up"));
    expect(second.seqs()).toEqual([last + 1]);
    await second.close();
  });

  it("starts from the beginning when after is left out", async () => {
    const client = new StreamClient(server.url);
    await client.until(() => client.frames.some((frame) => frame.kind === "caught_up"));
    expect(client.seqs()[0]).toBe(1);
    await client.close();
  });

  it.each([
    ["-4", "validation.issue.too_small"],
    ["x", "validation.issue.invalid_type"],
  ])("refuses after=%s before upgrading, with a 400 ApiError", async (after, message) => {
    const socket = new WebSocket(
      `${server.url.replace(/^http/, "ws")}/v1/events/stream?after=${after}`,
    );
    socket.on("error", () => undefined);
    const { status, body } = await new Promise<{ status: number; body: unknown }>((resolve) => {
      socket.on("unexpected-response", (_request, response) => {
        let text = "";
        response.on("data", (chunk: Buffer) => (text += chunk.toString("utf8")));
        response.on("end", () => {
          resolve({ status: response.statusCode ?? 0, body: JSON.parse(text) });
        });
      });
    });
    expect(status).toBe(400);
    expect(body).toEqual({ code: "bad_request", issues: [{ path: ["query", "after"], message }] });
  });
});

describe("GET /v1/events", () => {
  it("pages the same log over HTTP", async () => {
    const before = await server.eventLog.head();
    const written = await server.eventLog.append([
      notification("p1"),
      notification("p2"),
      notification("p3"),
    ]);
    const response = await fetch(`${server.url}/v1/events?after=${String(before)}&limit=2`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      events: written.slice(0, 2),
      lastSeq: before + 2,
      hasMore: true,
    });
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { WebSocket } from "ws";

import { StreamCloseCode } from "@diwan/contracts";

import { authHeaders, signUpOwner } from "../../test/auth.js";
import { createTestClock } from "../../test/clock.js";
import { StreamClient, type TestServer, startTestServer } from "../../test/server.js";
import { notification, runActivity } from "../../test/samples.js";

let server: TestServer;
let headers: Record<string, string>;

beforeAll(async () => {
  server = await startTestServer();
  headers = authHeaders((await signUpOwner(server)).tokens.accessToken);
});

afterAll(async () => {
  await server.stop();
});

describe("GET /v1/events/stream (WebSocket)", () => {
  it("replays the log, says caught_up, then streams new events live", async () => {
    const before = await server.eventLog.head();
    const written = await server.eventLog.append([notification("one"), notification("two")]);
    const client = new StreamClient(server.url, `?after=${String(before)}`, { headers });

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
      new StreamClient(server.url, `?after=${String(before)}`, { headers }),
      new StreamClient(server.url, `?after=${String(before)}`, { headers }),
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
    const first = new StreamClient(server.url, `?after=${String(before)}`, { headers });
    await server.eventLog.append([notification("a"), notification("b")]);
    await first.until(() => first.seqs().length === 2);
    const last = first.seqs().at(-1) ?? 0;
    await first.close();

    await server.eventLog.append([notification("c")]); // written while away
    const second = new StreamClient(server.url, `?after=${String(last)}`, { headers });
    await second.until(() => second.frames.some((frame) => frame.kind === "caught_up"));
    expect(second.seqs()).toEqual([last + 1]);
    await second.close();
  });

  it("replays multiple pages in order before marking a new subscriber caught up", async () => {
    const before = await server.eventLog.head();
    const written = await server.eventLog.append(
      Array.from({ length: 1_001 }, (_, index) =>
        notification(`Pending update ${String(index + 1)}`),
      ),
    );
    const client = new StreamClient(server.url, `?after=${String(before)}`, { headers });
    try {
      await client.until(() => client.frames.some((frame) => frame.kind === "caught_up"));
      expect(client.seqs()).toEqual(written.map((event) => event.seq));
      expect(client.frames.at(-1)).toEqual({ kind: "caught_up", lastSeq: before + written.length });
      const [newEvent] = await server.eventLog.append(notification("Live update after replay"));
      await client.until(() => client.frames.length === written.length + 2);
      expect(client.frames.at(-1)).toEqual({ kind: "event", event: newEvent });
    } finally {
      await client.close();
    }
  });

  it("interrupts replay at invalid stored data without delivering later events", async () => {
    const own = await startTestServer();
    try {
      const liveHeaders = authHeaders((await signUpOwner(own)).tokens.accessToken);
      const before = await own.eventLog.head();
      const valid = await own.eventLog.append(
        Array.from({ length: 500 }, () => notification("Previously stored update")),
      );
      const last = valid.at(-1);
      if (last === undefined) throw new Error("Expected a full page of events");
      const admin = new pg.Client({ connectionString: own.database.url });
      await admin.connect();
      try {
        await admin.query(
          "INSERT INTO events (seq, type, payload) VALUES ($1, 'task.updated', '{}'), ($2, $3, $4)",
          [last.seq + 1, last.seq + 2, last.type, JSON.stringify(last.payload)],
        );
      } finally {
        await admin.end();
      }
      const client = new StreamClient(own.url, `?after=${String(before)}`, {
        headers: liveHeaders,
      });
      await client.until(() => client.closed !== undefined);
      expect(client.closed?.code).toBe(1011);
      expect(client.seqs()).toEqual(valid.map((event) => event.seq));
      expect(client.frames.some((frame) => frame.kind === "caught_up")).toBe(false);

      const resumed = new StreamClient(own.url, `?after=${String(last.seq)}`, {
        headers: liveHeaders,
      });
      await resumed.until(() => resumed.closed !== undefined);
      expect(resumed.closed?.code).toBe(1011);
      expect(resumed.frames).toEqual([]);
    } finally {
      await own.stop();
    }
  });

  it("starts from the beginning when after is left out", async () => {
    const client = new StreamClient(server.url, "", { headers });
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
      { headers },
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
    expect(body).toEqual({
      code: "bad_request",
      issues: [{ path: ["query", "after"], message }],
      retryAfterSeconds: null,
    });
  });
});

describe("cursor past the end of the log (restored or reset database)", () => {
  it("is refused before the upgrade with 409 cursor_ahead", async () => {
    const ahead = (await server.eventLog.head()) + 1000;
    const socket = new WebSocket(
      `${server.url.replace(/^http/, "ws")}/v1/events/stream?after=${String(ahead)}`,
      { headers },
    );
    socket.on("error", () => undefined);
    const status = await new Promise<number>((resolve) => {
      socket.on("unexpected-response", (_request, response) => {
        resolve(response.statusCode ?? 0);
      });
    });
    expect(status).toBe(409);
  });

  it("is answered over HTTP with 409 cursor_ahead", async () => {
    const ahead = (await server.eventLog.head()) + 1000;
    const response = await fetch(`${server.url}/v1/events?after=${String(ahead)}`, { headers });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      code: "cursor_ahead",
      issues: [],
      retryAfterSeconds: null,
    });
  });
});

describe("live delivery when the listener connection drops", () => {
  it("reconnects and still delivers what was written meanwhile", async () => {
    const client = new StreamClient(server.url, `?after=${String(await server.eventLog.head())}`, {
      headers,
    });
    await client.until(() => client.frames.length === 1); // caught_up

    const admin = new pg.Client({ connectionString: server.database.url });
    await admin.connect();
    const killed = await admin.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = 'diwan-server-listener' AND datname = current_database()",
    );
    await admin.end();
    expect(killed.rowCount).toBe(1);

    const [written] = await server.eventLog.append(notification("while the listener was away"));
    await client.until(() => client.seqs().includes(written?.seq ?? -1), 10_000);
    await client.close();
  });
});

describe("GET /v1/events", () => {
  it("answers 500 internal, never a partial page, when a stored event breaks its contract", async () => {
    const fresh = await startTestServer();
    try {
      const freshHeaders = authHeaders((await signUpOwner(fresh)).tokens.accessToken);
      const admin = new pg.Client({ connectionString: fresh.database.url });
      await admin.connect();
      await admin.query(
        `INSERT INTO events (seq, type, payload) VALUES (1, 'task.updated', '{"id": "not-a-work-item"}')`,
      );
      await admin.end();
      const response = await fetch(`${fresh.url}/v1/events`, { headers: freshHeaders });
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        code: "internal",
        issues: [],
        retryAfterSeconds: null,
      });
    } finally {
      await fresh.stop();
    }
  });

  it("pages the same log over HTTP", async () => {
    const before = await server.eventLog.head();
    const written = await server.eventLog.append([
      notification("p1"),
      notification("p2"),
      notification("p3"),
    ]);
    const response = await fetch(`${server.url}/v1/events?after=${String(before)}&limit=2`, {
      headers,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      events: written.slice(0, 2),
      lastSeq: before + 2,
      hasMore: true,
    });
  });
});

describe("session checks on an open stream", () => {
  it("drops a client that stops answering pings and delivers the missed event after reconnect", async () => {
    const own = await startTestServer({ streamPingIntervalMs: 400 });
    try {
      const { tokens } = await signUpOwner(own);
      const liveHeaders = authHeaders(tokens.accessToken);
      const checkpoint = await own.eventLog.head();
      const cursor = `?after=${String(checkpoint)}`;
      const stalled = new StreamClient(own.url, cursor, { headers: liveHeaders, autoPong: false });
      const receiving = new StreamClient(own.url, cursor, { headers: liveHeaders });
      await Promise.all([
        stalled.until(() => stalled.frames.some((frame) => frame.kind === "caught_up")),
        receiving.until(() => receiving.frames.some((frame) => frame.kind === "caught_up")),
      ]);

      await stalled.until(() => stalled.closed !== undefined);
      expect(stalled.closed?.code).toBe(1006);
      expect(receiving.closed).toBeUndefined();

      const [written] = await own.eventLog.append(notification("While another client was away"));
      await receiving.until(() => receiving.seqs().length > 0);
      expect(receiving.seqs()).toEqual([written?.seq]);

      const reconnected = new StreamClient(own.url, cursor, { headers: liveHeaders });
      await reconnected.until(() => reconnected.frames.some((frame) => frame.kind === "caught_up"));
      expect(reconnected.seqs()).toEqual([written?.seq]);
    } finally {
      await own.stop();
    }
  });

  it("an open stream closes with 4423 once the session idles past its lock", async () => {
    const clock = createTestClock();
    const own = await startTestServer({ clock, streamPingIntervalMs: 50 });
    try {
      const { tokens } = await signUpOwner(own);
      const client = new StreamClient(own.url, "", { headers: authHeaders(tokens.accessToken) });
      await client.until(() => client.frames.some((frame) => frame.kind === "caught_up"));
      // Pings go by; the session is still fresh, so the stream stays open.
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(client.closed).toBeUndefined();

      clock.advance(31 * 60_000);
      await client.until(() => client.closed !== undefined);
      expect(client.closed?.code).toBe(StreamCloseCode.sessionLocked);
    } finally {
      await own.stop();
    }
  });

  it("an open stream closes with 4401 once the session expires", async () => {
    const clock = createTestClock();
    const own = await startTestServer({ clock, streamPingIntervalMs: 50 });
    try {
      const { tokens } = await signUpOwner(own);
      const client = new StreamClient(own.url, "", { headers: authHeaders(tokens.accessToken) });
      await client.until(() => client.frames.some((frame) => frame.kind === "caught_up"));
      clock.advance(31 * 24 * 60 * 60_000);
      await client.until(() => client.closed !== undefined);
      expect(client.closed?.code).toBe(StreamCloseCode.sessionEnded);
    } finally {
      await own.stop();
    }
  });

  it("an open stream closes with 4401 at the next ping once its device is revoked by any path", async () => {
    const own = await startTestServer({ streamPingIntervalMs: 50 });
    try {
      const { tokens, device } = await signUpOwner(own);
      const client = new StreamClient(own.url, "", { headers: authHeaders(tokens.accessToken) });
      await client.until(() => client.frames.some((frame) => frame.kind === "caught_up"));
      // Straight in SQL: no registry close, so only the ping recheck can find it.
      const admin = new pg.Client({ connectionString: own.database.url });
      await admin.connect();
      await admin.query("UPDATE devices SET revoked_at = now() WHERE id = $1", [device.id]);
      await admin.end();
      await client.until(() => client.closed !== undefined);
      expect(client.closed?.code).toBe(StreamCloseCode.sessionEnded);
    } finally {
      await own.stop();
    }
  });
});

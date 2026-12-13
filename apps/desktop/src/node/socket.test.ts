import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, Server } from "node:http";
import { type Duplex, Readable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm } from "node:fs/promises";

import type { DomainEvent } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import { EventStream } from "../main/event-stream.js";
import { localWebSocket, socketFetch } from "./socket.js";

const onUnix = process.platform !== "win32";

async function listen(path: string, server: Server): Promise<void> {
  await new Promise<void>((resolve) => {
    server.listen(path, resolve);
  });
}

function upgradeResponse(request: IncomingMessage): string {
  const key = request.headers["sec-websocket-key"];
  const accept = createHash("sha1")
    .update(`${String(key)}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
    .digest("base64");
  return `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: diwan\r\n\r\n`;
}

describe.skipIf(!onUnix)("socketFetch", () => {
  it("preserves Request bodies and returns an empty response for a successful mutation", async () => {
    const path = join(tmpdir(), `diwan-mutation-${String(process.pid)}.sock`);
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        res.setHeader(
          "x-received",
          [
            req.method,
            req.url,
            Buffer.concat(chunks).toString(),
            req.headers.origin ?? "local",
          ].join("|"),
        );
        res.writeHead(204).end();
      });
    });
    await listen(path, server);
    try {
      const fetchLocal = socketFetch(path);
      const request = new Request("http://localhost/v1/owner?q=1", {
        method: "PATCH",
        headers: { origin: "https://example.org" },
        body: new Blob(["value"]),
      });
      const response = await fetchLocal(request);
      expect(response.status).toBe(204);
      expect(response.body).toBeNull();
      expect(response.headers.get("x-received")).toBe("PATCH|/v1/owner?q=1|value|local");
      const reason = new Error("cancelled");
      await expect(fetchLocal(request.url, { signal: AbortSignal.abort(reason) })).rejects.toBe(
        reason,
      );
    } finally {
      server.close();
      await rm(path, { force: true });
    }
  });

  it("returns HEAD metadata without a body and aborts a request already received by the node", async () => {
    const path = join(tmpdir(), `diwan-active-request-${String(process.pid)}.sock`);
    const received = Promise.withResolvers<undefined>();
    const disconnected = Promise.withResolvers<undefined>();
    const server = createServer((req, res) => {
      if (req.method === "HEAD") {
        res.setHeader("etag", '"fixture"');
        res.end();
      } else {
        req.on("close", () => {
          disconnected.resolve(undefined);
        });
        received.resolve(undefined);
      }
    });
    await listen(path, server);
    try {
      const fetchLocal = socketFetch(path);
      const url = "http://localhost/v1/health";
      const head = await fetchLocal(url, { method: "HEAD" });
      expect(head.body).toBeNull();
      expect(head.headers.get("etag")).toBe('"fixture"');
      const controller = new AbortController();
      const request = fetchLocal(url, { signal: controller.signal });
      await received.promise;
      const reason = new Error("leaving local server");
      controller.abort(reason);
      await expect(request).rejects.toBe(reason);
      await disconnected.promise;
    } finally {
      server.closeAllConnections();
      server.close();
      await rm(path, { force: true });
    }
  });

  it("dials a unix socket and sends Host localhost", async () => {
    const path = join(tmpdir(), `diwan-socket-${String(process.pid)}.sock`);
    await rm(path, { force: true });
    const server = createServer((req, res) => {
      res.setHeader("content-type", "application/json");
      res.setHeader("set-cookie", ["locale=en", "theme=light"]);
      res.end(JSON.stringify({ path: req.url, host: req.headers.host }));
    });
    await listen(path, server);
    try {
      const response = await socketFetch(path)("http://127.0.0.1/v1/health");
      expect(response.status).toBe(200);
      expect(response.headers.getSetCookie()).toEqual(["locale=en", "theme=light"]);
      expect(await response.json()).toEqual({ path: "/v1/health", host: "localhost" });
    } finally {
      server.close();
      await rm(path, { force: true });
    }
  });
});

describe.skipIf(!onUnix)("localWebSocket", () => {
  it("delivers extended-length messages intact and reports the server close code", async () => {
    const path = join(tmpdir(), `diwan-ws-length-${String(process.pid)}.sock`);
    const server = createServer();
    const messages = ["a".repeat(400), "b".repeat(66000)];
    server.on("upgrade", (request, stream) => {
      stream.write(upgradeResponse(request));
      for (const message of messages) {
        const payload = Buffer.from(message);
        const header = Buffer.alloc(payload.length > 65535 ? 10 : 4);
        header[0] = 0x81;
        if (header.length === 10) {
          header[1] = 127;
          header.writeBigUInt64BE(BigInt(payload.length), 2);
        } else {
          header[1] = 126;
          header.writeUInt16BE(payload.length, 2);
        }
        stream.write(header);
        stream.write(payload);
      }
      stream.end(Buffer.from([0x88, 2, 0x11, 0x31])); // 4401, session ended.
    });
    await listen(path, server);
    try {
      const Socket = localWebSocket(path);
      const socket = new Socket("ws://localhost/v1/events/stream", "diwan");
      const received: string[] = [];
      socket.addEventListener("message", (event) => received.push(String(event.data)));
      const code = await new Promise<number>((resolve) => {
        socket.addEventListener(
          "close",
          (event) => {
            resolve(event.code);
          },
          { once: true },
        );
      });
      expect(code).toBe(4401);
      expect(received).toEqual(messages);
      socket.close();
    } finally {
      server.close();
      await rm(path, { force: true });
    }
  });

  it("assembles a message across socket reads and accepts a close with no status", async () => {
    const path = join(tmpdir(), `diwan-ws-chunks-${String(process.pid)}.sock`);
    const server = createServer();
    const text = "chunk".repeat(40);
    server.on("upgrade", (request, stream) => {
      stream.write(upgradeResponse(request));
      async function* chunks() {
        // The transport can split even the two-byte extended length field.
        yield Buffer.from([0x81, 126, 0]);
        await delay(15);
        yield Buffer.from([text.length]);
        yield Buffer.from(text.slice(0, 9));
        await delay(15);
        yield Buffer.from(text.slice(9));
        yield Buffer.from([0x88, 0]);
      }
      Readable.from(chunks()).pipe(stream);
    });
    await listen(path, server);
    try {
      const Socket = localWebSocket(path);
      const socket = new Socket("ws://localhost/v1/events/stream", "diwan");
      const messages: unknown[] = [];
      socket.addEventListener("message", (event) => messages.push(event.data));
      const close = await new Promise<CloseEvent>((resolve) => {
        socket.addEventListener("close", resolve, { once: true });
      });
      expect(messages).toEqual([text]);
      expect(close.code).toBe(1005);
    } finally {
      server.close();
      await rm(path, { force: true });
    }
  });

  it("reads a split upgrade and a large event before the peer disconnects", async () => {
    const path = join(tmpdir(), `diwan-ws-large-${String(process.pid)}.sock`);
    const server = createServer();
    const text = "x".repeat(65536);
    server.on("upgrade", (request, peer) => {
      async function* chunks() {
        const response = upgradeResponse(request);
        yield response.slice(0, -2);
        await delay(15);
        yield response.slice(-2);
        // An unsolicited pong is valid. It must never reach the event decoder.
        yield Buffer.from([0x8a, 0, 0x81]);
        await delay(15);
        const length = Buffer.alloc(8);
        length.writeBigUInt64BE(BigInt(text.length));
        yield Buffer.concat([Buffer.from([127]), length.subarray(0, 2)]);
        await delay(15);
        yield length.subarray(2);
        yield text;
      }
      Readable.from(chunks()).pipe(peer);
    });
    await listen(path, server);
    try {
      const Socket = localWebSocket(path);
      const socket = new Socket("ws://localhost/v1/events/stream", "diwan");
      const received: unknown[] = [];
      socket.addEventListener("message", (event) => received.push(event.data));
      const close = await new Promise<CloseEvent>((resolve) => {
        socket.addEventListener("close", resolve, { once: true });
      });
      expect(received).toEqual([text]);
      expect(close.code).toBe(1006);
    } finally {
      server.close();
      await rm(path, { force: true });
    }
  });

  it("reports an unavailable local node to the stream reconnect handler", async () => {
    const path = join(tmpdir(), `diwan-ws-absent-${String(process.pid)}.sock`);
    const Socket = localWebSocket(path);
    const socket = new Socket("ws://localhost/v1/events/stream");
    const close = await new Promise<CloseEvent>((resolve) => {
      socket.addEventListener("close", resolve, { once: true });
    });
    expect(close.code).toBe(1006);
  });

  it("reports an unsuccessful upgrade as an abnormal close", async () => {
    const path = join(tmpdir(), `diwan-ws-refused-${String(process.pid)}.sock`);
    const server = createServer();
    server.on("upgrade", (_request, stream) => stream.end("HTTP/1.1 401 Unauthorized\r\n\r\n"));
    await listen(path, server);
    try {
      const Socket = localWebSocket(path);
      const socket = new Socket("ws://localhost/v1/events/stream");
      const code = await new Promise<number>((resolve) => {
        socket.addEventListener(
          "close",
          (event) => {
            resolve(event.code);
          },
          { once: true },
        );
      });
      expect(code).toBe(1006);
    } finally {
      server.close();
      await rm(path, { force: true });
    }
  });
  it("receives a text frame and answers a ping", async () => {
    const path = join(tmpdir(), `diwan-ws-${String(process.pid)}.sock`);
    await rm(path, { force: true });
    const server = createServer();
    const pongs: Buffer[] = [];
    server.on("upgrade", (req, socket) => {
      socket.write(upgradeResponse(req));
      const text = Buffer.from('{"kind":"caught_up","lastSeq":1}');
      socket.write(Buffer.concat([Buffer.from([0x81, text.length]), text]));
      socket.write(Buffer.from([0x89, 2, 0x01, 0x02]));
      socket.on("data", (chunk: Buffer) => pongs.push(chunk));
    });
    await listen(path, server);
    try {
      const Socket = localWebSocket(path);
      const socket = new Socket("ws://127.0.0.1/v1/events/stream", [
        "diwan",
        "diwan.bearer.secret",
      ]);
      const message = await new Promise<string>((resolve, reject) => {
        socket.addEventListener("message", (event) => {
          resolve(String(event.data));
        });
        socket.addEventListener("close", () => {
          reject(new Error("closed before a frame"));
        });
      });
      expect(message).toBe('{"kind":"caught_up","lastSeq":1}');
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(Buffer.concat(pongs).readUInt8(0) & 0x0f).toBe(0xa);
      socket.close(1000);
    } finally {
      server.close();
      await rm(path, { force: true });
    }
  });
});

function textFrame(frame: object): Buffer {
  const payload = Buffer.from(JSON.stringify(frame));
  const header = Buffer.alloc(payload.length < 126 ? 2 : 4);
  header[0] = 0x81;
  if (header.length === 2) {
    header[1] = payload.length;
  } else {
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  }
  return Buffer.concat([header, payload]);
}

it("resumes the real event socket and forwards an owner update received during reconnect", async () => {
  const at = "2026-11-12T12:00:00.000Z";
  const owner: Extract<DomainEvent, { type: "owner.updated" }>["payload"] = {
    id: "00000000-0000-4000-8000-000000000001",
    fullName: "Test Owner",
    preferredName: "Test",
    email: "owner@example.com",
    passkeys: [],
    timezone: "Asia/Dubai",
    workingHours: { days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00" },
    updatePreference: "balanced",
    twoStepEnabled: false,
    createdAt: at,
  };
  const after: (string | null)[] = [];
  const peers = new Set<Duplex>();
  const server = createServer();
  server.on("upgrade", (request, peer) => {
    const cursor = new URL(request.url ?? "/", "http://127.0.0.1").searchParams.get("after");
    after.push(cursor);
    peers.add(peer);
    peer.once("close", () => peers.delete(peer));
    peer.write(upgradeResponse(request));
    if (after.length === 1) {
      peer.write(
        textFrame({
          kind: "event",
          event: {
            type: "owner.updated",
            seq: 4,
            at,
            payload: { ...owner, timezone: "UTC" },
          },
        }),
      );
      peer.write(textFrame({ kind: "caught_up", lastSeq: 5 }));
      peer.end(Buffer.from([0x88, 2, 0x03, 0xe8])); // 1000, normal closure.
    } else {
      peer.write(
        textFrame({ kind: "event", event: { type: "owner.updated", seq: 6, at, payload: owner } }),
      );
      peer.write(textFrame({ kind: "caught_up", lastSeq: 6 }));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("Expected a loopback port");
  const received: DomainEvent[] = [];
  const connections: boolean[] = [];
  const stream = new EventStream({
    session: {
      accessToken: () => Promise.resolve("test-token"),
      transportAllowed: () => Promise.resolve(true),
      ended: () => Promise.resolve(),
    },
    minBackoffMs: 10,
    maxBackoffMs: 20,
    onConnected: (connected) => connections.push(connected),
    onEvent: (event) => received.push(event),
  });
  stream.setServer(`http://127.0.0.1:${String(address.port)}`);
  stream.start();
  try {
    await expect.poll(() => connections).toEqual([true, false, true]);
    expect(after).toEqual(["0", "5"]);
    expect(received).toEqual([{ type: "owner.updated", seq: 6, at, payload: owner }]);
  } finally {
    stream.stop();
    for (const peer of peers) peer.destroy();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }
});

import { createServer } from "node:http";
import type { Server } from "node:http";

import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm } from "node:fs/promises";

import type { DomainEvent } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import { EventStream } from "@diwan/api-client/desktop";
import { socketFetch } from "./socket.js";

const onUnix = process.platform !== "win32";

async function listen(path: string, server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(path, () => {
      server.off("error", reject);
      resolve();
    });
  });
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

function frame(message: unknown) {
  const payload = Buffer.from(JSON.stringify(message));
  const header = Buffer.alloc(5);
  header.writeUInt32BE(payload.length, 1);
  return Buffer.concat([header, payload]);
}

it.skipIf(!onUnix)(
  "resumes Connect on wake over the real socket without losing or duplicating an update",
  async () => {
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
    const path = join(tmpdir(), `diwan-stream-${String(process.pid)}.sock`);
    const requests: unknown[] = [];
    const seen: number[] = [];
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        requests.push({
          path: req.url,
          auth: req.headers.authorization,
          body: JSON.parse(Buffer.concat(chunks).subarray(5).toString()) as unknown,
        });
        res.setHeader("Content-Type", "application/connect+json");
        const update = frame({ event: { type: "owner.updated", seq: 6, at, payload: owner } });
        if (requests.length === 1) res.write(frame({ caughtUp: { lastSeq: "5" } }));
        else {
          res.write(update);
          res.write(update);
          res.write(frame({ caughtUp: { lastSeq: "6" } }));
        }
      });
    });
    await listen(path, server);
    const stream = new EventStream({
      session: {
        accessToken: () => Promise.resolve("fixture"),
        transportAllowed: () => Promise.resolve(true),
        ended: () => Promise.resolve(),
      },
      onConnected: () => undefined,
      onEvent: (event) => seen.push(event.seq),
      cursor: { load: () => Promise.resolve(3), save: () => Promise.resolve() },
    });
    try {
      stream.setLocalFetch(socketFetch(path));
      stream.setServer("http://127.0.0.1");
      stream.start();
      await expect.poll(() => stream.status().connected).toBe(true);
      stream.suspend();
      expect(stream.status().connected).toBe(false);
      stream.resume();
      await expect.poll(() => stream.status().connected).toBe(true);
      expect(seen).toEqual([6]);
      expect(requests).toEqual(
        ["3", "5"].map((after) => ({
          path: "/app.events.v1.EventService/StreamEvents",
          auth: "Bearer fixture",
          body: { after },
        })),
      );
    } finally {
      stream.stop();
      server.closeAllConnections();
      server.close();
      await rm(path, { force: true });
    }
  },
);

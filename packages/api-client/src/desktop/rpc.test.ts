import { createServer } from "node:http";
import { gzipSync } from "node:zlib";
import {
  confirmDevice,
  getHealth,
  getAuthStatus,
  listDevices,
  listRunEvents,
  listRuns,
  startRun,
  getRun,
  createRunnerEnrollment,
  enrollRunner,
} from "@diwan/contracts";
import { describe, expect, it, vi } from "vitest";
import { callRpc, probeNode } from "./rpc.js";
import { nodeTransport } from "./transport.js";

const base = "https://node.example.org";
const id = "00000000-0000-4000-8000-000000000001";
const signal = () => AbortSignal.timeout(5000);

describe("desktop Connect transport", () => {
  it("accepts remote node replies without double decompression or following redirects", async () => {
    const server = createServer((req, res) => {
      res.setHeader("content-type", "application/json");
      if (req.url?.endsWith("/GetAuthStatus")) {
        res.writeHead(307, { location: "/unexpected" });
        res.end();
        return;
      }
      const body = JSON.stringify({
        status: "HEALTH_STATUS_OK",
        database: "DATABASE_STATE_UP",
        version: "1",
      });
      if (req.headers["accept-encoding"]?.includes("gzip")) {
        res.setHeader("content-encoding", "gzip");
        res.end(gzipSync(body));
      } else res.end(body);
    });
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("missing address");
      const url = "http://127.0.0.1:" + String(address.port);
      expect(await probeNode(url, getHealth, fetch, signal())).toEqual({
        status: 200,
        body: { status: "ok", database: "up", version: "1" },
      });
      expect((await probeNode(url, getAuthStatus, fetch, signal())).status).not.toBe(200);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
  it("keeps field paths and safe translation keys for locally rejected requests", async () => {
    const send = vi.fn(() => Promise.resolve(Response.json({})));
    const transport = nodeTransport(base, send);
    const body = {
      runnerId: id,
      providerAccountId: id,
      folder: "relative",
      title: "run",
      prompt: "work",
    };
    const refusal = (path: string[], message: string) => ({
      status: 400,
      body: { code: "bad_request", issues: [{ path, message }], retryAfterSeconds: null },
    });
    expect(await callRpc(transport, startRun, { body }, signal())).toEqual(
      refusal(["body", "folder"], "validation.absolutePath"),
    );
    expect(await callRpc(transport, getRun, { params: { runId: "bad" } }, signal())).toEqual(
      refusal(["params", "runId"], "validation.issue.invalid_format"),
    );
    expect(
      await callRpc(
        transport,
        listRunEvents,
        { params: { runId: id }, query: { limit: 0 } },
        signal(),
      ),
    ).toEqual(refusal(["query", "limit"], "validation.issue.too_small"));
    expect(send).not.toHaveBeenCalled();
  });
  it("validates parameters and never invokes registration or unknown methods", async () => {
    const send = vi.fn(() => Promise.resolve(Response.json({})));
    const transport = nodeTransport(base, send);
    expect((await callRpc(transport, getRun, { params: { runId: "bad" } }, signal())).status).toBe(
      400,
    );
    expect((await callRpc(transport, enrollRunner, {}, signal())).status).toBe(403);
    expect(send).not.toHaveBeenCalled();
  });
  it("uses generated run paths, request fields and page shapes", async () => {
    const sent: unknown[] = [];
    const transport = nodeTransport(base, (input, init) => {
      const url = input instanceof Request ? input.url : input.toString();
      sent.push({
        url,
        body: JSON.parse(typeof init?.body === "string" ? init.body : "") as unknown,
      });
      return Promise.resolve(
        Response.json(
          url.endsWith("/ListRuns") ? { runs: [] } : { events: [], lastSeq: 12, hasMore: false },
        ),
      );
    });
    expect(await callRpc(transport, listRuns, { query: { scope: "recent" } }, signal())).toEqual({
      status: 200,
      body: { runs: [] },
    });
    expect(
      await callRpc(
        transport,
        listRunEvents,
        { params: { runId: id }, query: { after: 12, limit: 5 } },
        signal(),
      ),
    ).toEqual({ status: 200, body: { events: [], lastSeq: 12, hasMore: false } });
    expect(sent).toEqual([
      { url: base + "/app.runs.v1.RunService/ListRuns", body: { scope: "recent" } },
      {
        url: base + "/app.runs.v1.RunService/ListRunEvents",
        body: { runId: id, after: 12, limit: 5 },
      },
    ]);
  });
  it("converts empty device dates to null and strips server-only fields", async () => {
    const at = "2026-12-17T08:00:00.000Z";
    const device = {
      id,
      name: "Mac",
      platform: "macos",
      locale: "en",
      lastSeenAt: at,
      createdAt: at,
    };
    const expected = { ...device, confirmedAt: null, revokedAt: null };
    const wire = { ...device, userId: id };
    const transport = nodeTransport(base, (input) =>
      Promise.resolve(
        Response.json(
          (input instanceof Request ? input.url : input.toString()).endsWith("/ListDevices")
            ? { devices: [wire] }
            : { device: wire },
        ),
      ),
    );
    expect((await callRpc(transport, listDevices, {}, signal())).body).toEqual({
      devices: [expected],
    });
    expect(
      (await callRpc(transport, confirmDevice, { params: { deviceId: id } }, signal())).body,
    ).toEqual(expected);
  });
  it("refuses an invalid enrollment reply without forwarding its fields", async () => {
    const transport = nodeTransport(base, () =>
      Promise.resolve(Response.json({ token: "invalid" })),
    );
    expect(await callRpc(transport, createRunnerEnrollment, {}, signal())).toEqual({
      status: 500,
      body: { code: "internal", issues: [], retryAfterSeconds: null },
    });
  });
});

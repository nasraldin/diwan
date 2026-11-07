import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";

import { startServer } from "../server.js";
import { createTestDatabase, testLogger, type TestDatabase } from "../../test/database.js";

let database: TestDatabase;
let server: Awaited<ReturnType<typeof startServer>>;

beforeAll(async () => {
  database = await createTestDatabase();
  server = await startServer({
    databaseUrl: database.url,
    port: 0,
    logger: testLogger,
    allowedOrigins: ["https://diwan.tail.ts.net"],
  });
});

afterAll(async () => {
  await server.close();
  await database.drop();
});

function upgradeStatus(headers: Record<string, string>): Promise<number> {
  const socket = new WebSocket(`${server.url.replace(/^http/, "ws")}/v1/events/stream`, {
    headers,
  });
  socket.on("error", () => undefined);
  return new Promise((resolve) => {
    socket.on("open", () => {
      socket.close();
      resolve(101);
    });
    socket.on("unexpected-response", (_request, response) => {
      resolve(response.statusCode ?? 0);
    });
  });
}

describe("request guard (no web page can use the API behind the owner's back)", () => {
  it("refuses a WebSocket from a web page's origin (cross-site WebSocket hijacking)", async () => {
    expect(await upgradeStatus({ origin: "https://evil.example" })).toBe(403);
  });

  it("keeps shutdown quick after refusing an upgrade (the refused socket is ended)", async () => {
    const own = await startServer({ databaseUrl: database.url, port: 0, logger: testLogger });
    const socket = new WebSocket(`${own.url.replace(/^http/, "ws")}/v1/events/stream`, {
      headers: { origin: "https://evil.example" },
    });
    socket.on("error", () => undefined);
    await new Promise<void>((resolve) => {
      socket.on("unexpected-response", () => {
        resolve();
      });
    });
    const started = Date.now();
    await own.close();
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it("accepts native clients (no Origin) and allowed origins", async () => {
    expect(await upgradeStatus({})).toBe(101);
    expect(await upgradeStatus({ origin: "https://diwan.tail.ts.net" })).toBe(101);
  });

  it("refuses HTTP from a foreign origin with a 403 ApiError", async () => {
    const response = await fetch(`${server.url}/v1/events`, {
      headers: { origin: "https://evil.example" },
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: "forbidden", issues: [] });
  });

  it("refuses a non-loopback Host while listening on loopback (DNS rebinding)", async () => {
    const response = await server.app.inject({
      method: "GET",
      url: "/v1/health",
      headers: { host: "rebind.evil.example:4310" },
    });
    expect(response.statusCode).toBe(403);
    const ok = await server.app.inject({
      method: "GET",
      url: "/v1/health",
      headers: { host: "localhost:4310" },
    });
    expect(ok.statusCode).toBe(200);
  });
});

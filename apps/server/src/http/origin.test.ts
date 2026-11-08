import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";

import { startServer } from "../server.js";
import { hostName, isLoopback } from "./origin.js";
import { authHeaders, signUpOwner } from "../../test/auth.js";
import { createTestDatabase, testLogger, type TestDatabase } from "../../test/database.js";

let database: TestDatabase;
let server: Awaited<ReturnType<typeof startServer>>;
let headers: Record<string, string>;

beforeAll(async () => {
  database = await createTestDatabase();
  server = await startServer({
    databaseUrl: database.url,
    port: 0,
    logger: testLogger,
    secretKey: randomBytes(32),
    allowedOrigins: ["https://diwan.tail.ts.net"],
  });
  headers = authHeaders((await signUpOwner(server)).tokens.accessToken);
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

describe("host names", () => {
  it.each(["localhost", "127.0.0.1", "127.1.2.3", "::1", "::ffff:127.0.0.1"])(
    "%s is loopback",
    (name) => {
      expect(isLoopback(name)).toBe(true);
    },
  );

  it.each(["128.0.0.1", "localhost.evil.example", "127.0.0.1.evil.example", "::2", "100.64.0.7"])(
    "%s is not loopback",
    (name) => {
      expect(isLoopback(name)).toBe(false);
    },
  );

  it("reads the name out of Host headers", () => {
    expect(hostName("LocalHost:4310")).toBe("localhost");
    expect(hostName("[::1]:4310")).toBe("::1");
    expect(hostName("::1")).toBe("::1");
    expect(hostName("diwan.tail.ts.net")).toBe("diwan.tail.ts.net");
  });
});

describe("Host check with allowed hosts and origins", () => {
  it("accepts loopback and allowed hosts only", async () => {
    const own = await startServer({
      databaseUrl: database.url,
      host: "127.0.0.1",
      port: 0,
      logger: testLogger,
      secretKey: randomBytes(32),
      allowedHosts: ["100.64.0.7", "diwan.tail.ts.net"],
      allowedOrigins: ["https://web.tail.ts.net"],
    });
    try {
      const status = async (host: string) =>
        (await own.app.inject({ method: "GET", url: "/v1/health", headers: { host } })).statusCode;
      expect(await status("127.0.0.1:4310")).toBe(200);
      expect(await status("100.64.0.7:4310")).toBe(200);
      expect(await status("diwan.tail.ts.net")).toBe(200);
      expect(await status("web.tail.ts.net")).toBe(200);
      expect(await status("0.0.0.0:4310")).toBe(403);
      expect(await status("rebind.evil.example")).toBe(403);
    } finally {
      await own.close();
    }
  });
});

describe("request guard (no web page can use the API behind the owner's back)", () => {
  it("refuses a WebSocket from a web page's origin (cross-site WebSocket hijacking)", async () => {
    expect(await upgradeStatus({ origin: "https://evil.example" })).toBe(403);
  });

  it("keeps shutdown quick after refusing an upgrade (the refused socket is ended)", async () => {
    const own = await startServer({
      databaseUrl: database.url,
      port: 0,
      logger: testLogger,
      secretKey: randomBytes(32),
    });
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
    expect(await upgradeStatus(headers)).toBe(101);
    expect(await upgradeStatus({ ...headers, origin: "https://diwan.tail.ts.net" })).toBe(101);
  });

  it("refuses HTTP from a foreign origin with a 403 ApiError", async () => {
    const response = await fetch(`${server.url}/v1/events`, {
      headers: { origin: "https://evil.example" },
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      code: "forbidden",
      issues: [],
      retryAfterSeconds: null,
    });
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

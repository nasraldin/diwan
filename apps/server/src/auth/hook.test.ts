import { randomBytes, randomUUID } from "node:crypto";
import { Writable } from "node:stream";

import {
  type RouteDefinition,
  type SessionRecord,
  apiRoutes,
  getOwner,
  regenerateRecoveryCodes,
  signOut,
} from "@diwan/contracts";
import Fastify, { type FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { authHeaders, signInNewDevice, signUpOwner } from "../../test/auth.js";
import { type TestClock, createTestClock } from "../../test/clock.js";
import { createTestDatabase } from "../../test/database.js";
import {
  StreamClient,
  type TestServer,
  bearerProtocols,
  startTestServer,
} from "../../test/server.js";
import { registerErrorHandling } from "../http/errors.js";
import { registerRoute } from "../http/route.js";
import { serializerCompiler, validatorCompiler } from "../http/zod.js";
import { createLogger } from "../logger.js";
import { newRecoveryCodes } from "./recovery-codes.js";
import { startServer } from "../server.js";
import { bearerToken, decideAccess, registerAuth } from "./hook.js";

const MINUTE = 60_000;
const UNAUTHORIZED = { code: "unauthorized", issues: [], retryAfterSeconds: null };
const LOCKED = { code: "session_locked", issues: [], retryAfterSeconds: null };

let clock: TestClock;
let server: TestServer;
let owner: Awaited<ReturnType<typeof signUpOwner>>;

beforeAll(async () => {
  clock = createTestClock();
  server = await startTestServer({ clock });
  owner = await signUpOwner(server);
});

afterAll(async () => {
  await server.stop();
});

/**
 * Routes whose handlers arrive in later DIW-106 tasks, served with stand-in handlers behind
 * the real hook and the test server's sessions: one per kind of auth.
 */
async function standIns(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);
  registerAuth(app, { sessions: server.auth.sessions });
  registerRoute(app, signOut, ({ auth }) => {
    if (auth === undefined) throw new Error("no auth");
    return Promise.resolve({ status: 200, body: auth.session });
  });
  registerRoute(app, getOwner, async () => {
    const record = await server.auth.store.getOwnerRecord();
    if (record === null) throw new Error("no owner");
    return { status: 200, body: server.auth.store.toOwner(record) };
  });
  registerRoute(app, regenerateRecoveryCodes, () =>
    Promise.resolve({ status: 200, body: { codes: newRecoveryCodes() } }),
  );
  await app.ready();
  return app;
}

const fillPath = (path: string) => path.replace(/\{\w+\}/g, randomUUID());

describe("auth on every route", () => {
  it("every non-public route answers 401 without a token", async () => {
    const routes = (apiRoutes as readonly RouteDefinition[]).filter(
      (route) => route.auth !== "public",
    );
    expect(routes.length).toBeGreaterThan(10);
    for (const route of routes) {
      const response = await fetch(`${server.url}${fillPath(route.path)}`, {
        method: route.method,
      });
      expect(response.status, route.operationId).toBe(401);
      expect(await response.json(), route.operationId).toEqual(UNAUTHORIZED);
      expect(response.headers.get("www-authenticate")).toBe("Bearer");
    }
  });

  it("an unknown route needs a session too, so it reveals nothing", async () => {
    const response = await fetch(`${server.url}/v1/nope`);
    expect(response.status).toBe(401);
  });

  it("health stays open", async () => {
    const response = await fetch(`${server.url}/v1/health`);
    expect(response.status).toBe(200);
    expect((await fetch(`${server.url}/v1/health`, { method: "HEAD" })).status).toBe(200);
    expect((await fetch(`${server.url}/v1/events`, { method: "HEAD" })).status).toBe(401);
  });

  it("refuses a malformed, unknown or wrong-kind bearer", async () => {
    for (const value of [
      "Bearer",
      "Bearer dwa_short",
      `Bearer dwa_${"A".repeat(43)}`,
      `Bearer ${owner.tokens.refreshToken}`,
      `Basic ${owner.tokens.accessToken}`,
    ]) {
      const response = await fetch(`${server.url}/v1/events`, {
        headers: { authorization: value },
      });
      expect(response.status, value).toBe(401);
    }
    const ok = await fetch(`${server.url}/v1/events`, {
      headers: authHeaders(owner.tokens.accessToken),
    });
    expect(ok.status).toBe(200);
  });

  it("the Origin check runs before auth: a foreign origin is 403 even without a token", async () => {
    const response = await fetch(`${server.url}/v1/events`, {
      headers: { origin: "https://evil.example" },
    });
    expect(response.status).toBe(403);
    const stream = new StreamClient(server.url, "", {
      headers: { origin: "https://evil.example" },
    });
    await stream.until(() => stream.refusedStatus !== undefined);
    expect(stream.refusedStatus).toBe(403);
  });
});

describe("the event stream", () => {
  it("the event stream refuses an upgrade without a token", async () => {
    const client = new StreamClient(server.url);
    await client.until(() => client.refusedStatus !== undefined || client.opened);
    expect(client.opened).toBe(false);
    expect(client.refusedStatus).toBe(401);
    expect(client.refusedBody).toEqual(UNAUTHORIZED);
  });

  it("a bearer subprotocol opens the stream, and the server answers only `diwan`", async () => {
    const { tokens } = await signInNewDevice(server);
    const client = new StreamClient(server.url, "", {
      protocols: bearerProtocols(tokens.accessToken),
    });
    await client.until(() => client.frames.some((frame) => frame.kind === "caught_up"));
    expect(client.socket.protocol).toBe("diwan");
    await client.close();
  });

  it("an Authorization header opens the stream", async () => {
    const { tokens } = await signInNewDevice(server);
    const client = new StreamClient(server.url, "", { headers: authHeaders(tokens.accessToken) });
    await client.until(() => client.frames.some((frame) => frame.kind === "caught_up"));
    await client.close();
  });

  it("reads the bearer subprotocol only on upgrade requests", () => {
    const token = `dwa_${"A".repeat(43)}`;
    const protocol = { "sec-websocket-protocol": `diwan, diwan.bearer.${token}` };
    expect(bearerToken({ ...protocol, upgrade: "websocket" })).toBe(token);
    expect(bearerToken(protocol)).toBeUndefined();
    expect(bearerToken({ authorization: `bearer ${token}` })).toBe(token);
  });
});

describe("expiry and idle lock", () => {
  it("an expired access token is 401", async () => {
    const { tokens } = await signInNewDevice(server);
    const headers = authHeaders(tokens.accessToken);
    expect((await fetch(`${server.url}/v1/events`, { headers })).status).toBe(200);
    clock.advance(16 * MINUTE);
    const response = await fetch(`${server.url}/v1/events`, { headers });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual(UNAUTHORIZED);
  });

  it("after 30 idle minutes on macos, owner routes answer session_locked and session routes still work", async () => {
    const app = await standIns();
    try {
      const signedIn = await signInNewDevice(server, { platform: "macos" });
      const owner = await app.inject({
        url: "/v1/owner",
        headers: authHeaders(signedIn.tokens.accessToken),
      });
      expect(owner.statusCode).toBe(200);

      clock.advance(31 * MINUTE);
      const tokens = await server.auth.sessions.refresh(signedIn.tokens.refreshToken, {
        deviceId: signedIn.device.id,
        deviceKey: signedIn.deviceKey,
      });
      if (tokens === null || tokens === "reused") throw new Error("refresh failed");
      const headers = authHeaders(tokens.accessToken);

      const locked = await fetch(`${server.url}/v1/events`, { headers });
      expect(locked.status).toBe(401);
      expect(await locked.json()).toEqual(LOCKED);
      const lockedOwner = await app.inject({ url: "/v1/owner", headers });
      expect(lockedOwner.statusCode).toBe(401);
      expect(lockedOwner.json()).toEqual(LOCKED);

      // A locked session may still sign out (and unlock), and doing so does not unlock it.
      const out = await app.inject({ method: "POST", url: "/v1/auth/sign-out", headers });
      expect(out.statusCode).toBe(200);
      expect(out.json()).toMatchObject({ id: signedIn.session.id });
      expect((await app.inject({ url: "/v1/owner", headers })).statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it("ios locks after 5 idle minutes", async () => {
    const app = await standIns();
    try {
      const { tokens } = await signInNewDevice(server, { platform: "ios" });
      const headers = authHeaders(tokens.accessToken);
      clock.advance(4 * MINUTE);
      expect((await app.inject({ url: "/v1/owner", headers })).statusCode).toBe(200);
      clock.advance(4 * MINUTE); // 4 min since the last request
      expect((await app.inject({ url: "/v1/owner", headers })).statusCode).toBe(200);
      clock.advance(5 * MINUTE + 1);
      expect((await app.inject({ url: "/v1/owner", headers })).json()).toEqual(LOCKED);
    } finally {
      await app.close();
    }
  });

  it("listEvents does not count as activity", async () => {
    const signedIn = await signInNewDevice(server, { platform: "macos" });
    const credential = { deviceId: signedIn.device.id, deviceKey: signedIn.deviceKey };
    let tokens = signedIn.tokens;
    for (let minute = 5; minute <= 30; minute += 5) {
      clock.advance(5 * MINUTE);
      if (minute % 10 === 0) {
        const next = await server.auth.sessions.refresh(tokens.refreshToken, credential);
        if (next === null || next === "reused") throw new Error("refresh failed");
        tokens = next;
      }
      const response = await fetch(`${server.url}/v1/events`, {
        headers: authHeaders(tokens.accessToken),
      });
      expect(response.status, `minute ${String(minute)}`).toBe(200);
    }
    clock.advance(MINUTE); // minute 31
    const response = await fetch(`${server.url}/v1/events`, {
      headers: authHeaders(tokens.accessToken),
    });
    expect(await response.json()).toEqual(LOCKED);
  });

  it("other owner requests count as activity, at most every 30 s", async () => {
    const app = await standIns();
    try {
      const { session, tokens } = await signInNewDevice(server);
      const headers = authHeaders(tokens.accessToken);
      clock.advance(10_000);
      await app.inject({ url: "/v1/owner", headers });
      expect((await server.auth.store.findSessionById(session.id))?.lastActiveAt).toBe(
        session.lastActiveAt,
      );
      clock.advance(25_000);
      await app.inject({ url: "/v1/owner", headers });
      expect((await server.auth.store.findSessionById(session.id))?.lastActiveAt).toBe(
        clock.now().toISOString(),
      );
    } finally {
      await app.close();
    }
  });
});

describe("step-up for credential changes", () => {
  it("a step-up operation answers reauth_required 11 minutes after sign-in, and works within 10", async () => {
    const app = await standIns();
    try {
      const { tokens } = await signInNewDevice(server);
      const headers = authHeaders(tokens.accessToken);
      const call = () => app.inject({ method: "POST", url: "/v1/auth/recovery-codes", headers });
      clock.advance(9 * MINUTE);
      expect((await call()).statusCode).toBe(200);
      clock.advance(2 * MINUTE);
      const late = await call();
      expect(late.statusCode).toBe(401);
      expect(late.json()).toEqual({ code: "reauth_required", issues: [], retryAfterSeconds: null });
      // Other owner routes are not affected.
      expect((await app.inject({ url: "/v1/owner", headers })).statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });

  it("markAuthenticated (a passkey unlock) opens the window again", async () => {
    const app = await standIns();
    try {
      const { session, tokens } = await signInNewDevice(server);
      const headers = authHeaders(tokens.accessToken);
      clock.advance(11 * MINUTE);
      const call = () => app.inject({ method: "POST", url: "/v1/auth/recovery-codes", headers });
      expect((await call()).statusCode).toBe(401);
      await server.auth.sessions.markAuthenticated(session.id);
      expect((await call()).statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });
});

describe("decideAccess", () => {
  const now = new Date("2026-11-08T08:00:00Z");
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * MINUTE).toISOString();
  const session = (patch: Partial<SessionRecord> = {}): SessionRecord => ({
    id: randomUUID(),
    deviceId: randomUUID(),
    createdAt: at(5),
    lastActiveAt: at(1),
    authenticatedAt: at(5),
    expiresAt: at(-60 * 24),
    idleLockMinutes: 30,
    accessTokenHash: "a",
    accessExpiresAt: at(-10),
    refreshTokenHash: "r",
    previousRefreshTokenHash: null,
    refreshedAt: at(5),
    revokedAt: null,
    ...patch,
  });
  const owner = { auth: "owner", stepUp: false } as const;
  const stepUp = { auth: "owner", stepUp: true } as const;
  const sessionRoute = { auth: "session", stepUp: false } as const;

  it("lets anyone through a public route", () => {
    expect(decideAccess(null, now, { auth: "public", stepUp: false })).toBe("ok");
  });

  it.each([
    ["no session", null],
    ["a revoked session", session({ revokedAt: at(1) })],
    ["an expired access token", session({ accessExpiresAt: at(0) })],
    ["an expired session", session({ expiresAt: at(0) })],
  ])("refuses %s", (_name, value) => {
    expect(decideAccess(value, now, owner)).toBe("unauthorized");
    expect(decideAccess(value, now, sessionRoute)).toBe("unauthorized");
  });

  it("locks owner routes once idle past the session's lock minutes, not session routes", () => {
    expect(decideAccess(session({ lastActiveAt: at(30) }), now, owner)).toBe("ok");
    expect(decideAccess(session({ lastActiveAt: at(30.01) }), now, owner)).toBe("session_locked");
    expect(decideAccess(session({ lastActiveAt: at(31) }), now, sessionRoute)).toBe("ok");
  });

  it("asks for recent authentication on step-up routes; the lock comes first", () => {
    expect(decideAccess(session({ authenticatedAt: at(10) }), now, stepUp)).toBe("ok");
    expect(decideAccess(session({ authenticatedAt: at(10.01) }), now, stepUp)).toBe(
      "reauth_required",
    );
    expect(decideAccess(session({ authenticatedAt: at(11) }), now, owner)).toBe("ok");
    expect(
      decideAccess(session({ authenticatedAt: at(40), lastActiveAt: at(31) }), now, stepUp),
    ).toBe("session_locked");
  });
});

describe("local requests", () => {
  it("are loopback without proxy headers", async () => {
    const app = Fastify({ logger: false });
    app.setValidatorCompiler(validatorCompiler);
    app.setSerializerCompiler(serializerCompiler);
    registerErrorHandling(app);
    let seen: boolean | undefined;
    registerRoute(app, regenerateRecoveryCodes, ({ local }) => {
      seen = local;
      return Promise.resolve({ status: 200, body: { codes: newRecoveryCodes() } });
    });
    const call = async (headers: Record<string, string>) => {
      await app.inject({ method: "POST", url: "/v1/auth/recovery-codes", headers });
      return seen;
    };
    expect(await call({})).toBe(true);
    for (const header of ["x-forwarded-for", "forwarded", "x-real-ip", "tailscale-user-login"]) {
      expect(await call({ [header]: "100.64.0.9" }), header).toBe(false);
    }
    const remote = await app.inject({
      method: "POST",
      url: "/v1/auth/recovery-codes",
      remoteAddress: "100.64.0.9",
    });
    expect(remote.statusCode).toBe(200);
    expect(seen).toBe(false);
    await app.close();
  });
});

describe("logging", () => {
  it("never logs the access token, from the Authorization header or the subprotocol", async () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _encoding, done) {
        lines.push(chunk.toString("utf8"));
        done();
      },
    });
    const database = await createTestDatabase();
    const own = await startServer({
      databaseUrl: database.url,
      port: 0,
      logger: createLogger("trace", sink),
      secretKey: randomBytes(32),
    });
    try {
      const { tokens } = await signUpOwner(own);
      const client = new StreamClient(own.url, "", {
        protocols: bearerProtocols(tokens.accessToken),
      });
      await client.until(() => client.frames.length > 0);
      await client.close();
      await fetch(`${own.url}/v1/events`, { headers: authHeaders(tokens.accessToken) });
      const refused = new StreamClient(own.url, "", {
        protocols: bearerProtocols(`dwa_${"B".repeat(43)}`),
      });
      await refused.until(() => refused.refusedStatus !== undefined);
      expect(lines.length).toBeGreaterThan(0);
      const log = lines.join("");
      expect(log).not.toContain(tokens.accessToken);
      expect(log).not.toContain("B".repeat(43));
      expect(log).not.toContain(tokens.accessToken.slice(4));
    } finally {
      await own.close();
      await database.drop();
    }
  });
});

import {
  ApiError,
  ProviderAccount,
  type RouteDefinition,
  apiRoutes,
  defineRoute,
  getAuthStatus,
  getHealth,
  getOwner,
  listEvents,
} from "@diwan/contracts";
import Fastify from "fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { authHeaders, signUpOwner } from "../../test/auth.js";
import { notification } from "../../test/samples.js";
import { type TestServer, startTestServer } from "../../test/server.js";
import { registerErrorHandling } from "./errors.js";
import { registerRoute } from "./route.js";
import { serializerCompiler, validatorCompiler } from "./zod.js";

let server: TestServer;
let headers: Record<string, string>;

beforeAll(async () => {
  server = await startTestServer({ trustedProxyAddresses: ["192.0.2.3"] });
  headers = authHeaders((await signUpOwner(server)).tokens.accessToken);
  await server.eventLog.append([notification("for conformance")]);
});

afterAll(async () => {
  await server.stop();
});

/**
 * OpenAPI conformance: the status is one the route documents, and the body is exactly what
 * that status's schema produces (openapi.json is generated from the same schemas, and a
 * contracts test proves it is current).
 */
async function expectConforms(route: RouteDefinition, response: Response): Promise<unknown> {
  const spec = route.responses[response.status];
  expect(
    spec,
    `${route.operationId} answered ${String(response.status)}, which it does not document`,
  ).toBeDefined();
  expect(response.headers.get("content-type")).toMatch(/^application\/json/);
  const body: unknown = await response.json();
  expect(spec?.schema.parse(body)).toEqual(body);
  return body;
}

describe("contract conformance", () => {
  it("registers every route in @diwan/contracts", () => {
    for (const route of apiRoutes as readonly RouteDefinition[]) {
      expect(
        server.app.hasRoute({ method: route.method, url: route.path.replace(/\{(\w+)\}/g, ":$1") }),
        route.operationId,
      ).toBe(true);
    }
  });

  it("getHealth answers as documented", async () => {
    await expectConforms(getHealth, await fetch(`${server.url}/v1/health`));
  });

  it("getAuthStatus and getOwner answer as documented", async () => {
    expect(
      await expectConforms(getAuthStatus, await fetch(`${server.url}/v1/auth/status`)),
    ).toEqual({ ownerExists: true, setupCodeRequired: false });
    await expectConforms(getOwner, await fetch(`${server.url}/v1/owner`, { headers }));
  });

  it("listEvents answers as documented, with and without a query", async () => {
    const body = await expectConforms(
      listEvents,
      await fetch(`${server.url}/v1/events`, { headers }),
    );
    expect(body).toMatchObject({ lastSeq: 1, hasMore: false });
    await expectConforms(
      listEvents,
      await fetch(`${server.url}/v1/events?after=1&limit=500`, { headers }),
    );
  });

  it.each([
    ["limit=0", ["query", "limit"], "validation.issue.too_small"],
    ["limit=501", ["query", "limit"], "validation.issue.too_big"],
    ["after=abc", ["query", "after"], "validation.issue.invalid_type"],
  ])("refuses %s with a 400 ApiError carrying i18n keys", async (query, path, message) => {
    const response = await fetch(`${server.url}/v1/events?${query}`, { headers });
    expect(response.status).toBe(400);
    expect(await expectConforms(listEvents, response)).toEqual({
      code: "bad_request",
      issues: [{ path, message }],
      retryAfterSeconds: null,
    });
  });

  it("refuses a body with a key the contract does not know, and creates nothing", async () => {
    const body = { name: "Work", color: "tile/teal", icon: "Folder", defaultPresetId: "balanced" };
    const response = await fetch(`${server.url}/v1/workspaces`, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ ...body, colour: "tile/red" }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      code: "bad_request",
      issues: [{ path: ["body"], message: "validation.issue.unrecognized_keys" }],
      retryAfterSeconds: null,
    });
    const list = await fetch(`${server.url}/v1/workspaces`, { headers });
    expect(await list.json()).toEqual({ workspaces: [] });
  });

  it("answers unknown routes with a 404 ApiError", async () => {
    const response = await fetch(`${server.url}/v1/nope`, { headers });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      code: "not_found",
      issues: [],
      retryAfterSeconds: null,
    });
  });
});

describe("request rate limit", () => {
  async function useRequestBudget(
    remoteAddress: string,
    requestHeaders: Record<string, string> = {},
  ): Promise<void> {
    for (let count = 0; count < 600; count += 1) {
      const response = await server.app.inject({
        url: "/v1/health",
        remoteAddress,
        headers: requestHeaders,
      });
      expect(response.statusCode).toBe(200);
    }
  }

  it("runs after the request guard and before session authentication", async () => {
    const remoteAddress = "192.0.2.1";
    await useRequestBudget(remoteAddress);
    const authenticate = vi.spyOn(server.auth.sessions, "authenticate");
    try {
      const forbidden = await server.app.inject({
        url: "/v1/owner",
        remoteAddress,
        headers: { ...headers, origin: "https://unlisted.example.test" },
      });
      expect(forbidden.statusCode).toBe(403);

      const limited = await server.app.inject({ url: "/v1/owner", remoteAddress, headers });
      expect(authenticate.mock.calls).toHaveLength(0);
      expect(limited.statusCode).toBe(429);
    } finally {
      authenticate.mockRestore();
    }
  });

  it("answers with a 429 ApiError and the same retry delay in Retry-After", async () => {
    const remoteAddress = "192.0.2.2";
    await useRequestBudget(remoteAddress);
    const response = await server.app.inject({ url: "/v1/health", remoteAddress });
    const retryAfter = Number(response.headers["retry-after"]);

    expect(response.statusCode).toBe(429);
    expect(retryAfter).toBeGreaterThan(0);
    expect(response.json()).toEqual({
      code: "rate_limited",
      issues: [],
      retryAfterSeconds: retryAfter,
    });
  });

  it("keeps clients behind a trusted proxy on separate budgets", async () => {
    const remoteAddress = "192.0.2.3";
    const forwarded = (address: string) =>
      server.app.inject({
        url: "/v1/health",
        remoteAddress,
        headers: { "x-forwarded-for": address },
      });

    await useRequestBudget(remoteAddress, { "x-forwarded-for": "198.51.100.1" });
    expect((await forwarded("198.51.100.1")).statusCode).toBe(429);
    expect((await forwarded("198.51.100.2")).statusCode).toBe(200);
  });

  it("ignores forwarded addresses from a direct client", async () => {
    const remoteAddress = "192.0.2.4";
    await useRequestBudget(remoteAddress);
    const response = await server.app.inject({
      url: "/v1/health",
      remoteAddress,
      headers: { "x-forwarded-for": "198.51.100.3" },
    });
    expect(response.statusCode).toBe(429);
  });
});

describe("public views", () => {
  // A route returning a provider account: the handler hands over the full server record.
  const getAccount = defineRoute({
    operationId: "getAccount",
    method: "GET",
    path: "/v1/test-accounts",
    summary: "Test",
    tags: ["test"],
    auth: "public",
    responses: {
      200: { description: "Account", schema: ProviderAccount },
      403: { description: "Origin or host refused", schema: ApiError },
    },
  });
  const record = {
    id: "00000000-0000-4000-8000-000000000009",
    provider: "claude",
    kind: "subscription",
    label: "Claude Max (personal)",
    state: "active",
    resetAt: null,
    limits: [],
    secretRef: "keychain://diwan/claude-max",
  } as const;

  async function app(body: unknown) {
    const instance = Fastify({ logger: false });
    instance.setValidatorCompiler(validatorCompiler);
    instance.setSerializerCompiler(serializerCompiler);
    registerErrorHandling(instance);
    registerRoute(instance, getAccount, () =>
      Promise.resolve({ status: 200, body: body as typeof record & { limits: never[] } }),
    );
    await instance.ready();
    return instance;
  }

  it("serialise through the public schema, so record-only fields never leave the server", async () => {
    const instance = await app(record);
    const response = await instance.inject({ method: "GET", url: "/v1/test-accounts" });
    expect(response.statusCode).toBe(200);
    const body = response.json<Record<string, unknown>>();
    expect(body).not.toHaveProperty("secretRef");
    expect(response.body).not.toContain("keychain://");
    expect(body).toEqual(ProviderAccount.parse(record));
    await instance.close();
  });

  it("turn a response that breaks its contract into a 500, never a malformed body", async () => {
    const instance = await app({ ...record, state: "not-a-state" });
    const response = await instance.inject({ method: "GET", url: "/v1/test-accounts" });
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ code: "internal", issues: [], retryAfterSeconds: null });
    await instance.close();
  });
});

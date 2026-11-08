import { z } from "zod";
import { describe, expect, it } from "vitest";

import manifest from "../package.json" with { type: "json" };
import {
  ApiError,
  ApiIssue,
  EventStreamFrame,
  ListEventsQuery,
  ProviderAccount,
  ProviderAccountRecord,
  apiRegistry,
  apiRoutes,
  buildOpenApiDocument,
  defineRoute,
  eventStream,
  StreamCloseCode,
  type RouteDefinition,
} from "./index.js";

const routes = apiRoutes as readonly RouteDefinition[];
const document = buildOpenApiDocument(manifest.version);

describe("API routes", () => {
  it("have unique operation ids and method + path pairs", () => {
    const ids = routes.map((route) => route.operationId);
    expect(new Set(ids).size).toBe(ids.length);
    const keys = routes.map((route) => `${route.method} ${route.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("answer only with published public views, never a *Record", () => {
    for (const route of routes) {
      for (const spec of Object.values(route.responses)) {
        const id = apiRegistry.get(spec.schema)?.id;
        expect(id, `${route.operationId} response`).toBeDefined();
        expect(id).not.toMatch(/Record$/);
      }
    }
  });

  it("are all in the OpenAPI paths, each with its operation id", () => {
    for (const route of routes) {
      const operation = document.paths[route.path]?.[route.method.toLowerCase()];
      expect(operation?.["operationId"]).toBe(route.operationId);
    }
    expect(Object.keys(document.paths)).toHaveLength(new Set(routes.map((r) => r.path)).size);
  });

  it("every route declares auth", () => {
    expect(routes.every((route) => ["public", "session", "owner"].includes(route.auth))).toBe(true);
  });

  it("keep the WebSocket stream out of paths (OpenAPI cannot describe it)", () => {
    expect(document.paths).not.toHaveProperty(eventStream.path);
    expect(document.components.schemas).toHaveProperty("EventStreamFrame");
  });
});

describe("defineRoute", () => {
  const base = {
    operationId: "getThing",
    method: "GET",
    path: "/v1/things",
    summary: "Thing",
    tags: ["test"],
    auth: "public",
  } as const;
  const ok = { description: "ok", schema: ProviderAccount };
  const unauthorized = { description: "Not signed in", schema: ApiError };

  it("a non-public route must document 401", () => {
    expect(() => defineRoute({ ...base, auth: "owner", responses: { 200: ok } })).toThrow(/401/);
    expect(() => defineRoute({ ...base, auth: "session", responses: { 200: ok } })).toThrow(/401/);
    expect(() => defineRoute({ ...base, auth: "owner", responses: { 200: ok, 401: ok } })).toThrow(
      /401/,
    );
    expect(
      defineRoute({ ...base, auth: "owner", responses: { 200: ok, 401: unauthorized } }).auth,
    ).toBe("owner");
    expect(defineRoute({ ...base, responses: { 200: ok } }).auth).toBe("public");
  });

  it("refuses a route without a known auth level", () => {
    expect(() =>
      defineRoute({ ...base, auth: "anyone" as "public", responses: { 200: ok } }),
    ).toThrow(/auth/);
  });

  it("refuses a server-only record as a response", () => {
    expect(() =>
      defineRoute({
        ...base,
        responses: { 200: { description: "ok", schema: ProviderAccountRecord } },
      }),
    ).toThrow(/published schema/);
  });

  it("refuses an unpublished request body", () => {
    expect(() =>
      defineRoute({
        ...base,
        method: "POST",
        body: z.object({ name: z.string() }),
        responses: { 200: { description: "ok", schema: ProviderAccount } },
      }),
    ).toThrow(/request body/);
  });

  it("requires the path template and params to match", () => {
    expect(() =>
      defineRoute({
        ...base,
        path: "/v1/things/{thingId}",
        responses: { 200: { description: "ok", schema: ProviderAccount } },
      }),
    ).toThrow(/path parameters/);
  });

  it("refuses an unversioned path and a non-camelCase operation id", () => {
    const responses = { 200: { description: "ok", schema: ProviderAccount } };
    expect(() => defineRoute({ ...base, path: "/things", responses })).toThrow(/path/);
    expect(() => defineRoute({ ...base, operationId: "get_thing", responses })).toThrow(
      /operationId/,
    );
  });
});

describe("event log queries", () => {
  it("read text query values as integers with defaults", () => {
    expect(ListEventsQuery.parse({})).toEqual({ after: 0, limit: 100 });
    expect(ListEventsQuery.parse({ after: "42", limit: "7" })).toEqual({ after: 42, limit: 7 });
    expect(eventStream.query.parse({ after: "3" })).toEqual({ after: 3 });
  });

  it.each([{ after: "-1" }, { after: "1.5" }, { after: "x" }, { limit: "0" }, { limit: "501" }])(
    "refuse %o",
    (query) => {
      expect(ListEventsQuery.safeParse(query).success).toBe(false);
    },
  );
});

describe("wire shapes", () => {
  it("frames the stream by kind", () => {
    expect(EventStreamFrame.parse({ kind: "caught_up", lastSeq: 9 })).toEqual({
      kind: "caught_up",
      lastSeq: 9,
    });
    expect(EventStreamFrame.safeParse({ kind: "event", event: { seq: 1 } }).success).toBe(false);
  });

  it("tells a locked-out client when to try again", () => {
    expect(ApiError.parse({ code: "unauthorized" })).toEqual({
      code: "unauthorized",
      issues: [],
      retryAfterSeconds: null,
    });
    expect(ApiError.parse({ code: "too_many_attempts", retryAfterSeconds: 60 })).toMatchObject({
      retryAfterSeconds: 60,
    });
    expect(ApiError.safeParse({ code: "too_many_attempts", retryAfterSeconds: 0 }).success).toBe(
      false,
    );
  });

  it("closes the stream with a session code the client can branch on", () => {
    expect(StreamCloseCode).toEqual({ sessionEnded: 4401, sessionLocked: 4423 });
  });

  it("carries i18n keys, not English, in API issues", () => {
    expect(
      ApiIssue.safeParse({ path: ["query"], message: "validation.issue.too_big" }).success,
    ).toBe(true);
    expect(ApiIssue.safeParse({ path: [], message: "Too big" }).success).toBe(false);
  });
});

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import manifest from "../package.json" with { type: "json" };
import {
  OPENAPI_VERSION,
  type RouteDefinition,
  apiRegistry,
  apiRoutes,
  buildOpenApiDocument,
  publishedIds,
  serialiseOpenApiDocument,
} from "./index.js";
import { normaliseNullable } from "./openapi/normalise.js";

const document = buildOpenApiDocument(manifest.version);
const schemas = document.components.schemas;
const COMPONENT = "#/components/schemas/";
const SECRET_NAME = /secret|password|hash|totp|recovery|token/i;

/**
 * Request and response bodies of the auth routes, which carry a password, a token or a code by
 * design. The secret-name check skips them; no other component may reference one.
 */
const CREDENTIAL_CARRIERS = new Set([
  "CreateOwnerRequest",
  "CreateOwnerResult",
  "PasswordSignInRequest",
  "RecoveryCodeSignInRequest",
  "RefreshSessionRequest",
  "TokenPair",
  "SignInResult",
  "RecoveryCodeSet",
  "TotpEnrolment",
  // A machine enrollment token: shown once to the owner, used up once by the new runner.
  "RunnerEnrollment",
  "EnrollRunnerRequest",
]);

/**
 * The only operations whose request or response is a credential carrier: they create the
 * owner, sign in, refresh a session, hand out recovery codes or a TOTP secret, or mint and use a
 * machine enrollment token. No other
 * operation (listEvents, getHealth, the device list …) may send or receive one.
 */
const CREDENTIAL_OPERATIONS = new Set([
  "createOwner",
  "signInWithPassword",
  "signInWithRecoveryCode",
  "signInWithPasskey",
  "refreshSession",
  "startTotpEnrolment",
  "regenerateRecoveryCodes",
  "createRunnerEnrollment",
  "enrollRunner",
]);

function collectRefs(value: unknown, refs: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, refs);
  } else if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (key === "$ref" && typeof child === "string") refs.push(child);
      else collectRefs(child, refs);
    }
  }
  return refs;
}

function propertyNames(value: unknown, names = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) propertyNames(item, names);
  } else if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (key === "properties" && child !== null && typeof child === "object") {
        for (const name of Object.keys(child as Record<string, unknown>)) names.add(name);
      }
      propertyNames(child, names);
    }
  }
  return names;
}

describe("OpenAPI document", () => {
  it("is OpenAPI 3.1 with the package version", () => {
    expect(document.openapi).toBe(OPENAPI_VERSION);
    expect(OPENAPI_VERSION).toBe("3.1.0");
    expect(document.info.version).toBe(manifest.version);
  });

  it("has one component per published schema, named by its id", () => {
    expect(Object.keys(schemas).sort()).toEqual([...publishedIds()].sort());
    expect(Object.keys(schemas)).toEqual(
      expect.arrayContaining([
        "Owner",
        "Device",
        "CodeHostConnection",
        "ProjectClone",
        "ProvisioningRun",
        "RunEvent",
      ]),
    );
  });

  it("resolves every $ref to a component", () => {
    const refs = collectRefs(schemas);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(ref).toMatch(/^#\/components\/schemas\/[A-Za-z]+$/);
      expect(schemas).toHaveProperty(ref.slice("#/components/schemas/".length));
    }
  });

  it("publishes no secret material", () => {
    // Token *counts* are usage numbers, not credentials.
    const allowed = new Set([
      "inputTokens",
      "outputTokens",
      "cacheTokens",
      "unpricedTokens",
      "tokens",
    ]);
    const checked = Object.entries(schemas).filter(([name]) => !CREDENTIAL_CARRIERS.has(name));
    const suspicious = [...propertyNames(Object.fromEntries(checked))].filter(
      (name) => !allowed.has(name) && SECRET_NAME.test(name),
    );
    expect(suspicious).toEqual([]);
  });

  it("no entity references a credential carrier", () => {
    for (const [name, schema] of Object.entries(schemas)) {
      if (CREDENTIAL_CARRIERS.has(name)) continue;
      const carriers = collectRefs(schema)
        .map((ref) => ref.slice(COMPONENT.length))
        .filter((target) => CREDENTIAL_CARRIERS.has(target));
      expect(carriers, name).toEqual([]);
    }
  });

  it("only the sign-in, owner, refresh, recovery-code and TOTP operations carry credentials", () => {
    const carrying = new Set<string>();
    for (const item of Object.values(document.paths)) {
      for (const operation of Object.values(item)) {
        const bodies = { request: operation["requestBody"], responses: operation["responses"] };
        const carries = collectRefs(bodies).some((ref) =>
          CREDENTIAL_CARRIERS.has(ref.slice(COMPONENT.length)),
        );
        if (carries) carrying.add(operation["operationId"] as string);
      }
    }
    expect([...carrying].sort()).toEqual([...CREDENTIAL_OPERATIONS].sort());
    expect(carrying.has("listEvents")).toBe(false);
    expect(carrying.has("getHealth")).toBe(false);
  });

  it("owner routes carry bearer security", () => {
    expect(document.components.securitySchemes).toEqual({
      bearer: { type: "http", scheme: "bearer" },
    });
    expect(document.paths["/v1/events"]?.["get"]?.["security"]).toEqual([{ bearer: [] }]);
    expect(document.paths["/v1/health"]?.["get"]?.["security"]).toBeUndefined();
  });

  it("publishes none of the server-only records", () => {
    expect(
      Object.keys(schemas).filter((name) => name.endsWith("Record") && name !== "UsageRecord"),
    ).toEqual([]);
  });

  it("closes request bodies and keeps every other object open (docs/04 §5)", () => {
    const bodies = new Set(
      (apiRoutes as readonly RouteDefinition[]).flatMap((route) =>
        route.body === undefined ? [] : [apiRegistry.get(route.body)?.id],
      ),
    );
    expect(bodies.size).toBeGreaterThan(0);
    for (const [id, schema] of Object.entries(schemas)) {
      // A client sends only what the server knows; the server may add fields older clients skip.
      expect(schema["additionalProperties"] === false, id).toBe(bodies.has(id));
      const nested = Object.entries(schema).filter(([key]) => key !== "additionalProperties");
      expect(JSON.stringify(nested), id).not.toContain('"additionalProperties":false');
    }
  });

  it("matches the committed openapi/openapi.json (run `pnpm --filter @diwan/contracts openapi`)", () => {
    const committed = readFileSync(new URL("../openapi/openapi.json", import.meta.url), "utf8");
    expect(committed).toBe(serialiseOpenApiDocument(document));
  });
});

describe("nullable fields for the Swift generator", () => {
  it("leaves no anyOf-with-null in the document", () => {
    expect(JSON.stringify(schemas)).not.toContain('{"type":"null"}');
  });

  it("widens nullable strings, enums and references to type arrays", () => {
    const widened = normaliseNullable({
      Mode: { type: "string", enum: ["a", "b"] },
      Box: { type: "object", properties: { n: { type: "integer" } } },
      Holder: {
        type: "object",
        properties: {
          text: { anyOf: [{ type: "string", minLength: 1 }, { type: "null" }] },
          mode: { anyOf: [{ $ref: "#/components/schemas/Mode" }, { type: "null" }] },
          box: {
            description: "Optional box",
            anyOf: [{ $ref: "#/components/schemas/Box" }, { type: "null" }],
          },
          either: { anyOf: [{ type: "string" }, { type: "integer" }] },
        },
      },
    });
    expect(widened["Holder"]?.["properties"]).toEqual({
      text: { type: ["string", "null"], minLength: 1 },
      mode: { type: ["string", "null"], enum: ["a", "b", null] },
      box: {
        type: ["object", "null"],
        description: "Optional box",
        properties: { n: { type: "integer" } },
      },
      either: { anyOf: [{ type: "string" }, { type: "integer" }] },
    });
  });

  it("keeps a description written beside a nullable $ref", () => {
    const widened = normaliseNullable({
      Box: { type: "object", description: "A box" },
      Holder: {
        type: "object",
        properties: {
          box: {
            anyOf: [
              { $ref: "#/components/schemas/Box", description: "Spare box" },
              { type: "null" },
            ],
          },
        },
      },
    });
    expect(widened["Holder"]?.["properties"]).toEqual({
      box: { type: ["object", "null"], description: "Spare box" },
    });
  });

  it("refuses to inline a recursive component", () => {
    expect(() =>
      normaliseNullable({
        Node: {
          type: "object",
          properties: {
            next: { anyOf: [{ $ref: "#/components/schemas/Node" }, { type: "null" }] },
          },
        },
      }),
    ).toThrow(/recursive/);
  });

  it("publishes JsonValue as an open schema", () => {
    expect(schemas["JsonValue"]).toEqual({ description: "Any JSON value" });
  });
});

describe("generated clients", () => {
  it.each([
    ["RunEvent", "type", 12],
    ["DomainEvent", "type", 10],
    ["EventStreamFrame", "kind", 2],
    ["AssistantSource", "kind", 4],
  ] as const)(
    "%s has a %s discriminator with a named case per variant",
    (name, property, count) => {
      const discriminator = schemas[name]?.["discriminator"] as
        { propertyName: string; mapping: Record<string, string> } | undefined;
      expect(discriminator?.propertyName).toBe(property);
      expect(Object.keys(discriminator?.mapping ?? {})).toHaveLength(count);
      for (const ref of Object.values(discriminator?.mapping ?? {})) {
        expect(schemas).toHaveProperty(ref.slice("#/components/schemas/".length));
      }
    },
  );

  it.each(["Provider", "Channel", "ActionId", "NotificationEventId"])(
    "publishes the growing list %s as an open string",
    (name) => {
      expect(schemas[name]?.["type"]).toBe("string");
      expect(schemas[name]).not.toHaveProperty("enum");
      expect((schemas[name]?.["examples"] as unknown[]).length).toBeGreaterThan(0);
    },
  );

  it("keeps fixed lists closed", () => {
    expect(schemas["RunState"]).toHaveProperty("enum");
    expect(schemas["AutonomyMode"]).toHaveProperty("enum");
  });

  it("lets clients leave nullable fields out of requests", () => {
    expect(schemas["Approval"]?.["required"]).toEqual(["id", "action", "context", "risk", "state"]);
  });
});

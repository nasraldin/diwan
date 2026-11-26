import { z } from "zod";
import { describe, expect, it } from "vitest";

import manifest from "../package.json" with { type: "json" };
import {
  ApiError,
  ApiIssue,
  AuthenticationResponseJSON,
  CreateOwnerRequest,
  DeviceCredential,
  NewPassword,
  REAUTH_WINDOW_MINUTES,
  STEP_UP_OPERATIONS,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RecoveryCodeSet,
  RegistrationResponseJSON,
  TokenPair,
  createOwner,
  revokeDevice,
  EventStreamFrame,
  CreateWorkspaceRequest,
  ListEventsQuery,
  ProviderAccount,
  ProviderAccountRecord,
  RunSecret,
  RunSpec,
  StartRunRequest,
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

  it("publish the request guard's 403 on every operation (docs/03 §2.1)", () => {
    for (const route of routes) {
      const operation = document.paths[route.path]?.[route.method.toLowerCase()];
      expect(operation?.["responses"], route.operationId).toHaveProperty("403");
    }
  });

  it("publish Retry-After on every 429 (docs/03 §2.1a)", () => {
    const limited = routes.filter((route) => 429 in route.responses);
    expect(limited.map((route) => route.operationId)).toEqual(
      expect.arrayContaining(["signInWithPassword", "getPasskeySignInOptions"]),
    );
    for (const route of limited) {
      const operation = document.paths[route.path]?.[route.method.toLowerCase()] as {
        responses: Record<string, { headers?: Record<string, { schema: unknown }> }>;
      };
      expect(
        operation.responses["429"]?.headers?.["Retry-After"]?.schema,
        route.operationId,
      ).toEqual({ type: "integer", exclusiveMinimum: 0, maximum: Number.MAX_SAFE_INTEGER });
    }
  });

  it("keep the WebSocket stream out of paths (OpenAPI cannot describe it)", () => {
    expect(document.paths).not.toHaveProperty(eventStream.path);
    expect(document.components.schemas).toHaveProperty("EventStreamFrame");
  });
});

describe("auth routes", () => {
  it("are listed in order after getHealth and listEvents", () => {
    expect(routes.map((route) => route.operationId)).toEqual([
      "getHealth",
      "listEvents",
      "getAuthStatus",
      "createOwner",
      "getOwner",
      "updateOwner",
      "signInWithPassword",
      "signInWithRecoveryCode",
      "getPasskeySignInOptions",
      "signInWithPasskey",
      "refreshSession",
      "signOut",
      "getUnlockOptions",
      "unlockSession",
      "getPasskeyRegistrationOptions",
      "addPasskey",
      "startTotpEnrolment",
      "confirmTotp",
      "disableTotp",
      "regenerateRecoveryCodes",
      "listDevices",
      "revokeDevice",
      "confirmDevice",
      "createRunnerEnrollment",
      "enrollRunner",
      "listRunners",
      "revokeRunner",
      "listProviderAccounts",
      "listRuns",
      "startRun",
      "getRun",
      "listRunEvents",
      "pauseRun",
      "resumeRun",
      "stopRun",
      "listWorkspaces",
      "createWorkspace",
      "getUsage",
    ]);
  });

  it("let anyone create the first owner, and revoke a device by id", () => {
    expect(createOwner.auth).toBe("public");
    expect(Object.keys(revokeDevice.params.shape)).toEqual(["deviceId"]);
  });

  it("document 400 and 500 everywhere, and 401 on every route that needs a session", () => {
    for (const route of routes.slice(2)) {
      expect(route.responses, route.operationId).toHaveProperty("400");
      expect(route.responses, route.operationId).toHaveProperty("500");
      expect(route.responses, route.operationId).toHaveProperty("503");
      if (route.auth !== "public") expect(route.responses, route.operationId).toHaveProperty("401");
    }
  });
});

describe("step-up for credential changes", () => {
  const byId = new Map(routes.map((route) => [route.operationId, route]));

  it("covers exactly the operations that change sign-in credentials, enroll a machine or revoke a device or machine", () => {
    expect([...STEP_UP_OPERATIONS].sort()).toEqual(
      [
        "addPasskey",
        "confirmTotp",
        "disableTotp",
        "getPasskeyRegistrationOptions",
        "regenerateRecoveryCodes",
        "revokeDevice",
        "startTotpEnrolment",
        "createRunnerEnrollment",
        "revokeRunner",
      ].sort(),
    );
    expect(REAUTH_WINDOW_MINUTES).toBe(10);
  });

  it.each([...STEP_UP_OPERATIONS])("%s documents reauth_required and the 10-minute rule", (id) => {
    const route = byId.get(id);
    expect(route?.auth).toBe("owner");
    expect(route?.responses[401]?.description).toContain("reauth_required");
    expect(route?.description).toMatch(/10 minutes/);
  });

  it("no other route answers reauth_required", () => {
    for (const route of routes) {
      if ((STEP_UP_OPERATIONS as readonly string[]).includes(route.operationId)) continue;
      expect(route.responses[401]?.description ?? "", route.operationId).not.toContain("reauth");
    }
  });
});

describe("auth wire shapes", () => {
  const deviceKey = `dwd_${"a".repeat(43)}`;
  const deviceId = "00000000-0000-4000-8000-000000000002";
  const signInDevice = {
    device: { name: "MacBook", platform: "macos", locale: "ar" },
    credential: null,
  };

  it("checks the device key and token prefixes", () => {
    expect(DeviceCredential.safeParse({ deviceId, deviceKey }).success).toBe(true);
    expect(DeviceCredential.safeParse({ deviceId, deviceKey: "dwd_short" }).success).toBe(false);
    const tokens = {
      accessToken: `dwa_${"b".repeat(43)}`,
      accessExpiresAt: "2026-11-07T07:28:00.000Z",
      refreshToken: `dwr_${"c".repeat(43)}`,
      refreshExpiresAt: "2026-12-07T07:13:00.000Z",
    };
    expect(TokenPair.safeParse(tokens).success).toBe(true);
    expect(TokenPair.safeParse({ ...tokens, accessToken: tokens.refreshToken }).success).toBe(
      false,
    );
  });

  describe("a new password", () => {
    const messages = (value: string): string[] =>
      CreateOwnerRequest.safeParse({ ...ownerBody, password: value }).error?.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`,
      ) ?? [];
    const ownerBody = {
      fullName: "Layla Haddad",
      preferredName: "Layla",
      email: "owner@example.com",
      timezone: "Asia/Dubai",
      ...signInDevice,
    };
    // "e" + COMBINING ACUTE ACCENT: two code points that NFC joins into one "é".
    const decomposedE = "e\u0301";

    it("needs at least 12 code points", () => {
      expect(messages("a".repeat(11))).toEqual(["password: validation.passwordTooShort"]);
      expect(messages("a".repeat(12))).toEqual([]);
    });

    it("counts an emoji as one character, not two UTF-16 units", () => {
      const emoji = "🔑".repeat(12);
      expect(emoji).toHaveLength(24);
      expect(messages(emoji)).toEqual([]);
      expect(messages("🔑".repeat(11))).toEqual(["password: validation.passwordTooShort"]);
    });

    it("counts after NFC", () => {
      // 6 decomposed é (12 code points as typed) + 6 letters → 12 code points after NFC.
      expect(messages(decomposedE.repeat(6) + "a".repeat(6))).toEqual([]);
      // 6 decomposed é + 5 letters: 17 code points as typed, 11 after NFC.
      expect(messages(decomposedE.repeat(6) + "a".repeat(5))).toEqual([
        "password: validation.passwordTooShort",
      ]);
    });

    it("allows at most 1,024 code points", () => {
      expect(messages("a".repeat(1024))).toEqual([]);
      expect(messages("a".repeat(1025))).toEqual(["password: validation.passwordTooLong"]);
    });

    it("reports one issue per bound, even past the transport limit", () => {
      expect(NewPassword.safeParse("a".repeat(5000)).error?.issues).toHaveLength(1);
      expect(messages("a".repeat(5000))).toEqual(["password: validation.passwordTooLong"]);
      expect(NewPassword.safeParse("").error?.issues.map((issue) => issue.message)).toEqual([
        "validation.passwordTooShort",
      ]);
    });
  });

  it("gives ten recovery codes, no more and no fewer", () => {
    const codes = Array.from({ length: 10 }, (_, i) => `ABCDE-FGH${String(i).padStart(2, "0")}`);
    expect(RecoveryCodeSet.safeParse({ codes }).success).toBe(true);
    expect(RecoveryCodeSet.safeParse({ codes: codes.slice(1) }).success).toBe(false);
  });

  it("creates an owner with device details and a nullable setup code", () => {
    const body = {
      fullName: "Layla Haddad",
      preferredName: "Layla",
      email: "owner@example.com",
      password: "correct horse battery",
      timezone: "Asia/Dubai",
      ...signInDevice,
      setupCode: null,
    };
    expect(CreateOwnerRequest.safeParse(body).error).toBeUndefined();
    expect(CreateOwnerRequest.safeParse({ ...body, device: undefined }).success).toBe(false);
  });

  // Shapes @simplewebauthn/server v14 generates, and browsers send back (WebAuthn L3 JSON).
  it("accepts WebAuthn options with their optional members and extras", () => {
    const creation = {
      challenge: "Y2hhbGxlbmdl",
      rp: { name: "Diwan", id: "diwan.local" },
      user: { id: "dXNlcg", name: "owner@example.com", displayName: "Layla" },
      pubKeyCredParams: [
        { alg: -8, type: "public-key" },
        { alg: -7, type: "public-key" },
      ],
      timeout: 60000,
      attestation: "none",
      excludeCredentials: [{ id: "Y3JlZA", type: "public-key", transports: ["internal"] }],
      authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
      extensions: { credProps: true },
      hints: [],
      somethingNew: 1,
    };
    expect(PublicKeyCredentialCreationOptionsJSON.parse(creation)).toEqual(creation);
    const request = {
      challenge: "Y2hhbGxlbmdl",
      allowCredentials: [{ id: "Y3JlZA", type: "public-key" }],
      timeout: 60000,
      userVerification: "preferred",
      rpId: "diwan.local",
    };
    expect(PublicKeyCredentialRequestOptionsJSON.parse(request)).toEqual(request);
    expect(
      PublicKeyCredentialCreationOptionsJSON.safeParse({ ...creation, challenge: "not base64!" })
        .success,
    ).toBe(false);
  });

  it("accepts WebAuthn responses and requires their L3 members", () => {
    const registration = {
      id: "Y3JlZA",
      rawId: "Y3JlZA",
      response: {
        clientDataJSON: "eyJ9",
        attestationObject: "o2N",
        transports: ["internal", "hybrid"],
        publicKeyAlgorithm: -7,
      },
      authenticatorAttachment: "platform",
      clientExtensionResults: { credProps: { rk: true } },
      type: "public-key",
    };
    expect(RegistrationResponseJSON.parse(registration)).toEqual(registration);
    const authentication = {
      id: "Y3JlZA",
      rawId: "Y3JlZA",
      response: {
        clientDataJSON: "eyJ9",
        authenticatorData: "SZY",
        signature: "MEU",
        userHandle: "dXNlcg",
      },
      clientExtensionResults: {},
      type: "public-key",
    };
    expect(AuthenticationResponseJSON.parse(authentication)).toEqual(authentication);
    const withoutResults: Record<string, unknown> = { ...authentication };
    delete withoutResults["clientExtensionResults"];
    expect(AuthenticationResponseJSON.safeParse(withoutResults).success).toBe(false);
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
  const forbidden = { description: "Origin or host refused", schema: ApiError };

  it("a non-public route must document 401", () => {
    expect(() => defineRoute({ ...base, auth: "owner", responses: { 200: ok } })).toThrow(/401/);
    expect(() => defineRoute({ ...base, auth: "session", responses: { 200: ok } })).toThrow(/401/);
    expect(() => defineRoute({ ...base, auth: "owner", responses: { 200: ok, 401: ok } })).toThrow(
      /401/,
    );
    expect(
      defineRoute({
        ...base,
        auth: "owner",
        responses: { 200: ok, 401: unauthorized, 403: forbidden },
      }).auth,
    ).toBe("owner");
    expect(defineRoute({ ...base, responses: { 200: ok, 403: forbidden } }).auth).toBe("public");
  });

  it("refuses a request body that would drop unknown keys (docs/04 §5)", () => {
    const responses = { 200: ok, 403: forbidden };
    expect(() =>
      defineRoute({ ...base, method: "POST", body: CreateWorkspaceRequest, responses }),
    ).not.toThrow();
    expect(() =>
      defineRoute({ ...base, method: "POST", body: ProviderAccount, responses }),
    ).toThrow(/strict object/);
  });

  it("every route must document the request guard's 403", () => {
    expect(() => defineRoute({ ...base, responses: { 200: ok } })).toThrow(/403/);
    expect(() => defineRoute({ ...base, responses: { 200: ok, 403: ok } })).toThrow(/403/);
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
  it.each([
    ["/work/repo", true],
    ["C:\\work\\repo", true],
    ["d:/work/repo", true],
    ["C:work", false],
    ["\\work", false],
    ["work/repo", false],
    ["/work/\0repo", false],
  ])("validates local folders at both ends: %s → %s", (folder, valid) => {
    expect(StartRunRequest.shape.folder.safeParse(folder).success).toBe(valid);
    expect(RunSpec.shape.folder.safeParse(folder).success).toBe(valid);
  });

  it.each([
    ["AJR-147", true],
    ["RUN-12", true],
    ["AJ2-1", true],
    ["ajr-1", false],
    ["ABCDEF-1", false],
  ])("a run spec takes any work item key: %s → %s", (taskKey, valid) => {
    const spec = {
      runId: "00000000-0000-4000-8000-000000000020",
      adapter: "codex",
      providerAccountId: "00000000-0000-4000-8000-000000000009",
      workspace: "work",
      project: "ajrly",
      taskKey,
      slug: "refund-rules",
      baseBranch: "main",
      prompt: "Apply the refund rules.",
    };
    expect(RunSpec.safeParse(spec).success).toBe(valid);
  });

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

  it("refuses secret names that would replace the agent's environment or loader settings", () => {
    const named = (env: string) => RunSecret.safeParse({ env, ref: "diwan/key" }).success;
    for (const env of ["GITHUB_TOKEN", "OPENAI_API_KEY", "MY_GIT_TOKEN", "LDAP_PASSWORD"]) {
      expect(named(env), env).toBe(true);
    }
    for (const env of [
      "PATH",
      "HOME",
      "NODE_OPTIONS",
      "LC_ALL",
      "LC_",
      "XDG_CONFIG_HOME",
      "LD_PRELOAD",
      "LD_LIBRARY_PATH_64",
      "DYLD_INSERT_LIBRARIES",
      "GIT_DIR",
      "GIT_CONFIG_KEY_0",
      "GIT_CONFIG_VALUE_0",
    ]) {
      expect(named(env), env).toBe(false);
    }
  });
});

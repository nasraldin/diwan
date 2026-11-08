import { randomBytes } from "node:crypto";
import { Writable } from "node:stream";

import { AuthStatus, CreateOwnerResult, Owner } from "@diwan/contracts";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  MAC,
  OWNER,
  authHeaders,
  expectStoredRecoveryCodes,
  signUpOwner,
} from "../../test/auth.js";
import { type TestClock, createTestClock } from "../../test/clock.js";
import { createTestDatabase } from "../../test/database.js";
import { type TestServer, startTestServer } from "../../test/server.js";
import { createLogger } from "../logger.js";
import { startServer } from "../server.js";
import { isSecondOwner } from "./owner.js";

const MINUTE = 60_000;
/** Headers Tailscale serve (or any proxy) adds: the request is no longer local. */
const PROXIED = { "x-forwarded-for": "100.64.0.9" };

const servers: TestServer[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

/** A fresh server and database, with the setup code it printed. */
async function fresh(
  clock?: TestClock,
  host?: string,
  requireSetupCode?: boolean,
): Promise<{ server: TestServer; code: () => string }> {
  let printed: string | undefined;
  const started = await startTestServer({
    ...(clock === undefined ? {} : { clock }),
    ...(host === undefined ? {} : { host }),
    ...(requireSetupCode === undefined ? {} : { requireSetupCode }),
    onSetupCode: (code) => {
      printed = code;
    },
  });
  servers.push(started);
  // Requests go to loopback whatever interface the server listens on.
  const server = { ...started, url: `http://127.0.0.1:${new URL(started.url).port}` };
  return {
    server,
    code: () => {
      if (printed === undefined) throw new Error("no setup code was printed");
      return printed;
    },
  };
}

function ownerBody(overrides: Record<string, unknown> = {}) {
  return {
    fullName: OWNER.fullName,
    preferredName: OWNER.preferredName,
    email: OWNER.email,
    timezone: OWNER.timezone,
    password: OWNER.password,
    device: MAC,
    credential: null,
    ...overrides,
  };
}

function createOwner(
  server: TestServer,
  body: Record<string, unknown> = ownerBody(),
  headers: Record<string, string> = {},
): Promise<Response> {
  return fetch(`${server.url}/v1/owner`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

async function status(server: TestServer, headers: Record<string, string> = {}) {
  const response = await fetch(`${server.url}/v1/auth/status`, { headers });
  expect(response.status).toBe(200);
  const body: unknown = await response.json();
  return AuthStatus.parse(body);
}

const apiError = (code: string, issues: unknown[] = []) => ({
  code,
  issues,
  retryAfterSeconds: null,
});

describe("first run", () => {
  it("status before and after owner creation", async () => {
    const { server } = await fresh();
    expect(await status(server)).toEqual({ ownerExists: false, setupCodeRequired: false });
    expect(await status(server, PROXIED)).toEqual({ ownerExists: false, setupCodeRequired: true });
    expect((await createOwner(server)).status).toBe(201);
    expect(await status(server)).toEqual({ ownerExists: true, setupCodeRequired: false });
    expect(await status(server, PROXIED)).toEqual({ ownerExists: true, setupCodeRequired: false });
  });

  it("creates the owner and signs in on the first device", async () => {
    const { server } = await fresh();
    const response = await createOwner(server);
    expect(response.status).toBe(201);
    const body: unknown = await response.json();
    const result = CreateOwnerResult.parse(body);
    expect(result).toEqual(body);
    expect(result.owner).toMatchObject({
      fullName: OWNER.fullName,
      email: OWNER.email,
      timezone: OWNER.timezone,
      workingHours: { days: [7, 1, 2, 3, 4], start: "09:00", end: "18:00" },
      updatePreference: "balanced",
      passkeys: [],
      twoStepEnabled: false,
    });
    expect(result.device).toMatchObject({ name: MAC.name, platform: "macos", locale: "en" });
    expect(result.device.confirmedAt).not.toBeNull();
    expect(result.deviceKey).toMatch(/^dwd_/);
    expect(result.recoveryCodesLeft).toBe(10);
    expect(new Set(result.recoveryCodes.codes).size).toBe(10);
    expect(result.session).toMatchObject({ deviceId: result.device.id, idleLockMinutes: 30 });

    // The session works, and only hashes are stored.
    const me = await fetch(`${server.url}/v1/owner`, {
      headers: authHeaders(result.tokens.accessToken),
    });
    expect(me.status).toBe(200);
    const record = await server.auth.store.getOwnerRecord();
    expect(record?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(record?.recoveryCodes).toHaveLength(10);
    const stored = JSON.stringify(record);
    for (const code of result.recoveryCodes.codes) expect(stored).not.toContain(code);
    await expectStoredRecoveryCodes(server, result.recoveryCodes.codes);
    expect(stored).not.toContain(OWNER.password);
    const device = await server.auth.store.findDevice(result.device.id);
    expect(device?.keyHash).not.toBe(result.deviceKey);
  });

  it("no sign-up after the owner exists", async () => {
    const { server } = await fresh();
    expect((await createOwner(server)).status).toBe(201);
    const second = await createOwner(server, ownerBody({ email: "someone@example.com" }));
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual(apiError("owner_exists"));
    // Owner exists comes first: before the setup code and the breached-password check.
    const proxied = await createOwner(server, ownerBody({ password: "q1w2e3r4t5y6" }), PROXIED);
    expect(proxied.status).toBe(409);
    expect(await proxied.json()).toEqual(apiError("owner_exists"));
    expect((await server.auth.store.getOwnerRecord())?.email).toBe(OWNER.email);
  });

  it("two concurrent creates: one 201, one 409", async () => {
    const { server } = await fresh();
    const responses = await Promise.all([
      createOwner(server, ownerBody({ email: "first@example.com" })),
      createOwner(server, ownerBody({ email: "second@example.com" })),
    ]);
    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 409]);
    const loser = responses.find((response) => response.status === 409);
    expect(await loser?.json()).toEqual(apiError("owner_exists"));
    // The loser left nothing behind: one device, ten codes.
    expect(await server.auth.store.listDevices()).toHaveLength(1);
    expect((await server.auth.store.getOwnerRecord())?.recoveryCodes).toHaveLength(10);
  });

  it("weak and breached passwords are refused with i18n keys", async () => {
    const { server } = await fresh();
    const cases = [
      ["short", "validation.passwordTooShort"],
      ["x".repeat(1025), "validation.passwordTooLong"],
      ["q1w2e3r4t5y6", "validation.passwordBreached"],
    ] as const;
    for (const [password, message] of cases) {
      const response = await createOwner(server, ownerBody({ password }));
      expect(response.status, message).toBe(400);
      expect(await response.json()).toEqual(
        apiError("bad_request", [{ path: ["body", "password"], message }]),
      );
    }
    expect((await status(server)).ownerExists).toBe(false);
  });

  it("a proxied first-owner request needs the setup code", async () => {
    const { server, code } = await fresh();
    expect(code()).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);

    const missing = await createOwner(server, ownerBody(), PROXIED);
    expect(missing.status).toBe(403);
    expect(await missing.json()).toEqual(apiError("setup_code_required"));
    const wrong = await createOwner(server, ownerBody({ setupCode: "0000-0000-0000" }), PROXIED);
    expect(wrong.status).toBe(403);

    // The setup code is checked before the password: a wrong code reveals nothing else.
    const breached = await createOwner(
      server,
      ownerBody({ password: "q1w2e3r4t5y6", setupCode: "0000-0000-0000" }),
      PROXIED,
    );
    expect(breached.status).toBe(403);
    // A right code with a breached password is 400, and the code still works afterwards.
    const weak = await createOwner(
      server,
      ownerBody({ password: "q1w2e3r4t5y6", setupCode: code() }),
      PROXIED,
    );
    expect(weak.status).toBe(400);

    // Typed loosely: lower case, spaces for hyphens, O for 0 and I or L for 1.
    const typed = code().toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l");
    const created = await createOwner(server, ownerBody({ setupCode: typed }), PROXIED);
    expect(created.status).toBe(201);

    // A new server on a fresh database prints a new code; the old one is worthless there.
    const other = await fresh();
    const reused = await createOwner(other.server, ownerBody({ setupCode: code() }), PROXIED);
    expect(reused.status).toBe(403);
    expect(other.code()).not.toBe(code());
  });

  it("the setup code expires after 60 minutes", async () => {
    const clock = createTestClock();
    const { server, code } = await fresh(clock);
    clock.advance(59 * MINUTE);
    const early = await createOwner(server, ownerBody({ password: "short" }), PROXIED);
    expect(early.status).toBe(400);
    clock.advance(MINUTE);
    const late = await createOwner(server, ownerBody({ setupCode: code() }), PROXIED);
    expect(late.status).toBe(403);
    expect(await late.json()).toEqual(apiError("setup_code_required"));
    // A proxied client still needs a code; the operator restarts the server for a new one.
    expect(await status(server, PROXIED)).toEqual({ ownerExists: false, setupCodeRequired: true });
    // A local client needs none.
    expect((await createOwner(server)).status).toBe(201);
  });

  it("a server listening beyond loopback asks loopback requests for the setup code too", async () => {
    // A local forwarder (socat, ssh -L) adds no proxy headers, so on such a server a loopback
    // request may still come from far away.
    const { server, code } = await fresh(undefined, "0.0.0.0");
    expect(await status(server)).toEqual({ ownerExists: false, setupCodeRequired: true });
    const missing = await createOwner(server);
    expect(missing.status).toBe(403);
    expect(await missing.json()).toEqual(apiError("setup_code_required"));
    expect((await createOwner(server, ownerBody({ setupCode: code() }))).status).toBe(201);
    expect(await status(server)).toEqual({ ownerExists: true, setupCodeRequired: false });
  });

  it("with requireSetupCode (embedded mode) a loopback request needs the code too", async () => {
    // On a Mac any local process reaches loopback; only the app window gets the code (over IPC).
    const { server, code } = await fresh(undefined, undefined, true);
    expect(await status(server)).toEqual({ ownerExists: false, setupCodeRequired: true });
    const missing = await createOwner(server);
    expect(missing.status).toBe(403);
    expect(await missing.json()).toEqual(apiError("setup_code_required"));
    expect((await createOwner(server, ownerBody({ setupCode: code() }))).status).toBe(201);
  });

  it("prints no setup code when the owner already exists", async () => {
    const database = await createTestDatabase();
    const printed: string[] = [];
    const start = () =>
      startServer({
        databaseUrl: database.url,
        port: 0,
        secretKey: randomBytes(32),
        logger: createLogger("silent"),
        onSetupCode: (code) => printed.push(code),
      });
    const first = await start();
    try {
      expect(printed).toHaveLength(1);
      await signUpOwner(first);
    } finally {
      await first.close();
    }
    const second = await start();
    await second.close();
    await database.drop();
    expect(printed).toHaveLength(1);
  });

  it("getOwner returns the public owner without hashes", async () => {
    const { server } = await fresh();
    const { tokens } = await signUpOwner(server);
    const response = await fetch(`${server.url}/v1/owner`, {
      headers: authHeaders(tokens.accessToken),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(Owner.parse(body)).toEqual(body);
    for (const field of ["passwordHash", "recoveryCodes", "totp", "failedAttempts", "lockedUntil"])
      expect(body, field).not.toHaveProperty(field);
    expect(JSON.stringify(body)).not.toContain("$argon2id$");
    expect((await fetch(`${server.url}/v1/owner`)).status).toBe(401);
  });

  it("creating the owner emits no new-device notification", async () => {
    const { server } = await fresh();
    await signUpOwner(server);
    const page = await server.eventLog.list(0, 100);
    expect(page.events.filter((event) => event.type === "notification.created")).toEqual([]);
    expect(page.events).toEqual([]);
  });
});

describe("logging", () => {
  let lines: string[];
  let server: Awaited<ReturnType<typeof startServer>>;
  let code: string | undefined;
  let database: Awaited<ReturnType<typeof createTestDatabase>>;

  beforeAll(async () => {
    lines = [];
    const sink = new Writable({
      write(chunk: Buffer, _encoding, done) {
        lines.push(chunk.toString("utf8"));
        done();
      },
    });
    database = await createTestDatabase();
    server = await startServer({
      databaseUrl: database.url,
      port: 0,
      logger: createLogger("trace", sink),
      secretKey: randomBytes(32),
      onSetupCode: (printed) => {
        code = printed;
      },
    });
  });

  afterAll(async () => {
    await server.close();
    await database.drop();
  });

  it("never logs the password, setup code, recovery codes, device key or tokens", async () => {
    if (code === undefined) throw new Error("no setup code");
    const response = await fetch(`${server.url}/v1/owner`, {
      method: "POST",
      headers: { "content-type": "application/json", ...PROXIED },
      body: JSON.stringify(ownerBody({ setupCode: code })),
    });
    expect(response.status).toBe(201);
    const result = CreateOwnerResult.parse(await response.json());
    expect(lines.length).toBeGreaterThan(0);
    const log = lines.join("");
    const secrets = [
      OWNER.password,
      code,
      code.replace(/-/g, ""),
      result.deviceKey ?? "",
      result.tokens.accessToken,
      result.tokens.refreshToken,
      ...result.recoveryCodes.codes,
    ];
    for (const secret of secrets) expect(log).not.toContain(secret);
  });
});

describe("isSecondOwner", () => {
  const pgError = (fields: Record<string, string>) => Object.assign(new Error("pg"), fields);

  it("is the owner singleton refusing a second row, also as the cause of a query error", () => {
    const singleton = pgError({ code: "23505", table: "owner", constraint: "owner_pkey" });
    expect(isSecondOwner(singleton)).toBe(true);
    expect(isSecondOwner(new Error("query failed", { cause: singleton }))).toBe(true);
    expect(
      isSecondOwner(pgError({ code: "23514", table: "owner", constraint: "owner_single_row" })),
    ).toBe(true);
  });

  it("is not any other unique violation on the owner table", () => {
    expect(
      isSecondOwner(
        pgError({ code: "23505", table: "owner", constraint: "owner_owner_id_unique" }),
      ),
    ).toBe(false);
    expect(
      isSecondOwner(pgError({ code: "23505", table: "devices", constraint: "devices_pkey" })),
    ).toBe(false);
    expect(isSecondOwner(new Error("other"))).toBe(false);
  });
});

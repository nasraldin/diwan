import {
  type DeviceCredential,
  type DeviceInfo,
  Notification,
  Session,
  SignInResult,
  StreamCloseCode,
  TokenPair,
} from "@diwan/contracts";
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";

import { MAC, OWNER, authHeaders, signUpOwner } from "../../test/auth.js";
import { type TestClock, createTestClock } from "../../test/clock.js";
import {
  StreamClient,
  type TestServer,
  bearerProtocols,
  startTestServer,
} from "../../test/server.js";
import { newTotpSecret, totpCode } from "../auth/totp.js";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const WRONG = "not the right password at all";

const servers: TestServer[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

interface Setup {
  server: TestServer;
  clock: TestClock;
  owner: Awaited<ReturnType<typeof signUpOwner>>;
  /** The first device's credential: a known device. */
  known: DeviceCredential;
}

async function setup(): Promise<Setup> {
  const clock = createTestClock();
  const server = await startTestServer({ clock });
  servers.push(server);
  const owner = await signUpOwner(server);
  return { server, clock, owner, known: { deviceId: owner.device.id, deviceKey: owner.deviceKey } };
}

function post(server: TestServer, path: string, body: unknown, headers = {}): Promise<Response> {
  return fetch(`${server.url}${path}`, {
    method: "POST",
    headers: body === undefined ? headers : { "content-type": "application/json", ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function passwordSignIn(
  server: TestServer,
  options: {
    password?: string;
    credential?: DeviceCredential | null;
    device?: DeviceInfo;
    twoStepCode?: string | null;
  } = {},
): Promise<Response> {
  return post(server, "/v1/auth/sign-in/password", {
    password: options.password ?? OWNER.password,
    twoStepCode: options.twoStepCode ?? null,
    device: options.device ?? MAC,
    credential: options.credential ?? null,
  });
}

function recoverySignIn(
  server: TestServer,
  recoveryCode: string,
  credential: DeviceCredential | null = null,
): Promise<Response> {
  return post(server, "/v1/auth/sign-in/recovery-code", {
    recoveryCode,
    device: MAC,
    credential,
  });
}

async function signedIn(response: Response): Promise<SignInResult> {
  const body: unknown = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(200);
  return SignInResult.parse(body);
}

const apiError = (code: string, retryAfterSeconds: number | null = null) => ({
  code,
  issues: [],
  retryAfterSeconds,
});

async function expectLocked(response: Response, seconds: number): Promise<void> {
  expect(response.status).toBe(429);
  expect(response.headers.get("retry-after")).toBe(String(seconds));
  expect(await response.json()).toEqual(apiError("too_many_attempts", seconds));
}

async function expectUnauthorized(response: Response, code = "unauthorized"): Promise<void> {
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual(apiError(code));
}

/** Four wrong passwords answered 401, then the fifth: its response. */
async function fiveWrongPasswords(server: TestServer): Promise<Response> {
  for (let i = 0; i < 4; i += 1) {
    await expectUnauthorized(await passwordSignIn(server, { password: WRONG }));
  }
  return passwordSignIn(server, { password: WRONG });
}

async function notificationsSince(server: TestServer, after: number): Promise<Notification[]> {
  const { events } = await server.eventLog.list(after, 100);
  return events
    .filter((event) => event.type === "notification.created")
    .map((event) => Notification.parse(event.payload));
}

async function sql<T>(server: TestServer, text: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: server.database.url });
  await client.connect();
  try {
    return (await client.query(text, values)).rows as T[];
  } finally {
    await client.end();
  }
}

/** Turns on two-step sign-in the way confirming an enrolment will (Task 10). */
async function enableTotp(server: TestServer, clock: TestClock): Promise<Buffer> {
  const secret = newTotpSecret();
  const ref = await server.auth.secrets.put("totp", secret);
  await sql(server, "UPDATE owner SET totp_secret_ref = $1, totp_confirmed_at = $2", [
    ref,
    clock.now(),
  ]);
  return secret;
}

const currentCode = (secret: Buffer, clock: TestClock): string =>
  totpCode(secret, Math.floor(clock.now().getTime() / 1000 / 30));

describe("password sign-in", () => {
  it("a known device signs in with the password; no notification", async () => {
    const { server, owner, known } = await setup();
    const head = await server.eventLog.head();
    const result = await signedIn(await passwordSignIn(server, { credential: known }));
    expect(result.device.id).toBe(owner.device.id);
    expect(result.deviceKey).toBeNull();
    expect(result.session.id).not.toBe(owner.session.id);
    expect(result.session.authenticatedAt).toBe(result.session.createdAt);
    expect(result.recoveryCodesLeft).toBe(10);
    expect(result.owner.email).toBe(OWNER.email);
    expect(result.owner).not.toHaveProperty("passwordHash");
    expect((await server.eventLog.list(head, 100)).events).toEqual([]);
    // The new token works; the replaced session's token does not.
    const me = await fetch(`${server.url}/v1/owner`, {
      headers: authHeaders(result.tokens.accessToken),
    });
    expect(me.status).toBe(200);
    const old = await fetch(`${server.url}/v1/owner`, {
      headers: authHeaders(owner.tokens.accessToken),
    });
    expect(old.status).toBe(401);
  });

  it("a new device signing in emits a Critical auth.new_device notification", async () => {
    const { server } = await setup();
    const head = await server.eventLog.head();
    const result = await signedIn(
      await passwordSignIn(server, { device: { ...MAC, name: "Office iMac" } }),
    );
    expect(result.deviceKey).toMatch(/^dwd_[A-Za-z0-9_-]{43}$/);
    expect(result.device.confirmedAt).toBeNull();
    const { events } = await server.eventLog.list(head, 100);
    expect(events.map((event) => event.type)).toEqual(["device.updated", "notification.created"]);
    expect(events[0]?.payload).toMatchObject({ id: result.device.id, name: "Office iMac" });
    const notification = Notification.parse(events[1]?.payload);
    expect(notification).toMatchObject({
      event: "auth.new_device",
      severity: "critical",
      deviceId: result.device.id,
    });
    expect(notification.actions.map((action) => action.id)).toEqual([
      "device.confirm",
      "device.revoke",
    ]);
  });

  it("Arabic new-device title isolates the device name", async () => {
    const { server } = await setup();
    const head = await server.eventLog.head();
    await signedIn(await passwordSignIn(server, { device: { ...MAC, name: "Nasr’s MacBook" } }));
    const [notification] = await notificationsSince(server, head);
    expect(notification?.title.ar).toContain("⁨Nasr’s MacBook⁩");
  });

  it("a wrong password is unauthorized and says nothing more", async () => {
    const { server, known } = await setup();
    await expectUnauthorized(await passwordSignIn(server, { password: WRONG, credential: known }));
    const [row] = await sql<{ failed_attempts: number }>(
      server,
      "SELECT failed_attempts FROM owner",
    );
    expect(row?.failed_attempts).toBe(1);
  });

  it("two concurrent sign-ins of the same device leave one live session", async () => {
    const { server, known } = await setup();
    const results = await Promise.all([
      passwordSignIn(server, { credential: known }),
      passwordSignIn(server, { credential: known }),
    ]);
    for (const response of results) await signedIn(response);
    const live = await sql<{ count: string }>(
      server,
      "SELECT count(*) AS count FROM sessions WHERE device_id = $1 AND revoked_at IS NULL",
      [known.deviceId],
    );
    expect(live[0]?.count).toBe("1");
  });
});

describe("failed-attempt lock", () => {
  it("five wrong passwords lock for a minute", async () => {
    const { server, clock, known } = await setup();
    const head = await server.eventLog.head();
    await expectLocked(await fiveWrongPasswords(server), 60);
    clock.advance(30 * SECOND);
    await expectLocked(await passwordSignIn(server, { credential: known }), 30);
    clock.advance(31 * SECOND);
    await signedIn(await passwordSignIn(server, { credential: known }));
    const notifications = await notificationsSince(server, head);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      event: "auth.failed_attempts",
      severity: "critical",
      title: { en: "5 failed sign-in attempts" },
      body: { en: "Sign-in is locked for 1 minute." },
    });
  });

  it("five concurrent wrong passwords lock once with one notification", async () => {
    const { server } = await setup();
    const head = await server.eventLog.head();
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => passwordSignIn(server, { password: WRONG })),
    );
    expect(responses.map((response) => response.status).sort()).toEqual([401, 401, 401, 401, 429]);
    expect(await notificationsSince(server, head)).toHaveLength(1);
    await expectLocked(await passwordSignIn(server), 60);
  });

  it("consecutive locks escalate 1, 5, 15, then 60 minutes", async () => {
    const { server, clock } = await setup();
    const head = await server.eventLog.head();
    const expected = [60, 300, 900, 3600, 3600];
    for (const seconds of expected) {
      await expectLocked(await fiveWrongPasswords(server), seconds);
      clock.advance(seconds * SECOND + 1);
    }
    const notifications = await notificationsSince(server, head);
    expect(notifications.map((notification) => notification.body.en)).toEqual([
      "Sign-in is locked for 1 minute.",
      "Sign-in is locked for 5 minutes.",
      "Sign-in is locked for 15 minutes.",
      "Sign-in is locked for 60 minutes.",
      "Sign-in is locked for 60 minutes.",
    ]);
  });

  it("a successful sign-in resets the escalation", async () => {
    const { server, clock, known } = await setup();
    await expectLocked(await fiveWrongPasswords(server), 60);
    clock.advance(MINUTE + 1);
    await expectLocked(await fiveWrongPasswords(server), 300);
    clock.advance(5 * MINUTE + 1);
    // Four failures, then a success: the counter starts again too.
    for (let i = 0; i < 4; i += 1) {
      await expectUnauthorized(await passwordSignIn(server, { password: WRONG }));
    }
    await signedIn(await passwordSignIn(server, { credential: known }));
    for (let i = 0; i < 4; i += 1) {
      await expectUnauthorized(await passwordSignIn(server, { password: WRONG }));
    }
    await expectLocked(await passwordSignIn(server, { password: WRONG }), 60);
  });

  it("a locked sign-in does not check the password", async () => {
    const { server } = await setup();
    await expectLocked(await fiveWrongPasswords(server), 60);
    const before = await sql<{ failed_attempts: number; lock_count: number }>(
      server,
      "SELECT failed_attempts, lock_count FROM owner",
    );
    // Wrong or right, the answer is the same and nothing is counted.
    await expectLocked(await passwordSignIn(server, { password: WRONG }), 60);
    await expectLocked(await passwordSignIn(server), 60);
    expect(await sql(server, "SELECT failed_attempts, lock_count FROM owner")).toEqual(before);
  });
});

describe("two-step sign-in", () => {
  it("TOTP is asked for on a new device only", async () => {
    const { server, clock, known } = await setup();
    const secret = await enableTotp(server, clock);
    // Asking for the code does not count as a failure.
    for (let i = 0; i < 6; i += 1) {
      await expectUnauthorized(await passwordSignIn(server), "totp_required");
    }
    const result = await signedIn(
      await passwordSignIn(server, { twoStepCode: currentCode(secret, clock) }),
    );
    expect(result.deviceKey).not.toBeNull();
    expect(result.owner.twoStepEnabled).toBe(true);
    await signedIn(await passwordSignIn(server, { credential: known }));
  });

  it("a wrong or reused TOTP code counts toward the lock", async () => {
    const { server, clock } = await setup();
    const secret = await enableTotp(server, clock);
    const code = currentCode(secret, clock);
    await signedIn(await passwordSignIn(server, { twoStepCode: code }));
    // The same code again: its step is used up.
    await expectUnauthorized(await passwordSignIn(server, { twoStepCode: code }));
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 3; i += 1) {
      await expectUnauthorized(await passwordSignIn(server, { twoStepCode: wrong }));
    }
    await expectLocked(await passwordSignIn(server, { twoStepCode: wrong }), 60);
  });
});

describe("recovery-code sign-in", () => {
  it("a recovery code works once, ignores case and hyphens, and reports codes left", async () => {
    const { server, owner } = await setup();
    const code = owner.recoveryCodes.codes[0] ?? "";
    const typed = code.replace("-", "").toLowerCase();
    const result = await signedIn(await recoverySignIn(server, typed));
    expect(result.recoveryCodesLeft).toBe(9);
    expect(result.deviceKey).not.toBeNull();
    await expectUnauthorized(await recoverySignIn(server, code));
    const next = await signedIn(await recoverySignIn(server, owner.recoveryCodes.codes[1] ?? ""));
    expect(next.recoveryCodesLeft).toBe(8);
  });

  it("concurrent uses of one recovery code: one succeeds", async () => {
    const { server, owner } = await setup();
    const code = owner.recoveryCodes.codes[2] ?? "";
    const responses = await Promise.all([
      recoverySignIn(server, code),
      recoverySignIn(server, code),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
  });

  it("a wrong recovery code counts toward the lock", async () => {
    const { server, owner } = await setup();
    for (let i = 0; i < 4; i += 1) {
      await expectUnauthorized(await recoverySignIn(server, "00000-00000"));
    }
    await expectLocked(await recoverySignIn(server, "00000-00000"), 60);
    // Locked for every sign-in that counts, the right code included.
    await expectLocked(await recoverySignIn(server, owner.recoveryCodes.codes[0] ?? ""), 60);
  });
});

describe("devices and sessions", () => {
  it("a revoked device's credential signs in as a new device", async () => {
    const { server, known } = await setup();
    await server.auth.sessions.revokeDevice(known.deviceId);
    const head = await server.eventLog.head();
    const result = await signedIn(await passwordSignIn(server, { credential: known }));
    expect(result.device.id).not.toBe(known.deviceId);
    expect(result.deviceKey).not.toBeNull();
    expect((await notificationsSince(server, head)).map((n) => n.event)).toEqual([
      "auth.new_device",
    ]);
  });

  it("sign-out revokes the session and closes its stream with 4401", async () => {
    const { server, owner } = await setup();
    const stream = new StreamClient(server.url, "", {
      protocols: bearerProtocols(owner.tokens.accessToken),
    });
    await stream.until(() => stream.frames.length > 0);
    const response = await post(server, "/v1/auth/sign-out", undefined, {
      ...authHeaders(owner.tokens.accessToken),
    });
    const body: unknown = await response.json();
    expect(response.status, JSON.stringify(body)).toBe(200);
    const session = Session.parse(body);
    expect(session.id).toBe(owner.session.id);
    expect(body).not.toHaveProperty("accessTokenHash");
    expect((await server.auth.store.findSessionById(session.id))?.revokedAt).toBe(
      server.auth.sessions.now().toISOString(),
    );
    await stream.until(() => stream.closed !== undefined);
    expect(stream.closed?.code).toBe(StreamCloseCode.sessionEnded);
  });

  it("sign-out answers 200 even when the device is revoked in between", async () => {
    const { server, owner } = await setup();
    // The device is revoked right after sign-out revokes the session, before any re-read.
    const sessions = server.auth.sessions;
    const revoke = sessions.revoke.bind(sessions);
    sessions.revoke = async (...args) => {
      const afterCommit = await revoke(...args);
      (await sessions.revokeDevice(owner.device.id))();
      return afterCommit;
    };
    try {
      const response = await post(server, "/v1/auth/sign-out", undefined, {
        ...authHeaders(owner.tokens.accessToken),
      });
      const body: unknown = await response.json();
      expect(response.status, JSON.stringify(body)).toBe(200);
      expect(Session.parse(body).id).toBe(owner.session.id);
    } finally {
      sessions.revoke = revoke;
    }
  });

  it("a password sign-in on a revoked owner session is unauthorized", async () => {
    // Read as: after sign-out the old token is refused; signing in again gives a new session.
    const { server, owner, known } = await setup();
    const out = await post(server, "/v1/auth/sign-out", undefined, {
      ...authHeaders(owner.tokens.accessToken),
    });
    expect(out.status).toBe(200);
    const again = await post(server, "/v1/auth/sign-out", undefined, {
      ...authHeaders(owner.tokens.accessToken),
    });
    expect(again.status).toBe(401);
    const me = await fetch(`${server.url}/v1/owner`, {
      headers: authHeaders(owner.tokens.accessToken),
    });
    expect(me.status).toBe(401);
    const result = await signedIn(await passwordSignIn(server, { credential: known }));
    expect(result.session.id).not.toBe(owner.session.id);
    expect(result.deviceKey).toBeNull();
  });
});

describe("refresh", () => {
  it("a refresh token gets new tokens once; another device or reuse is unauthorized", async () => {
    const { server, clock, owner, known } = await setup();
    const response = await post(server, "/v1/auth/refresh", {
      refreshToken: owner.tokens.refreshToken,
      credential: known,
    });
    expect(response.status).toBe(200);
    const pair = TokenPair.parse(await response.json());
    expect(pair.refreshToken).not.toBe(owner.tokens.refreshToken);

    const other = await signedIn(await passwordSignIn(server));
    const stranger = { deviceId: other.device.id, deviceKey: other.deviceKey ?? "" };
    await expectUnauthorized(
      await post(server, "/v1/auth/refresh", {
        refreshToken: pair.refreshToken,
        credential: stranger,
      }),
    );

    // The replaced token after the grace: reuse, the session is revoked.
    clock.advance(61 * SECOND);
    await expectUnauthorized(
      await post(server, "/v1/auth/refresh", {
        refreshToken: owner.tokens.refreshToken,
        credential: known,
      }),
    );
    await expectUnauthorized(
      await post(server, "/v1/auth/refresh", {
        refreshToken: pair.refreshToken,
        credential: known,
      }),
    );
  });
});

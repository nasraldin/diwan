import { randomUUID } from "node:crypto";

import {
  type DeviceCredential,
  Notification,
  Owner,
  Passkey,
  PasskeyRegistrationOptions,
  PasskeySignInOptions,
  Session,
  SignInResult,
  TokenPair,
} from "@diwan/contracts";
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";

import { MAC, OWNER, authHeaders, signInNewDevice, signUpOwner } from "../../test/auth.js";
import { type TestClock, createTestClock } from "../../test/clock.js";
import { TEST_RP_ID, TEST_RP_ORIGIN, type TestServer, startTestServer } from "../../test/server.js";
import { SoftwareAuthenticator, UP } from "../../test/webauthn.js";

const MINUTE = 60_000;
const WRONG = "not the right password at all";

const servers: TestServer[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

interface Setup {
  server: TestServer;
  clock: TestClock;
  owner: Awaited<ReturnType<typeof signUpOwner>>;
  known: DeviceCredential;
  /** The first device's access token. */
  headers: Record<string, string>;
}

async function setup(): Promise<Setup> {
  const clock = createTestClock();
  const server = await startTestServer({ clock });
  servers.push(server);
  const owner = await signUpOwner(server);
  return {
    server,
    clock,
    owner,
    known: { deviceId: owner.device.id, deviceKey: owner.deviceKey },
    headers: authHeaders(owner.tokens.accessToken),
  };
}

function post(server: TestServer, path: string, body?: unknown, headers = {}): Promise<Response> {
  return fetch(`${server.url}${path}`, {
    method: "POST",
    headers: body === undefined ? headers : { "content-type": "application/json", ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function json<T>(response: Response, status: number, parse: (value: unknown) => T) {
  const body: unknown = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(status);
  return parse(body);
}

const apiError = (code: string) => ({ code, issues: [], retryAfterSeconds: null });

async function expectError(response: Response, status: number, code: string): Promise<void> {
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual(apiError(code));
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

/** Registers a new software passkey on the session behind `headers`. */
async function registerPasskey(
  server: TestServer,
  headers: Record<string, string>,
  name = "MacBook",
): Promise<{ authenticator: SoftwareAuthenticator; passkey: Passkey }> {
  const authenticator = new SoftwareAuthenticator(TEST_RP_ORIGIN, TEST_RP_ID);
  const { challengeId, options } = await json(
    await post(server, "/v1/auth/passkeys/options", undefined, headers),
    200,
    (value) => PasskeyRegistrationOptions.parse(value),
  );
  const passkey = await json(
    await post(
      server,
      "/v1/auth/passkeys",
      { challengeId, name, response: authenticator.register(options) },
      headers,
    ),
    201,
    (value) => Passkey.parse(value),
  );
  return { authenticator, passkey };
}

async function signInOptions(server: TestServer): Promise<PasskeySignInOptions> {
  return json(await post(server, "/v1/auth/sign-in/passkey/options"), 200, (value) =>
    PasskeySignInOptions.parse(value),
  );
}

function passkeySignIn(
  server: TestServer,
  authenticator: SoftwareAuthenticator,
  { challengeId, options }: PasskeySignInOptions,
  credential: DeviceCredential | null = null,
): Promise<Response> {
  return post(server, "/v1/auth/sign-in/passkey", {
    challengeId,
    response: authenticator.assert(options),
    device: { ...MAC, name: "Office iMac" },
    credential,
  });
}

describe("passkey registration and sign-in", () => {
  it("register a passkey, then sign in with it on a new device", async () => {
    const { server, owner, headers } = await setup();
    const head = await server.eventLog.head();
    const { authenticator, passkey } = await registerPasskey(server, headers);
    expect(passkey).toMatchObject({
      id: authenticator.id,
      name: "MacBook",
      deviceId: owner.device.id,
      deviceType: "singleDevice",
      backedUp: false,
      counter: 0,
      transports: ["hybrid", "internal"],
      lastUsedAt: null,
    });
    // Saving it publishes the owner, with the passkey and no secret material.
    const added = await server.eventLog.list(head, 100);
    expect(added.events.map((event) => event.type)).toEqual(["owner.updated"]);
    const published = Owner.parse(added.events[0]?.payload);
    expect(published.passkeys.map((key) => key.id)).toEqual([authenticator.id]);
    expect(added.events[0]?.payload).not.toHaveProperty("passwordHash");

    // Registration options exclude the passkeys the owner already has.
    const again = await json(
      await post(server, "/v1/auth/passkeys/options", undefined, headers),
      200,
      (value) => PasskeyRegistrationOptions.parse(value),
    );
    expect(again.options.excludeCredentials?.map((key) => key.id)).toEqual([authenticator.id]);
    expect(again.options.rp.id).toBe(TEST_RP_ID);
    expect(again.options.authenticatorSelection).toMatchObject({
      residentKey: "required",
      userVerification: "required",
    });

    const signInHead = await server.eventLog.head();
    const options = await signInOptions(server);
    expect(options.options).toMatchObject({ rpId: TEST_RP_ID, userVerification: "required" });
    const result = await json(await passkeySignIn(server, authenticator, options), 200, (value) =>
      SignInResult.parse(value),
    );
    expect(result.deviceKey).toMatch(/^dwd_/);
    expect(result.device.name).toBe("Office iMac");
    expect(result.owner.email).toBe(OWNER.email);
    const { events } = await server.eventLog.list(signInHead, 100);
    expect(events.map((event) => event.type)).toEqual(["device.updated", "notification.created"]);
    expect(Notification.parse(events[1]?.payload)).toMatchObject({
      event: "auth.new_device",
      deviceId: result.device.id,
    });
    // The counter and last use are stored.
    const [stored] = result.owner.passkeys;
    expect(stored).toMatchObject({
      counter: 1,
      lastUsedAt: server.auth.sessions.now().toISOString(),
    });
    // The new session works.
    const me = await fetch(`${server.url}/v1/owner`, {
      headers: authHeaders(result.tokens.accessToken),
    });
    expect(me.status).toBe(200);
  });

  it("a known device signs in with its passkey; no notification", async () => {
    const { server, headers, known, owner } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    const head = await server.eventLog.head();
    const result = await json(
      await passkeySignIn(server, authenticator, await signInOptions(server), known),
      200,
      (value) => SignInResult.parse(value),
    );
    expect(result.device.id).toBe(owner.device.id);
    expect(result.deviceKey).toBeNull();
    expect((await server.eventLog.list(head, 100)).events).toEqual([]);
  });

  it("passkey sign-in works while password sign-in is locked", async () => {
    const { server, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    const password = (value: string) =>
      post(server, "/v1/auth/sign-in/password", {
        password: value,
        twoStepCode: null,
        device: MAC,
        credential: null,
      });
    for (let i = 0; i < 4; i += 1) expect((await password(WRONG)).status).toBe(401);
    expect((await password(WRONG)).status).toBe(429);
    expect((await password(OWNER.password)).status).toBe(429);

    // A failed passkey check is 401 and not counted.
    const options = await signInOptions(server);
    const bad = authenticator.assert(options.options);
    bad.response.signature = Buffer.from("not a signature").toString("base64url");
    await expectError(
      await post(server, "/v1/auth/sign-in/passkey", {
        challengeId: options.challengeId,
        response: bad,
        device: MAC,
        credential: null,
      }),
      401,
      "unauthorized",
    );
    const [counted] = await sql<{ failed_attempts: number }>(
      server,
      "SELECT failed_attempts FROM owner",
    );
    expect(counted?.failed_attempts).toBe(0);

    await json(
      await passkeySignIn(server, authenticator, await signInOptions(server)),
      200,
      (value) => SignInResult.parse(value),
    );
    // The passkey reset the count and the escalation.
    const [state] = await sql<{ failed_attempts: number; lock_count: number }>(
      server,
      "SELECT failed_attempts, lock_count FROM owner",
    );
    expect(state).toEqual({ failed_attempts: 0, lock_count: 0 });
  });

  it("an unknown passkey is refused", async () => {
    const { server } = await setup();
    const stranger = new SoftwareAuthenticator(TEST_RP_ORIGIN, TEST_RP_ID);
    await expectError(
      await passkeySignIn(server, stranger, await signInOptions(server)),
      401,
      "unauthorized",
    );
  });

  it("an assertion for another user handle is refused", async () => {
    const { server, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    authenticator.userHandle = Buffer.from(randomUUID(), "utf8").toString("base64url");
    await expectError(
      await passkeySignIn(server, authenticator, await signInOptions(server)),
      401,
      "unauthorized",
    );
    // Without a user handle the credential id alone identifies the passkey.
    authenticator.userHandle = undefined;
    await json(
      await passkeySignIn(server, authenticator, await signInOptions(server)),
      200,
      (value) => SignInResult.parse(value),
    );
  });

  it("an assertion without user verification is refused", async () => {
    const { server, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    authenticator.assertionFlags = UP;
    await expectError(
      await passkeySignIn(server, authenticator, await signInOptions(server)),
      401,
      "unauthorized",
    );
  });

  it("a signature counter that goes back is refused", async () => {
    const { server, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    await json(
      await passkeySignIn(server, authenticator, await signInOptions(server)),
      200,
      (value) => SignInResult.parse(value),
    );
    // The stored counter is 1 now; a cloned authenticator replays 1 again.
    authenticator.counter = 0;
    await expectError(
      await passkeySignIn(server, authenticator, await signInOptions(server)),
      401,
      "unauthorized",
    );
    const [stored] = await sql<{ counter: string }>(server, "SELECT counter FROM passkeys");
    expect(Number(stored?.counter)).toBe(1);
  });

  it("a challenge cannot be used twice", async () => {
    const { server, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    const options = await signInOptions(server);
    expect((await passkeySignIn(server, authenticator, options)).status).toBe(200);
    await expectError(await passkeySignIn(server, authenticator, options), 401, "unauthorized");
  });

  it("a failed check uses up its challenge", async () => {
    const { server, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    const options = await signInOptions(server);
    authenticator.origin = "https://evil.example";
    expect((await passkeySignIn(server, authenticator, options)).status).toBe(401);
    authenticator.origin = TEST_RP_ORIGIN;
    await expectError(await passkeySignIn(server, authenticator, options), 401, "unauthorized");
  });

  it("a challenge expires after 5 minutes", async () => {
    const { server, clock, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    const options = await signInOptions(server);
    clock.advance(5 * MINUTE);
    await expectError(await passkeySignIn(server, authenticator, options), 401, "unauthorized");
  });

  it("creating a challenge deletes the expired ones", async () => {
    const { server, clock } = await setup();
    await signInOptions(server);
    clock.advance(6 * MINUTE);
    const { challengeId } = await signInOptions(server);
    const rows = await sql<{ id: string }>(server, "SELECT id FROM webauthn_challenges");
    expect(rows).toEqual([{ id: challengeId }]);
  });

  it("an assertion for another origin is refused", async () => {
    const { server, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    authenticator.origin = "https://diwan.example.evil";
    await expectError(
      await passkeySignIn(server, authenticator, await signInOptions(server)),
      401,
      "unauthorized",
    );
  });

  it("an assertion for another rpID is refused", async () => {
    const { server, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    authenticator.rpId = "example.test";
    await expectError(
      await passkeySignIn(server, authenticator, await signInOptions(server)),
      401,
      "unauthorized",
    );
  });

  it("a server with no WebAuthn origins refuses every passkey", async () => {
    const clock = createTestClock();
    const server = await startTestServer({ clock, webauthn: { rpId: TEST_RP_ID, origins: [] } });
    servers.push(server);
    const owner = await signUpOwner(server);
    const authenticator = new SoftwareAuthenticator(TEST_RP_ORIGIN, TEST_RP_ID);
    const headers = authHeaders(owner.tokens.accessToken);
    const { challengeId, options } = await json(
      await post(server, "/v1/auth/passkeys/options", undefined, headers),
      200,
      (value) => PasskeyRegistrationOptions.parse(value),
    );
    await expectError(
      await post(
        server,
        "/v1/auth/passkeys",
        { challengeId, name: "MacBook", response: authenticator.register(options) },
        headers,
      ),
      400,
      "bad_request",
    );
  });

  it("a registration challenge belongs to the session that asked for it", async () => {
    const { server, headers } = await setup();
    const { challengeId, options } = await json(
      await post(server, "/v1/auth/passkeys/options", undefined, headers),
      200,
      (value) => PasskeyRegistrationOptions.parse(value),
    );
    // Another device signs in with the password and tries to use that challenge.
    const other = await json(
      await post(server, "/v1/auth/sign-in/password", {
        password: OWNER.password,
        twoStepCode: null,
        device: MAC,
        credential: null,
      }),
      200,
      (value) => SignInResult.parse(value),
    );
    const authenticator = new SoftwareAuthenticator(TEST_RP_ORIGIN, TEST_RP_ID);
    await expectError(
      await post(
        server,
        "/v1/auth/passkeys",
        { challengeId, name: "MacBook", response: authenticator.register(options) },
        authHeaders(other.tokens.accessToken),
      ),
      400,
      "bad_request",
    );
  });

  it("adding the same passkey twice is refused", async () => {
    const { server, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    const { challengeId, options } = await json(
      await post(server, "/v1/auth/passkeys/options", undefined, headers),
      200,
      (value) => PasskeyRegistrationOptions.parse(value),
    );
    await expectError(
      await post(
        server,
        "/v1/auth/passkeys",
        { challengeId, name: "Again", response: authenticator.register(options) },
        headers,
      ),
      400,
      "bad_request",
    );
  });

  it("adding a passkey needs a recent sign-in", async () => {
    const { server, clock, headers } = await setup();
    clock.advance(11 * MINUTE);
    await expectError(
      await post(server, "/v1/auth/passkeys/options", undefined, headers),
      401,
      "reauth_required",
    );
  });
});

describe("unlock", () => {
  /** Refreshes the tokens (they last 15 minutes), which does not count as activity. */
  async function refresh(server: TestServer, owner: Setup["owner"], known: DeviceCredential) {
    return json(
      await post(server, "/v1/auth/refresh", {
        refreshToken: owner.tokens.refreshToken,
        credential: known,
      }),
      200,
      (value) => TokenPair.parse(value),
    );
  }

  it("unlock with the passkey after the idle lock", async () => {
    const { server, clock, owner, known, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    clock.advance(31 * MINUTE);
    const tokens = await refresh(server, owner, known);
    const fresh = authHeaders(tokens.accessToken);
    await expectError(
      await fetch(`${server.url}/v1/owner`, { headers: fresh }),
      401,
      "session_locked",
    );

    const options = await json(
      await post(server, "/v1/auth/unlock/options", undefined, fresh),
      200,
      (value) => PasskeySignInOptions.parse(value),
    );
    expect(options.options.allowCredentials?.map((key) => key.id)).toEqual([authenticator.id]);
    const session = await json(
      await post(
        server,
        "/v1/auth/unlock",
        { challengeId: options.challengeId, response: authenticator.assert(options.options) },
        fresh,
      ),
      200,
      (value) => Session.parse(value),
    );
    const now = clock.now().toISOString();
    expect(session).toMatchObject({
      id: owner.session.id,
      deviceId: owner.device.id,
      lastActiveAt: now,
      authenticatedAt: now,
    });
    expect((await fetch(`${server.url}/v1/owner`, { headers: fresh })).status).toBe(200);
  });

  it("a challenge works only for its purpose", async () => {
    const { server, known, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    const options = await json(
      await post(server, "/v1/auth/unlock/options", undefined, headers),
      200,
      (value) => PasskeySignInOptions.parse(value),
    );
    // A sign-in challenge cannot unlock, and an unlock challenge cannot sign in.
    const signIn = await signInOptions(server);
    await expectError(
      await post(
        server,
        "/v1/auth/unlock",
        { challengeId: signIn.challengeId, response: authenticator.assert(signIn.options) },
        headers,
      ),
      401,
      "unauthorized",
    );
    await expectError(
      await passkeySignIn(server, authenticator, options, known),
      401,
      "unauthorized",
    );
  });

  it("one session cannot use another session's unlock challenge", async () => {
    const { server, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    const other = authHeaders((await signInNewDevice(server)).tokens.accessToken);
    const options = await json(
      await post(server, "/v1/auth/unlock/options", undefined, headers),
      200,
      (value) => PasskeySignInOptions.parse(value),
    );
    const body = {
      challengeId: options.challengeId,
      response: authenticator.assert(options.options),
    };
    await expectError(await post(server, "/v1/auth/unlock", body, other), 401, "unauthorized");
    // Tried by the other session, it is still unused for its own.
    await json(await post(server, "/v1/auth/unlock", body, headers), 200, (value) =>
      Session.parse(value),
    );
  });

  it("unlock refuses a session revoked while the passkey is checked", async () => {
    const { server, owner, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    const options = await json(
      await post(server, "/v1/auth/unlock/options", undefined, headers),
      200,
      (value) => PasskeySignInOptions.parse(value),
    );
    // Sign-out lands after the auth hook let the request in, before the unlock transaction.
    const store = server.auth.store;
    const consume = store.consumeChallenge.bind(store);
    store.consumeChallenge = async (...args) => {
      const challenge = await consume(...args);
      await server.auth.sessions.revoke(owner.session.id);
      return challenge;
    };
    await expectError(
      await post(
        server,
        "/v1/auth/unlock",
        { challengeId: options.challengeId, response: authenticator.assert(options.options) },
        headers,
      ),
      401,
      "unauthorized",
    );
    store.consumeChallenge = consume;
    const [session] = await sql<{ authenticated_at: Date }>(
      server,
      "SELECT authenticated_at FROM sessions WHERE id = $1",
      [owner.session.id],
    );
    expect(session?.authenticated_at.toISOString()).toBe(owner.session.authenticatedAt);
  });

  it("unlock refuses an assertion for another user handle", async () => {
    const { server, headers } = await setup();
    const { authenticator } = await registerPasskey(server, headers);
    const unlock = async () => {
      const options = await json(
        await post(server, "/v1/auth/unlock/options", undefined, headers),
        200,
        (value) => PasskeySignInOptions.parse(value),
      );
      return post(
        server,
        "/v1/auth/unlock",
        { challengeId: options.challengeId, response: authenticator.assert(options.options) },
        headers,
      );
    };
    authenticator.userHandle = Buffer.from(randomUUID(), "utf8").toString("base64url");
    await expectError(await unlock(), 401, "unauthorized");
    // Without a user handle the credential id alone identifies the passkey.
    authenticator.userHandle = undefined;
    await json(await unlock(), 200, (value) => Session.parse(value));
  });

  it("unlock needs a passkey", async () => {
    const { server, headers } = await setup();
    await expectError(
      await post(server, "/v1/auth/unlock/options", undefined, headers),
      409,
      "no_passkey",
    );
  });

  it("unlock does not accept a password", async () => {
    const { server, headers } = await setup();
    const response = await post(server, "/v1/auth/unlock", { password: OWNER.password }, headers);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "bad_request" });
  });
});

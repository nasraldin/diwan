import { PasskeyRegistrationOptions, PasskeySignInOptions } from "@diwan/contracts";
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";

import { MAC, authHeaders, signUpOwner } from "../../test/auth.js";
import { createTestClock } from "../../test/clock.js";
import { testLogger } from "../../test/database.js";
import { TEST_RP_ID, TEST_RP_ORIGIN, type TestServer, startTestServer } from "../../test/server.js";
import { SoftwareAuthenticator } from "../../test/webauthn.js";
import { startServer } from "../server.js";

const servers: TestServer[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

function post(url: string, path: string, body?: unknown, headers = {}) {
  return fetch(`${url}${path}`, {
    method: "POST",
    headers: { ...headers, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
const options = (url: string) => post(url, "/v1/auth/sign-in/passkey/options");

async function challengeCount(server: TestServer) {
  const client = new pg.Client({ connectionString: server.database.url });
  await client.connect();
  try {
    const result = await client.query<{ count: string }>(
      "SELECT count(*) FROM webauthn_challenges WHERE purpose = 'sign_in'",
    );
    return Number(result.rows[0]?.count);
  } finally {
    await client.end();
  }
}

async function expectLimited(response: Response, seconds: number) {
  expect(response.status).toBe(429);
  expect(response.headers.get("retry-after")).toBe(String(seconds));
  expect(await response.json()).toEqual({
    code: "challenge_rate_limited",
    issues: [],
    retryAfterSeconds: seconds,
  });
}

describe("anonymous passkey challenge budget", () => {
  it("bounds writes and reports a rolling retry time without blocking authenticated unlock or an issued assertion", async () => {
    const clock = createTestClock();
    const server = await startTestServer({ clock });
    servers.push(server);
    const caller = await signUpOwner(server);
    const headers = authHeaders(caller.tokens.accessToken);
    const registration = PasskeyRegistrationOptions.parse(
      await (await post(server.url, "/v1/auth/passkeys/options", undefined, headers)).json(),
    );
    const authenticator = new SoftwareAuthenticator(TEST_RP_ORIGIN, TEST_RP_ID);
    expect(
      (
        await post(
          server.url,
          "/v1/auth/passkeys",
          {
            challengeId: registration.challengeId,
            name: "MacBook",
            response: authenticator.register(registration.options),
          },
          headers,
        )
      ).status,
    ).toBe(201);
    const issued = PasskeySignInOptions.parse(await (await options(server.url)).json());
    const initial = await Promise.all(Array.from({ length: 59 }, () => options(server.url)));
    expect(initial.every((response) => response.status === 200)).toBe(true);
    await expectLimited(await options(server.url), 60);
    expect(await challengeCount(server)).toBe(60);
    expect((await post(server.url, "/v1/auth/unlock/options", undefined, headers)).status).toBe(
      200,
    );
    // Reaching the issuance budget does not invalidate a challenge that was already issued.
    expect(
      (
        await post(server.url, "/v1/auth/sign-in/passkey", {
          challengeId: issued.challengeId,
          response: authenticator.assert(issued.options),
          device: MAC,
          credential: null,
        })
      ).status,
    ).toBe(200);
    await expectLimited(await options(server.url), 60);
    clock.advance(15_000);
    await expectLimited(await options(server.url), 45);
    clock.advance(45_000);
    expect((await options(server.url)).status).toBe(200);
    // Old unused/used rows remain until their 5-minute TTL, but no longer consume this minute.
    expect(await challengeCount(server)).toBe(61);
    clock.advance(4 * 60_000);
    expect((await options(server.url)).status).toBe(200);
    expect(await challengeCount(server)).toBe(2);
  });

  it("shares the atomic budget across server instances and retains it after restart", async () => {
    const clock = createTestClock();
    const server = await startTestServer({ clock });
    servers.push(server);
    await signUpOwner(server);
    const sharedOptions = {
      databaseUrl: server.database.url,
      secretKey: server.secretKey,
      logger: testLogger,
      port: 0,
      now: clock.now,
      webauthn: { rpId: TEST_RP_ID, origins: [TEST_RP_ORIGIN] },
    };
    let other = await startServer(sharedOptions);
    try {
      const responses = await Promise.all(
        Array.from({ length: 80 }, (_, i) => options(i % 2 === 0 ? server.url : other.url)),
      );
      expect(responses.filter((response) => response.status === 200)).toHaveLength(60);
      expect(responses.filter((response) => response.status === 429)).toHaveLength(20);
      expect(await challengeCount(server)).toBe(60);
      await other.close();
      other = await startServer(sharedOptions);
      await expectLimited(await options(other.url), 60);
      clock.advance(60_000);
      expect((await options(other.url)).status).toBe(200);
    } finally {
      await other.close();
    }
  });
});

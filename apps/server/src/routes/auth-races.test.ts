import { PasskeyRegistrationOptions, TotpEnrolment } from "@diwan/contracts";
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";

import { MAC, authHeaders, signInNewDevice, signUpOwner } from "../../test/auth.js";
import { createTestClock } from "../../test/clock.js";
import { TEST_RP_ID, TEST_RP_ORIGIN, type TestServer, startTestServer } from "../../test/server.js";
import { SoftwareAuthenticator } from "../../test/webauthn.js";
import { totpCode } from "../auth/totp.js";

const servers: TestServer[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

function post(server: TestServer, path: string, token: string, body?: unknown) {
  return fetch(`${server.url}${path}`, {
    method: "POST",
    headers: {
      ...authHeaders(token),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/** Observe real row-lock waits, rather than sleeping or replacing any auth/database method. */
async function blockedRequests(client: pg.Client, count: number) {
  await expect
    .poll(
      async () => {
        await client.query("SELECT pg_stat_clear_snapshot()");
        const result = await client.query<{ count: string }>(
          `SELECT count(*) FROM pg_stat_activity
       WHERE datname = current_database() AND application_name = 'diwan-server'
         AND wait_event_type = 'Lock'`,
        );
        return Number(result.rows[0]?.count);
      },
      { timeout: 5_000 },
    )
    .toBe(count);
}

function decodeBase32(text: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let value = 0;
  let bits = 0;
  const bytes: number[] = [];
  for (const char of text) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

const mutations = [
  "passkey",
  "totp_start",
  "totp_confirm",
  "totp_disable",
  "recovery_codes",
  "device_revoke",
] as const;

describe("authorization at the credential/device transaction boundary", () => {
  it.each(mutations)("revocation committed first prevents %s", async (mutation) => {
    const clock = createTestClock();
    const server = await startTestServer({ clock });
    servers.push(server);
    const caller = await signUpOwner(server);
    const second = await signInNewDevice(server);
    let path: string;
    let body: unknown;
    let authenticator: SoftwareAuthenticator | undefined;
    if (mutation === "passkey") {
      const response = await post(server, "/v1/auth/passkeys/options", caller.tokens.accessToken);
      const options = PasskeyRegistrationOptions.parse(await response.json());
      authenticator = new SoftwareAuthenticator(TEST_RP_ORIGIN, TEST_RP_ID);
      path = "/v1/auth/passkeys";
      body = {
        challengeId: options.challengeId,
        name: "MacBook",
        response: authenticator.register(options.options),
      };
    } else if (mutation === "totp_start") path = "/v1/auth/totp";
    else if (mutation === "totp_confirm" || mutation === "totp_disable") {
      const response = await post(server, "/v1/auth/totp", caller.tokens.accessToken);
      const pending = TotpEnrolment.parse(await response.json());
      const secret = decodeBase32(pending.secret);
      const code = () => totpCode(secret, Math.floor(clock.now().getTime() / 30_000));
      if (mutation === "totp_disable") {
        expect(
          (await post(server, "/v1/auth/totp/confirm", caller.tokens.accessToken, { code: code() }))
            .status,
        ).toBe(200);
        clock.advance(30_000);
      }
      path = mutation === "totp_confirm" ? "/v1/auth/totp/confirm" : "/v1/auth/totp/disable";
      body = { code: code() };
    } else if (mutation === "recovery_codes") path = "/v1/auth/recovery-codes";
    else path = `/v1/devices/${second.device.id}/revoke`;

    const gate = new pg.Client({ connectionString: server.database.url });
    await gate.connect();
    let revoking: Promise<Response> | undefined;
    let changing: Promise<Response> | undefined;
    try {
      await gate.query("BEGIN");
      await gate.query("SELECT id FROM owner FOR UPDATE");
      // Revoke queues first. Both HTTP requests authenticate against the still-live caller.
      revoking = post(server, `/v1/devices/${caller.device.id}/revoke`, second.tokens.accessToken);
      await blockedRequests(gate, 1);
      changing = post(server, path, caller.tokens.accessToken, body);
      await blockedRequests(gate, 2);
      await gate.query("COMMIT");
      expect((await revoking).status).toBe(200);
      const result = await changing;
      expect(result.status).toBe(401);
      expect(result.headers.get("www-authenticate")).toBe("Bearer");
      expect(await result.json()).toMatchObject({ code: "unauthorized" });
      if (authenticator !== undefined)
        expect(await server.auth.store.findPasskey(authenticator.id)).toBeNull();
      const totp = await server.auth.store.getTotpState();
      if (mutation === "totp_start") expect(totp?.pendingSecretRef).toBeNull();
      if (mutation === "totp_confirm") expect(totp?.secretRef).toBeNull();
      if (mutation === "totp_disable") expect(totp?.secretRef).not.toBeNull();
      expect((await server.auth.store.findDevice(second.device.id))?.revokedAt).toBeNull();
      const events = await server.eventLog.list(0, 100);
      expect(events.events.at(-1)?.type).toBe("device.updated");
      // The rejected regeneration must leave the owner's original recovery code usable.
      if (mutation === "recovery_codes") {
        const login = await post(
          server,
          "/v1/auth/sign-in/recovery-code",
          second.tokens.accessToken,
          {
            recoveryCode: caller.recoveryCodes.codes[0],
            device: MAC,
            credential: null,
          },
        );
        expect(login.status).toBe(200);
      }
    } finally {
      await gate.query("ROLLBACK");
      await gate.end();
      await Promise.allSettled([revoking, changing].filter((request) => request !== undefined));
    }
  });

  it.each([
    { elapsed: 10 * 60_000 + 1, platform: "macos" as const, code: "reauth_required" },
    { elapsed: 15 * 60_000, platform: "macos" as const, code: "unauthorized" },
    { elapsed: 5 * 60_000 + 1, platform: "ios" as const, code: "session_locked" },
  ])(
    "a queued write rechecks $code before changing credentials",
    async ({ elapsed, platform, code }) => {
      const clock = createTestClock();
      const server = await startTestServer({ clock });
      servers.push(server);
      const caller = await signUpOwner(server, { device: { platform } });
      const gate = new pg.Client({ connectionString: server.database.url });
      await gate.connect();
      let changing: Promise<Response> | undefined;
      try {
        await gate.query("BEGIN");
        await gate.query("SELECT id FROM owner FOR UPDATE");
        changing = post(server, "/v1/auth/recovery-codes", caller.tokens.accessToken);
        await blockedRequests(gate, 1);
        clock.advance(elapsed);
        await gate.query("COMMIT");
        const result = await changing;
        expect(result.status).toBe(401);
        expect(await result.json()).toMatchObject({ code });
        const login = await post(server, "/v1/auth/sign-in/recovery-code", "", {
          recoveryCode: caller.recoveryCodes.codes[0],
          device: MAC,
          credential: null,
        });
        expect(login.status).toBe(200);
      } finally {
        await gate.query("ROLLBACK");
        await gate.end();
        await changing;
      }
    },
  );
  it.each(["sign_out", "refresh"])("%s invalidates a queued credential change", async (action) => {
    const server = await startTestServer();
    servers.push(server);
    const caller = await signUpOwner(server);
    const gate = new pg.Client({ connectionString: server.database.url });
    await gate.connect();
    let changing: Promise<Response> | undefined;
    try {
      await gate.query("BEGIN");
      await gate.query("SELECT id FROM owner FOR UPDATE");
      changing = post(server, "/v1/auth/recovery-codes", caller.tokens.accessToken);
      await blockedRequests(gate, 1);
      const ended =
        action === "sign_out"
          ? await post(server, "/v1/auth/sign-out", caller.tokens.accessToken)
          : await post(server, "/v1/auth/refresh", "", {
              refreshToken: caller.tokens.refreshToken,
              credential: { deviceId: caller.device.id, deviceKey: caller.deviceKey },
            });
      expect(ended.status).toBe(200);
      await gate.query("COMMIT");
      const result = await changing;
      expect(result.status).toBe(401);
      expect(await result.json()).toMatchObject({ code: "unauthorized" });
      const login = await post(server, "/v1/auth/sign-in/recovery-code", "", {
        recoveryCode: caller.recoveryCodes.codes[0],
        device: MAC,
        credential: null,
      });
      expect(login.status).toBe(200);
    } finally {
      await gate.query("ROLLBACK");
      await gate.end();
      await changing;
    }
  });
  it("TOTP confirmation checks the code at use time after waiting for the owner lock", async () => {
    const clock = createTestClock();
    const server = await startTestServer({ clock });
    servers.push(server);
    const caller = await signUpOwner(server);
    const enrolment = TotpEnrolment.parse(
      await (await post(server, "/v1/auth/totp", caller.tokens.accessToken)).json(),
    );
    const code = totpCode(
      decodeBase32(enrolment.secret),
      Math.floor(clock.now().getTime() / 30_000),
    );
    const gate = new pg.Client({ connectionString: server.database.url });
    await gate.connect();
    let confirming: Promise<Response> | undefined;
    try {
      await gate.query("BEGIN");
      await gate.query("SELECT id FROM owner FOR UPDATE");
      confirming = post(server, "/v1/auth/totp/confirm", caller.tokens.accessToken, { code });
      await blockedRequests(gate, 1);
      clock.advance(90_000);
      await gate.query("COMMIT");
      const result = await confirming;
      expect(result.status).toBe(400);
      expect(await result.json()).toMatchObject({
        code: "bad_request",
        issues: [{ message: "validation.twoStepCodeWrong" }],
      });
      expect((await server.auth.store.getTotpState())?.secretRef).toBeNull();
    } finally {
      await gate.query("ROLLBACK");
      await gate.end();
      await confirming;
    }
  });
  it.each(["expiry", "grace"])(
    "refresh rechecks %s after acquiring its session lock",
    async (boundary) => {
      const clock = createTestClock();
      const server = await startTestServer({ clock });
      servers.push(server);
      const caller = await signUpOwner(server);
      const credential = { deviceId: caller.device.id, deviceKey: caller.deviceKey };
      const refresh = () =>
        post(server, "/v1/auth/refresh", "", {
          refreshToken: caller.tokens.refreshToken,
          credential,
        });
      if (boundary === "grace") {
        expect((await refresh()).status).toBe(200);
        clock.advance(59_000);
      } else clock.advance(30 * 24 * 60 * 60_000 - 1_000);
      const gate = new pg.Client({ connectionString: server.database.url });
      await gate.connect();
      let refreshing: Promise<Response> | undefined;
      try {
        await gate.query("BEGIN");
        await gate.query("SELECT id FROM sessions WHERE id = $1 FOR UPDATE", [caller.session.id]);
        refreshing = refresh();
        await blockedRequests(gate, 1);
        clock.advance(boundary === "grace" ? 1_001 : 1_000);
        await gate.query("COMMIT");
        const result = await refreshing;
        expect(result.status).toBe(401);
        expect(await result.json()).toMatchObject({ code: "unauthorized" });
        const session = await server.auth.store.findAnySessionById(caller.session.id);
        if (boundary === "grace") expect(session?.revokedAt).toBe(clock.now().toISOString());
        else expect(session?.expiresAt).toBe(caller.session.expiresAt);
      } finally {
        await gate.query("ROLLBACK");
        await gate.end();
        await refreshing;
      }
    },
  );
});

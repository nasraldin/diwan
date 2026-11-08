import { StreamCloseCode, type TokenPair } from "@diwan/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type SignedInDevice, authHeaders, signInNewDevice, signUpOwner } from "../../test/auth.js";
import { type TestClock, createTestClock } from "../../test/clock.js";
import { StreamClient, type TestServer, startTestServer } from "../../test/server.js";
import { hashToken } from "./tokens.js";

const SECOND = 1_000;
const DAY = 24 * 60 * 60 * SECOND;

let clock: TestClock;
let server: TestServer;

beforeAll(async () => {
  clock = createTestClock();
  server = await startTestServer({ clock });
  await signUpOwner(server);
});

afterAll(async () => {
  await server.stop();
});

const credentialOf = (signedIn: SignedInDevice) => ({
  deviceId: signedIn.device.id,
  deviceKey: signedIn.deviceKey,
});

function pair(result: TokenPair | "reused" | null): TokenPair {
  if (result === null || result === "reused") throw new Error(`refresh gave ${String(result)}`);
  return result;
}

const eventsStatus = async (accessToken: string) =>
  (await fetch(`${server.url}/v1/events`, { headers: authHeaders(accessToken) })).status;

describe("SessionService.issue", () => {
  it("stores only token hashes, with the platform's idle lock", async () => {
    const signedIn = await signInNewDevice(server, { platform: "web" });
    const stored = await server.auth.store.findSessionById(signedIn.session.id);
    expect(stored).toMatchObject({
      accessTokenHash: hashToken(signedIn.tokens.accessToken),
      refreshTokenHash: hashToken(signedIn.tokens.refreshToken),
      previousRefreshTokenHash: null,
      idleLockMinutes: 15,
      authenticatedAt: clock.now().toISOString(),
      accessExpiresAt: new Date(clock.now().getTime() + 15 * 60 * SECOND).toISOString(),
      expiresAt: new Date(clock.now().getTime() + 30 * DAY).toISOString(),
    });
    expect(JSON.stringify(stored)).not.toContain(signedIn.tokens.accessToken);
    expect(signedIn.tokens.refreshExpiresAt).toBe(stored?.expiresAt);
  });

  it("a new session revokes the device's previous one", async () => {
    const first = await signInNewDevice(server);
    const second = await server.auth.sessions.issue(first.device.id, "macos");
    expect(await eventsStatus(first.tokens.accessToken)).toBe(401);
    expect(await eventsStatus(second.tokens.accessToken)).toBe(200);
    expect(
      await server.auth.sessions.refresh(first.tokens.refreshToken, credentialOf(first)),
    ).toBeNull();
  });
});

describe("SessionService.refresh", () => {
  it("refresh rotates both tokens", async () => {
    const signedIn = await signInNewDevice(server);
    clock.advance(10 * SECOND);
    const next = pair(
      await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credentialOf(signedIn)),
    );
    expect(next.accessToken).not.toBe(signedIn.tokens.accessToken);
    expect(next.refreshToken).not.toBe(signedIn.tokens.refreshToken);
    expect(next.refreshExpiresAt).toBe(new Date(clock.now().getTime() + 30 * DAY).toISOString());
    expect(await eventsStatus(signedIn.tokens.accessToken)).toBe(401);
    expect(await eventsStatus(next.accessToken)).toBe(200);
    const stored = await server.auth.store.findSessionById(signedIn.session.id);
    expect(stored).toMatchObject({
      refreshTokenHash: hashToken(next.refreshToken),
      previousRefreshTokenHash: hashToken(signedIn.tokens.refreshToken),
      refreshedAt: clock.now().toISOString(),
      // A refresh is neither activity nor a sign-in.
      lastActiveAt: signedIn.session.lastActiveAt,
      authenticatedAt: signedIn.session.authenticatedAt,
    });
  });

  it("refresh grace: the previous token within 60 s from the same device rotates again", async () => {
    const signedIn = await signInNewDevice(server);
    const credential = credentialOf(signedIn);
    // The client never saw this answer (the network dropped it).
    const lost = pair(await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credential));
    clock.advance(30 * SECOND);
    const retried = pair(
      await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credential),
    );
    expect(retried.refreshToken).not.toBe(lost.refreshToken);
    expect(await eventsStatus(retried.accessToken)).toBe(200);
    // The pair returned first is no longer current: its access token is dead, and its refresh
    // token is only the previous one now, so after the grace it counts as reuse.
    expect(await eventsStatus(lost.accessToken)).toBe(401);
    // The token the client retried with has had its one grace: it is now two rotations old.
    expect(await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credential)).toBeNull();
    clock.advance(61 * SECOND);
    expect(await server.auth.sessions.refresh(lost.refreshToken, credential)).toBe("reused");
    expect(await eventsStatus(retried.accessToken)).toBe(401);
  });

  it("refresh reuse after 60 s revokes the session and closes its stream", async () => {
    const signedIn = await signInNewDevice(server);
    const credential = credentialOf(signedIn);
    const next = pair(await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credential));
    const stream = new StreamClient(server.url, "", { headers: authHeaders(next.accessToken) });
    await stream.until(() => stream.frames.some((frame) => frame.kind === "caught_up"));

    clock.advance(61 * SECOND);
    expect(await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credential)).toBe(
      "reused",
    );
    await stream.until(() => stream.closed !== undefined);
    expect(stream.closed?.code).toBe(StreamCloseCode.sessionEnded);
    expect(await eventsStatus(next.accessToken)).toBe(401);
    expect(await server.auth.sessions.refresh(next.refreshToken, credential)).toBeNull();
  });

  it("refresh reuse with another device's credential revokes", async () => {
    const signedIn = await signInNewDevice(server);
    const other = await signInNewDevice(server, { name: "Layla’s iPhone", platform: "ios" });
    const next = pair(
      await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credentialOf(signedIn)),
    );
    clock.advance(5 * SECOND);
    expect(
      await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credentialOf(other)),
    ).toBe("reused");
    expect(await eventsStatus(next.accessToken)).toBe(401);
    // The other device's own session is untouched.
    expect(await eventsStatus(other.tokens.accessToken)).toBe(200);
  });

  it("refresh with the current token but another device's credential is 401", async () => {
    const signedIn = await signInNewDevice(server);
    const other = await signInNewDevice(server, { name: "Layla’s iPhone", platform: "ios" });
    expect(
      await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credentialOf(other)),
    ).toBeNull();
    // A right device id with a wrong key is refused the same way.
    expect(
      await server.auth.sessions.refresh(signedIn.tokens.refreshToken, {
        deviceId: signedIn.device.id,
        deviceKey: other.deviceKey,
      }),
    ).toBeNull();
    // No revoke: the session and its token still work.
    expect(await eventsStatus(signedIn.tokens.accessToken)).toBe(200);
    pair(await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credentialOf(signedIn)));
  });

  it("refresh from a revoked device is 401", async () => {
    const signedIn = await signInNewDevice(server);
    await server.auth.store.updateDevice(signedIn.device.id, { revokedAt: clock.now() });
    expect(
      await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credentialOf(signedIn)),
    ).toBeNull();
  });

  it("a refresh token expires after 30 days without use", async () => {
    const used = await signInNewDevice(server);
    const unused = await signInNewDevice(server);
    clock.advance(20 * DAY);
    // Each refresh slides the 30 days.
    const slid = pair(
      await server.auth.sessions.refresh(used.tokens.refreshToken, credentialOf(used)),
    );
    clock.advance(10 * DAY + SECOND);
    expect(
      await server.auth.sessions.refresh(unused.tokens.refreshToken, credentialOf(unused)),
    ).toBeNull();
    pair(await server.auth.sessions.refresh(slid.refreshToken, credentialOf(used)));
  });
});

describe("SessionService.revoke", () => {
  it("revoke and revokeDevice end the sessions and close their streams with 4401", async () => {
    const a = await signInNewDevice(server);
    const b = await signInNewDevice(server);
    const streamA = new StreamClient(server.url, "", {
      headers: authHeaders(a.tokens.accessToken),
    });
    const streamB = new StreamClient(server.url, "", {
      headers: authHeaders(b.tokens.accessToken),
    });
    await streamA.until(() => streamA.frames.some((frame) => frame.kind === "caught_up"));
    await streamB.until(() => streamB.frames.some((frame) => frame.kind === "caught_up"));

    await server.auth.sessions.revoke(a.session.id);
    await streamA.until(() => streamA.closed !== undefined);
    expect(streamA.closed?.code).toBe(StreamCloseCode.sessionEnded);
    expect(await eventsStatus(a.tokens.accessToken)).toBe(401);

    await server.auth.sessions.revokeDevice(b.device.id);
    await streamB.until(() => streamB.closed !== undefined);
    expect(streamB.closed?.code).toBe(StreamCloseCode.sessionEnded);
    expect(await eventsStatus(b.tokens.accessToken)).toBe(401);
  });

  it("revokeDevice marks the device revoked, cuts its access token and its refresh", async () => {
    const signedIn = await signInNewDevice(server);
    await server.auth.sessions.revokeDevice(signedIn.device.id);
    expect((await server.auth.store.findDevice(signedIn.device.id))?.revokedAt).toBe(
      clock.now().toISOString(),
    );
    expect(await eventsStatus(signedIn.tokens.accessToken)).toBe(401);
    expect(
      await server.auth.sessions.refresh(signedIn.tokens.refreshToken, credentialOf(signedIn)),
    ).toBeNull();
  });

  it("a device revoked by any path is cut off at once, even with its session row live", async () => {
    const signedIn = await signInNewDevice(server);
    expect(await eventsStatus(signedIn.tokens.accessToken)).toBe(200);
    await server.auth.store.updateDevice(signedIn.device.id, { revokedAt: clock.now() });
    expect(await eventsStatus(signedIn.tokens.accessToken)).toBe(401);
    expect(await server.auth.sessions.state(signedIn.session.id)).toBe("ended");
  });

  it("with a caller's transaction, streams close only after it commits", async () => {
    const signedIn = await signInNewDevice(server);
    const stream = new StreamClient(server.url, "", {
      headers: authHeaders(signedIn.tokens.accessToken),
    });
    await stream.until(() => stream.frames.some((frame) => frame.kind === "caught_up"));

    const afterCommit = await server.auth.store.transaction(async (tx) => {
      const close = await server.auth.sessions.revoke(signedIn.session.id, tx);
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(stream.closed).toBeUndefined();
      return close;
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(stream.closed).toBeUndefined();
    afterCommit();
    await stream.until(() => stream.closed !== undefined);
    expect(stream.closed?.code).toBe(StreamCloseCode.sessionEnded);
  });

  it("a rolled-back revoke closes nothing and leaves the session working", async () => {
    const signedIn = await signInNewDevice(server);
    const stream = new StreamClient(server.url, "", {
      headers: authHeaders(signedIn.tokens.accessToken),
    });
    await stream.until(() => stream.frames.some((frame) => frame.kind === "caught_up"));
    await expect(
      server.auth.store.transaction(async (tx) => {
        await server.auth.sessions.revokeDevice(signedIn.device.id, tx);
        throw new Error("roll back");
      }),
    ).rejects.toThrow("roll back");
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(stream.closed).toBeUndefined();
    expect(await eventsStatus(signedIn.tokens.accessToken)).toBe(200);
    await stream.close();
  });
});

describe("concurrent refresh", () => {
  it("two parallel refreshes with the same token and device both succeed; the later pair is live", async () => {
    const signedIn = await signInNewDevice(server);
    const credential = credentialOf(signedIn);
    const [a, b] = await Promise.all([
      server.auth.sessions.refresh(signedIn.tokens.refreshToken, credential),
      server.auth.sessions.refresh(signedIn.tokens.refreshToken, credential),
    ]);
    const pairs = [pair(a), pair(b)];
    const statuses = await Promise.all(pairs.map((tokens) => eventsStatus(tokens.accessToken)));
    expect([...statuses].sort()).toEqual([200, 401]);
    const stored = await server.auth.store.findSessionById(signedIn.session.id);
    expect(stored?.revokedAt).toBeNull();
    const live = pairs[statuses.indexOf(200)];
    expect(stored?.refreshTokenHash).toBe(hashToken(live?.refreshToken ?? ""));
  });
});

import { randomUUID } from "node:crypto";

import { StreamCloseCode } from "@diwan/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MAC, type SignedInDevice, signInNewDevice, signUpOwner } from "../../test/auth.js";
import { type TestClock, createTestClock } from "../../test/clock.js";
import {
  StreamClient,
  type TestServer,
  bearerProtocols,
  startTestServer,
} from "../../test/server.js";
import type { CompletedSignIn, SignInInput } from "./sign-in.js";
import { hashToken } from "./tokens.js";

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

/** Runs a sign-in in its own transaction and closes replaced streams after commit. */
async function signIn(input: SignInInput): Promise<CompletedSignIn> {
  const result = await server.auth.store.transaction((tx) =>
    server.auth.signIn.completeSignIn(input, tx),
  );
  result.afterCommit();
  return result;
}

const newEvents = async (after: number) => (await server.eventLog.list(after, 100)).events;

describe("SignInService.completeSignIn", () => {
  it("a valid credential signs in the known device and updates its name, locale and last seen", async () => {
    const known = await signInNewDevice(server);
    const head = await server.eventLog.head();
    clock.advance(60_000);
    const result = await signIn({
      device: { name: "Layla’s new MacBook", platform: "macos", locale: "ar" },
      credential: credentialOf(known),
    });
    expect(result.isNew).toBe(false);
    expect(result.deviceKey).toBeNull();
    expect(result.device).toMatchObject({
      id: known.device.id,
      name: "Layla’s new MacBook",
      locale: "ar",
      keyHash: known.device.keyHash,
      lastSeenAt: clock.now().toISOString(),
    });
    expect(result.session.deviceId).toBe(known.device.id);
    expect(result.session.authenticatedAt).toBe(clock.now().toISOString());
    expect(await newEvents(head)).toEqual([]);
  });

  it("a new device gets a key, stays unconfirmed, and is announced with a notification", async () => {
    const head = await server.eventLog.head();
    const result = await signIn({ device: { ...MAC, name: "Unknown laptop" }, credential: null });
    expect(result.isNew).toBe(true);
    expect(result.deviceKey).toMatch(/^dwd_[A-Za-z0-9_-]{43}$/);
    expect(result.device.keyHash).toBe(hashToken(result.deviceKey ?? ""));
    expect(result.device.confirmedAt).toBeNull();
    const events = await newEvents(head);
    expect(events.map((event) => event.type)).toEqual(["device.updated", "notification.created"]);
    const [updated, created] = events;
    expect(updated?.payload).toEqual({
      id: result.device.id,
      name: "Unknown laptop",
      platform: "macos",
      locale: "en",
      lastSeenAt: result.device.lastSeenAt,
      createdAt: result.device.createdAt,
      confirmedAt: null,
      revokedAt: null,
    });
    expect(created?.payload).toMatchObject({
      event: "auth.new_device",
      deviceId: result.device.id,
      threadKey: `device:${result.device.id}`,
      title: { en: "New sign-in on Unknown laptop" },
    });
  });

  it("a revoked device's credential, or a wrong key, counts as a new device", async () => {
    const revoked = await signInNewDevice(server);
    await server.auth.sessions.revokeDevice(revoked.device.id);
    const again = await signIn({ device: MAC, credential: credentialOf(revoked) });
    expect(again.isNew).toBe(true);
    expect(again.device.id).not.toBe(revoked.device.id);

    const other = await signInNewDevice(server);
    const forged = [
      { deviceId: other.device.id, deviceKey: `dwd_${"A".repeat(43)}` },
      { deviceId: randomUUID(), deviceKey: other.deviceKey },
    ];
    for (const credential of forged) {
      const head = await server.eventLog.head();
      const result = await signIn({ device: MAC, credential });
      expect(result.isNew).toBe(true);
      expect(result.device.id).not.toBe(other.device.id);
      // Announced like any new device: the owner sees it and can revoke it.
      const events = await newEvents(head);
      expect(events.map((event) => event.type)).toEqual(["device.updated", "notification.created"]);
      expect(events.map((event) => event.payload as { id?: string; deviceId?: string })).toEqual([
        expect.objectContaining({ id: result.device.id }),
        expect.objectContaining({ deviceId: result.device.id }),
      ]);
    }
  });

  it("a sign-in that replaces a device's previous session closes the old stream after commit", async () => {
    const known = await signInNewDevice(server);
    const stream = new StreamClient(server.url, "", {
      protocols: bearerProtocols(known.tokens.accessToken),
    });
    await stream.until(() => stream.frames.length > 0);

    let openInsideTransaction: boolean | undefined;
    const result = await server.auth.store.transaction(async (tx) => {
      const completed = await server.auth.signIn.completeSignIn(
        { device: MAC, credential: credentialOf(known) },
        tx,
      );
      // Not before commit: a rollback would have cut a session that is still valid.
      await new Promise((resolve) => setTimeout(resolve, 50));
      openInsideTransaction = stream.closed === undefined;
      return completed;
    });
    expect(openInsideTransaction).toBe(true);
    expect(stream.closed).toBeUndefined();
    result.afterCommit();
    await stream.until(() => stream.closed !== undefined);
    expect(stream.closed?.code).toBe(StreamCloseCode.sessionEnded);
    expect(result.session.id).not.toBe(known.session.id);
  });

  it("two concurrent sign-ins of one known device leave exactly one live session", async () => {
    const known = await signInNewDevice(server);
    const results = await Promise.all([
      signIn({ device: MAC, credential: credentialOf(known) }),
      signIn({ device: MAC, credential: credentialOf(known) }),
    ]);
    const live = [];
    for (const result of results) {
      const session = await server.auth.store.findSessionById(result.session.id);
      if (session?.revokedAt === null) live.push(session.id);
    }
    expect(live).toHaveLength(1);
  });

  it("the first device, created with the owner, is confirmed and announced to no one", async () => {
    const head = await server.eventLog.head();
    const result = await signIn({ device: MAC, credential: null, ownerCreated: true });
    expect(result.isNew).toBe(true);
    expect(result.device.confirmedAt).toBe(clock.now().toISOString());
    expect(await newEvents(head)).toEqual([]);
  });
});

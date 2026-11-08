import { randomBytes, randomUUID } from "node:crypto";

import { Device, DeviceList, Owner, type Passkey, StreamCloseCode } from "@diwan/contracts";
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";

import { authHeaders, signInNewDevice, signUpOwner } from "../../test/auth.js";
import { createTestClock } from "../../test/clock.js";
import {
  StreamClient,
  type TestServer,
  bearerProtocols,
  startTestServer,
} from "../../test/server.js";

const MINUTE = 60_000;

const servers: TestServer[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

async function setup() {
  const clock = createTestClock();
  const server = await startTestServer({ clock });
  servers.push(server);
  const owner = await signUpOwner(server);
  clock.advance(MINUTE);
  const second = await signInNewDevice(server, { name: "Layla’s iPhone", platform: "ios" });
  return {
    server,
    clock,
    owner,
    second,
    /** The first device's access token. */
    headers: authHeaders(owner.tokens.accessToken),
  };
}

function post(server: TestServer, path: string, headers: Record<string, string>) {
  return fetch(`${server.url}${path}`, { method: "POST", headers });
}

async function json<T>(response: Response, status: number, parse: (value: unknown) => T) {
  const body: unknown = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(status);
  return parse(body);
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

const passkey = (
  deviceId: string,
  deviceType: Passkey["deviceType"],
  transports: Passkey["transports"] = ["internal"],
): Passkey => ({
  id: randomBytes(16).toString("base64url"),
  name: deviceType,
  publicKey: randomBytes(32).toString("base64url"),
  counter: 0,
  transports,
  deviceId,
  deviceType,
  backedUp: deviceType === "multiDevice",
  createdAt: new Date("2026-11-08T07:00:00Z").toISOString(),
  lastUsedAt: null,
});

describe("devices", () => {
  it("revoking a device closes its open event stream", async () => {
    const { server, clock, second, headers } = await setup();
    const stream = new StreamClient(server.url, "", {
      protocols: bearerProtocols(second.tokens.accessToken),
    });
    await stream.until(() => stream.frames.length > 0);

    const device = await json(
      await post(server, `/v1/devices/${second.device.id}/revoke`, headers),
      200,
      (v) => Device.parse(v),
    );
    expect(device).toMatchObject({ id: second.device.id, revokedAt: clock.now().toISOString() });

    await stream.until(() => stream.closed !== undefined);
    expect(stream.closed?.code).toBe(StreamCloseCode.sessionEnded);
    const me = await fetch(`${server.url}/v1/owner`, {
      headers: authHeaders(second.tokens.accessToken),
    });
    expect(me.status).toBe(401);
    expect(
      await sql(server, "SELECT revoked_at FROM sessions WHERE device_id = $1", [second.device.id]),
    ).toEqual([{ revoked_at: clock.now() }]);
    // The device that revoked it is unaffected.
    expect((await fetch(`${server.url}/v1/owner`, { headers })).status).toBe(200);
  });

  it("revoking a device publishes device.updated", async () => {
    const { server, second, headers } = await setup();
    const head = await server.eventLog.head();
    const revoked = await json(
      await post(server, `/v1/devices/${second.device.id}/revoke`, headers),
      200,
      (v) => Device.parse(v),
    );
    const { events } = await server.eventLog.list(head, 100);
    expect(events.map((event) => event.type)).toEqual(["device.updated"]);
    expect(events[0]?.payload).toEqual(revoked);
    expect(events[0]?.payload).not.toHaveProperty("keyHash");

    // Again: the same device, and nothing new to tell.
    const again = await json(
      await post(server, `/v1/devices/${second.device.id}/revoke`, headers),
      200,
      (v) => Device.parse(v),
    );
    expect(again).toEqual(revoked);
    expect((await server.eventLog.list(head, 100)).events).toHaveLength(1);
  });

  it("revoking a device deletes every single-device passkey bound to it, not synced ones", async () => {
    const { server, owner, second, headers } = await setup();
    const bound = passkey(second.device.id, "singleDevice");
    const synced = passkey(second.device.id, "multiDevice");
    const elsewhere = passkey(owner.device.id, "singleDevice");
    // Transports are client hints: a passkey that claims usb or nfc goes too (fail closed).
    const usbKey = passkey(second.device.id, "singleDevice", ["usb"]);
    const nfcKey = passkey(second.device.id, "singleDevice", ["internal", "nfc"]);
    const kept = [synced, elsewhere].map((key) => key.id).sort();
    for (const key of [bound, usbKey, nfcKey, synced, elsewhere]) {
      expect(await server.auth.store.insertPasskey(key)).toBe(true);
    }
    const head = await server.eventLog.head();
    await json(await post(server, `/v1/devices/${second.device.id}/revoke`, headers), 200, (v) =>
      Device.parse(v),
    );
    const left = await sql<{ id: string }>(server, "SELECT id FROM passkeys ORDER BY id");
    expect(left.map((row) => row.id).sort()).toEqual(kept);
    const { events } = await server.eventLog.list(head, 100);
    expect(events.map((event) => event.type)).toEqual(["device.updated", "owner.updated"]);
    const published = Owner.parse(events[1]?.payload);
    expect(published.passkeys.map((key) => key.id).sort()).toEqual(kept);
  });

  it("revoking a device needs a recent sign-in", async () => {
    const { server, clock, second, headers } = await setup();
    // setup() signed the owner in 1 minute ago.
    clock.advance(10 * MINUTE);
    const late = await post(server, `/v1/devices/${second.device.id}/revoke`, headers);
    expect(late.status).toBe(401);
    expect(await late.json()).toEqual({
      code: "reauth_required",
      issues: [],
      retryAfterSeconds: null,
    });
    expect((await server.auth.store.findDevice(second.device.id))?.revokedAt).toBeNull();
  });

  it("revoking this device signs it out", async () => {
    const { server, owner, headers } = await setup();
    const stream = new StreamClient(server.url, "", {
      protocols: bearerProtocols(owner.tokens.accessToken),
    });
    await stream.until(() => stream.frames.length > 0);
    const device = await json(
      await post(server, `/v1/devices/${owner.device.id}/revoke`, headers),
      200,
      (v) => Device.parse(v),
    );
    expect(device.revokedAt).not.toBeNull();
    await stream.until(() => stream.closed !== undefined);
    expect(stream.closed?.code).toBe(StreamCloseCode.sessionEnded);
    expect((await fetch(`${server.url}/v1/owner`, { headers })).status).toBe(401);
  });

  it("confirm marks it seen", async () => {
    const { server, clock, second, headers } = await setup();
    await sql(server, "UPDATE devices SET confirmed_at = NULL WHERE id = $1", [second.device.id]);
    clock.advance(MINUTE);
    const head = await server.eventLog.head();
    const confirmed = await json(
      await post(server, `/v1/devices/${second.device.id}/confirm`, headers),
      200,
      (v) => Device.parse(v),
    );
    expect(confirmed).toMatchObject({
      id: second.device.id,
      confirmedAt: clock.now().toISOString(),
      revokedAt: null,
    });
    const { events } = await server.eventLog.list(head, 100);
    expect(events.map((event) => event.type)).toEqual(["device.updated"]);
    expect(events[0]?.payload).toEqual(confirmed);

    // Confirming again keeps the first time and tells no one.
    clock.advance(MINUTE);
    const again = await json(
      await post(server, `/v1/devices/${second.device.id}/confirm`, headers),
      200,
      (v) => Device.parse(v),
    );
    expect(again).toEqual(confirmed);
    expect((await server.eventLog.list(head, 100)).events).toHaveLength(1);
  });

  it("confirming a revoked device leaves it as it is", async () => {
    const { server, second, headers } = await setup();
    await sql(server, "UPDATE devices SET confirmed_at = NULL WHERE id = $1", [second.device.id]);
    const revoked = await json(
      await post(server, `/v1/devices/${second.device.id}/revoke`, headers),
      200,
      (v) => Device.parse(v),
    );
    const head = await server.eventLog.head();
    const answered = await json(
      await post(server, `/v1/devices/${second.device.id}/confirm`, headers),
      200,
      (v) => Device.parse(v),
    );
    expect(answered).toEqual(revoked);
    expect(answered.confirmedAt).toBeNull();
    expect((await server.eventLog.list(head, 100)).events).toEqual([]);
  });

  it("listDevices shows revokedAt", async () => {
    const { server, clock, owner, second, headers } = await setup();
    await post(server, `/v1/devices/${second.device.id}/revoke`, headers);
    const response = await fetch(`${server.url}/v1/devices`, { headers });
    const body: unknown = await response.json();
    expect(response.status, JSON.stringify(body)).toBe(200);
    const { devices } = DeviceList.parse(body);
    expect(devices.map((device) => [device.id, device.revokedAt])).toEqual([
      [owner.device.id, null],
      [second.device.id, clock.now().toISOString()],
    ]);
    expect(JSON.stringify(body)).not.toContain("keyHash");
  });

  it("an unknown device is 404", async () => {
    const { server, headers } = await setup();
    for (const action of ["revoke", "confirm"]) {
      const response = await post(server, `/v1/devices/${randomUUID()}/${action}`, headers);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        code: "not_found",
        issues: [],
        retryAfterSeconds: null,
      });
      expect((await post(server, `/v1/devices/not-a-uuid/${action}`, headers)).status).toBe(400);
    }
  });
});

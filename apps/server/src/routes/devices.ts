import { Device, confirmDevice, listDevices, revokeDevice } from "@diwan/contracts";
import type { FastifyInstance } from "fastify";

import type { AfterCommit, SessionService } from "../auth/sessions.js";
import type { AuthStore } from "../auth/store.js";
import { withAuthTransaction } from "../auth/transaction.js";
import type { EventLog } from "../events/log.js";
import { registerRoute } from "../http/route.js";

export interface DeviceRouteOptions {
  store: AuthStore;
  sessions: SessionService;
  eventLog: EventLog;
  now: () => Date;
}

const notFound = { code: "not_found" as const, issues: [], retryAfterSeconds: null };

/**
 * The owner's devices: list them, revoke one (its sessions end, its streams close with 4401 and
 * its single-device passkeys go), or confirm a new sign-in was the owner (docs/14 §3).
 */
export function registerDeviceRoutes(app: FastifyInstance, options: DeviceRouteOptions): void {
  const { store, sessions, eventLog, now } = options;

  registerRoute(app, listDevices, async () => {
    const devices = await store.listDevices();
    return { status: 200, body: { devices: devices.map((device) => Device.parse(device)) } };
  });

  registerRoute(app, revokeDevice, async ({ auth, params }) => {
    let afterCommit: AfterCommit | undefined;
    const device = await withAuthTransaction(store, auth, now, async (tx) => {
      // The caller is locked by withAuthTransaction; lock the target before changing it.
      const current = await store.findDevice(params.deviceId, tx, true);
      if (current === null) return null;
      // Revoked already: answered as it is, and nothing new to publish.
      if (current.revokedAt !== null) return current;
      afterCommit = await sessions.revokeDevice(current.id, tx);
      // A synced (multiDevice) passkey lives on the owner's other devices too, so it stays.
      // Every singleDevice one bound here goes, whatever transports it claims (client hints).
      const deleted = await store.deleteSingleDevicePasskeys(current.id, tx);
      const revoked = await store.findDevice(current.id, tx);
      if (revoked === null) throw new Error("revoked device disappeared");
      const ownerRecord = deleted > 0 ? await store.getOwnerRecord(tx) : null;
      await eventLog.append(
        [
          { type: "device.updated", payload: Device.parse(revoked) },
          ...(ownerRecord === null
            ? []
            : [{ type: "owner.updated" as const, payload: store.toOwner(ownerRecord) }]),
        ],
        tx,
      );
      return revoked;
    });
    // Committed: close the device's streams now.
    afterCommit?.();
    if (device === null) return { status: 404, body: notFound };
    return { status: 200, body: Device.parse(device) };
  });

  registerRoute(app, confirmDevice, async ({ auth, params }) => {
    const device = await withAuthTransaction(store, auth, now, async (tx) => {
      const current = await store.findDevice(params.deviceId, tx, true);
      // Unknown, or revoked or confirmed already: answered as it is.
      if (current === null) return null;
      if (current.revokedAt !== null || current.confirmedAt !== null) return current;
      const confirmed = await store.updateDevice(current.id, { confirmedAt: now() }, tx);
      if (confirmed === null) throw new Error("confirmed device disappeared");
      await eventLog.append([{ type: "device.updated", payload: Device.parse(confirmed) }], tx);
      return confirmed;
    });
    if (device === null) return { status: 404, body: notFound };
    return { status: 200, body: Device.parse(device) };
  });
}

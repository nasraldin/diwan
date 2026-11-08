import { randomUUID } from "node:crypto";

import {
  Device,
  type DeviceCredential,
  type DeviceInfo,
  type DeviceRecord,
  type SessionRecord,
  type TokenPair,
} from "@diwan/contracts";

import type { Executor } from "../db/client.js";
import type { EventLog } from "../events/log.js";
import type { AuthNotify } from "./notify.js";
import type { AfterCommit, SessionService } from "./sessions.js";
import type { AuthStore } from "./store.js";
import { hashToken, newToken } from "./tokens.js";

export interface SignInInput {
  device: DeviceInfo;
  /** The credential a device that signed in before sends; null on a new device. */
  credential: DeviceCredential | null;
  /** The first device, signed in by `createOwner`: confirmed already, announced to no one. */
  ownerCreated?: boolean;
}

export interface CompletedSignIn {
  device: DeviceRecord;
  isNew: boolean;
  /** Set only when this sign-in created the device: the client stores it. */
  deviceKey: string | null;
  session: SessionRecord;
  tokens: TokenPair;
  /** Closes the streams of the session this sign-in replaced. Run it once the transaction commits. */
  afterCommit: AfterCommit;
}

export interface SignInServiceOptions {
  store: AuthStore;
  sessions: SessionService;
  eventLog: EventLog;
  notify: AuthNotify;
}

/**
 * The device part every sign-in shares (owner creation, password, recovery code, passkey),
 * after the owner has proved who they are: find or create the device, then issue its session.
 */
export class SignInService {
  private readonly store: AuthStore;
  private readonly sessions: SessionService;
  private readonly eventLog: EventLog;
  private readonly notify: AuthNotify;

  constructor(options: SignInServiceOptions) {
    this.store = options.store;
    this.sessions = options.sessions;
    this.eventLog = options.eventLog;
    this.notify = options.notify;
  }

  /**
   * - A valid credential (this device id and key, device not revoked) is a known device: its
   *   name, locale and `lastSeenAt` are updated.
   * - Anything else is a new device with a fresh `dwd_` key; a revoked device's credential
   *   counts as new. Unless the owner is being created, a new device is published
   *   (`device.updated`) and announced (`notification.created`, “It was me” / “Revoke”).
   *
   * Runs in the caller's transaction; the caller must run `afterCommit` after it commits.
   */
  async completeSignIn(input: SignInInput, tx: Executor): Promise<CompletedSignIn> {
    const now = this.sessions.now();
    const known = await this.knownDevice(input.credential, tx);
    let device: DeviceRecord;
    let deviceKey: string | null = null;
    if (known !== null) {
      const updated = await this.store.updateDevice(
        known.id,
        { name: input.device.name, locale: input.device.locale, lastSeenAt: now },
        tx,
      );
      if (updated === null) throw new Error("device disappeared during sign-in");
      device = updated;
    } else {
      deviceKey = newToken("device");
      const at = now.toISOString();
      device = {
        id: randomUUID(),
        name: input.device.name,
        platform: input.device.platform,
        locale: input.device.locale,
        keyHash: hashToken(deviceKey),
        lastSeenAt: at,
        createdAt: at,
        confirmedAt: input.ownerCreated === true ? at : null,
        revokedAt: null,
      };
      await this.store.insertDevice(device, tx);
    }
    const { session, tokens, afterCommit } = await this.sessions.issue(
      device.id,
      device.platform,
      tx,
    );
    // Appended last: the append holds the event log head until commit.
    if (known === null && input.ownerCreated !== true) {
      await this.eventLog.append(
        [
          { type: "device.updated", payload: Device.parse(device) },
          { type: "notification.created", payload: this.notify.newDevice(device) },
        ],
        tx,
      );
    }
    return { device, isNew: known === null, deviceKey, session, tokens, afterCommit };
  }

  private async knownDevice(
    credential: DeviceCredential | null,
    tx: Executor,
  ): Promise<DeviceRecord | null> {
    if (credential === null) return null;
    const device = await this.store.findDeviceByKey(
      credential.deviceId,
      hashToken(credential.deviceKey),
      tx,
    );
    return device !== null && device.revokedAt === null ? device : null;
  }
}

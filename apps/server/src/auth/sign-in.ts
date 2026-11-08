import { randomUUID } from "node:crypto";

import {
  Device,
  type DeviceCredential,
  type DeviceInfo,
  type DeviceRecord,
  type OwnerRecord,
  type SessionRecord,
  type TokenPair,
} from "@diwan/contracts";

import type { Executor } from "../db/client.js";
import type { EventLog } from "../events/log.js";
import type { AuthNotify } from "./notify.js";
import type { AfterCommit, SessionService } from "./sessions.js";
import type { AuthStore } from "./store.js";
import { hashToken, newToken } from "./tokens.js";

/** Failed sign-in attempts in a row that lock sign-in. */
export const MAX_FAILED_ATTEMPTS = 5;
/** How long each consecutive lock lasts, in minutes; the fourth and later stay at the last. */
export const LOCK_STEPS_MINUTES = [1, 5, 15, 60] as const;

/** Sign-in is locked until `locked`. */
export interface Locked {
  locked: Date;
}

/**
 * What a counted sign-in attempt returns: its result on success, `"failed"` for wrong
 * credentials (counted), or `"totp_required"` (a right password still needing the two-step
 * code: not counted, and not a success either).
 */
export type AttemptOutcome<T> = T | "failed" | "totp_required";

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
    // Locks the device row, so concurrent sign-ins of one device issue one after the other and
    // the later one revokes the earlier one's session.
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

  /**
   * Runs a password or recovery-code attempt under the failed-attempt lock (docs/14 §2):
   * - While sign-in is locked it answers `{ locked }` without running `attempt`, so no password
   *   is hashed. The check is repeated under the owner row lock inside the transaction.
   * - `"failed"` adds one failure in one UPDATE. The fifth in a row locks sign-in for
   *   {@link LOCK_STEPS_MINUTES}[min(lockCount, 3)] minutes, starts the count again, and appends one
   *   `auth.failed_attempts` notification, all in the same transaction; that attempt answers
   *   `{ locked }`.
   * - Success resets the failure count and the escalation.
   * - `"totp_required"` changes nothing.
   *
   * The owner row stays locked for the whole attempt, so attempts run one at a time and each
   * sees the count the one before it left. `attempt` gets the owner as read under that lock.
   * A success that signed in a device must still run its `afterCommit`.
   */
  async withAttemptLimit<T>(
    attempt: (tx: Executor, owner: OwnerRecord) => Promise<AttemptOutcome<T>>,
  ): Promise<AttemptOutcome<T> | Locked> {
    const before = await this.store.getAttemptState();
    if (before === null) return "failed";
    const lockedBefore = this.activeLock(before.lockedUntil);
    if (lockedBefore !== null) return lockedBefore;
    return this.store.transaction(async (tx): Promise<AttemptOutcome<T> | Locked> => {
      const state = await this.store.getAttemptState(tx, true);
      if (state === null) return "failed";
      const locked = this.activeLock(state.lockedUntil);
      if (locked !== null) return locked;
      const owner = await this.store.getOwnerRecord(tx);
      if (owner === null) return "failed";
      const outcome = await attempt(tx, owner);
      if (outcome === "totp_required") return outcome;
      if (outcome === "failed") return this.countFailure(tx);
      await this.store.resetFailedAttempts(tx);
      return outcome;
    });
  }

  /**
   * The device this credential proves, or null for a new device (no credential, wrong key, or
   * revoked). Locks the device row until the transaction commits.
   */
  async knownDevice(
    credential: DeviceCredential | null,
    tx: Executor,
  ): Promise<DeviceRecord | null> {
    if (credential === null) return null;
    const device = await this.store.findDeviceByKey(
      credential.deviceId,
      hashToken(credential.deviceKey),
      tx,
      true,
    );
    return device !== null && device.revokedAt === null ? device : null;
  }

  private activeLock(lockedUntil: Date | null): Locked | null {
    if (lockedUntil === null) return null;
    return lockedUntil.getTime() > this.sessions.now().getTime() ? { locked: lockedUntil } : null;
  }

  private async countFailure(tx: Executor): Promise<"failed" | Locked> {
    const state = await this.store.addFailedAttempt(tx);
    if (state.failedAttempts < MAX_FAILED_ATTEMPTS) return "failed";
    const step = Math.min(state.lockCount, LOCK_STEPS_MINUTES.length - 1);
    const minutes = LOCK_STEPS_MINUTES[step] ?? 60;
    const until = new Date(this.sessions.now().getTime() + minutes * 60_000);
    await this.store.lockSignIn(until, tx);
    // Appended last: the append holds the event log head until commit.
    await this.eventLog.append(
      [
        {
          type: "notification.created",
          payload: this.notify.failedAttempts(MAX_FAILED_ATTEMPTS, minutes),
        },
      ],
      tx,
    );
    return { locked: until };
  }
}

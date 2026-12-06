import {
  type DeviceRecord,
  Owner,
  OwnerRecord,
  type Passkey,
  type SessionRecord,
  type UpdatePreference,
  type WorkingHours,
} from "@diwan/contracts";
import { and, asc, count, eq, gt, isNull, lt, lte, type SQL, sql } from "drizzle-orm";

import type { Database, Executor } from "../db/client.js";
import {
  devices,
  owner,
  passkeys,
  recoveryCodes,
  sessions,
  webauthnChallenges,
} from "../db/schema.js";
import { ChallengeRateLimitError } from "./errors.js";
import type { ChallengePurpose } from "./webauthn.js";

// Different from the migration lock. Shared by every process serving this database.
const CHALLENGE_LOCK = 0x64697763; // "diwc"
const CHALLENGE_WINDOW_MS = 60_000;
const CHALLENGES_PER_WINDOW = 60;

type DeviceRow = typeof devices.$inferSelect;
type SessionRow = typeof sessions.$inferSelect;
type PasskeyRow = typeof passkeys.$inferSelect;

/** The owner's profile and password hash, as `createOwner` writes them. */
export interface NewOwner {
  id: string;
  fullName: string;
  preferredName: string;
  email: string;
  timezone: string;
  workingHours: WorkingHours;
  updatePreference: UpdatePreference;
  passwordHash: string;
}

/** The owner's failed-attempt lock state (docs/14 §3). */
export interface AttemptState {
  failedAttempts: number;
  lockCount: number;
  lockedUntil: Date | null;
}

/** The owner's TOTP references: the active secret, one being set up, and the last step used. */
export interface TotpState {
  secretRef: string | null;
  pendingSecretRef: string | null;
  lastUsedStep: number | null;
}

/** Two-step sign-in as it is turned on. */
export interface ActiveTotp {
  secretRef: string;
  confirmedAt: Date;
  lastUsedStep: number;
}

/** Device fields that change after it is created. */
export type DevicePatch = Partial<{
  name: string;
  locale: DeviceRecord["locale"];
  lastSeenAt: Date;
  confirmedAt: Date;
  revokedAt: Date;
}>;

/** Session fields that change after it is issued. */
export type SessionPatch = Partial<{
  accessTokenHash: string;
  accessExpiresAt: Date;
  refreshTokenHash: string;
  previousRefreshTokenHash: string | null;
  refreshedAt: Date;
  authenticatedAt: Date;
  lastActiveAt: Date;
  expiresAt: Date;
  revokedAt: Date;
}>;

const iso = (value: Date): string => value.toISOString();
const isoOrNull = (value: Date | null): string | null => (value === null ? null : iso(value));

function toDeviceRecord(row: DeviceRow): DeviceRecord {
  return {
    id: row.id,
    name: row.name,
    platform: row.platform as DeviceRecord["platform"],
    locale: row.locale as DeviceRecord["locale"],
    keyHash: row.keyHash,
    lastSeenAt: iso(row.lastSeenAt),
    revokedAt: isoOrNull(row.revokedAt),
    createdAt: iso(row.createdAt),
    confirmedAt: isoOrNull(row.confirmedAt),
  };
}

function toSessionRecord(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    deviceId: row.deviceId,
    createdAt: iso(row.createdAt),
    lastActiveAt: iso(row.lastActiveAt),
    authenticatedAt: iso(row.authenticatedAt),
    expiresAt: iso(row.expiresAt),
    idleLockMinutes: row.idleLockMinutes,
    accessTokenHash: row.accessTokenHash,
    accessExpiresAt: iso(row.accessExpiresAt),
    refreshTokenHash: row.refreshTokenHash,
    previousRefreshTokenHash: row.previousRefreshTokenHash,
    refreshedAt: iso(row.refreshedAt),
    revokedAt: isoOrNull(row.revokedAt),
  };
}

function toPasskey(row: PasskeyRow): Passkey {
  return {
    id: row.id,
    name: row.name,
    publicKey: row.publicKey,
    counter: row.counter,
    transports: row.transports as Passkey["transports"],
    deviceId: row.deviceId,
    deviceType: row.deviceType as Passkey["deviceType"],
    backedUp: row.backedUp,
    createdAt: iso(row.createdAt),
    lastUsedAt: isoOrNull(row.lastUsedAt),
  };
}

/** A WebAuthn challenge as `insertChallenge` writes it. */
export interface NewChallenge {
  id: string;
  purpose: ChallengePurpose;
  /** base64url, as the options carry it. */
  challenge: string;
  /** The session an unlock or registration challenge belongs to; null for sign-in. */
  sessionId: string | null;
  expiresAt: Date;
}

/**
 * All auth SQL: owner, devices, sessions, passkeys, WebAuthn challenges and recovery codes. Timestamps come from
 * the caller's clock (never a database default), so the test clock drives every auth rule.
 * Methods take an optional transaction.
 */
export class AuthStore {
  private readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  /** Runs `work` in one transaction (routes that change several auth tables at once). */
  transaction<T>(work: (tx: Executor) => Promise<T>): Promise<T> {
    return this.db.transaction(work);
  }

  // ── Owner ────────────────────────────────────────────────────────────────

  async ownerExists(tx: Executor = this.db): Promise<boolean> {
    const rows = await tx.select({ id: owner.id }).from(owner).limit(1);
    return rows.length > 0;
  }

  /** Inserts the one owner row. A second insert fails on the singleton key. */
  async insertOwner(values: NewOwner, at: Date, tx: Executor = this.db): Promise<void> {
    await tx.insert(owner).values({
      ownerId: values.id,
      fullName: values.fullName,
      preferredName: values.preferredName,
      email: values.email,
      timezone: values.timezone,
      workingHours: values.workingHours,
      updatePreference: values.updatePreference,
      passwordHash: values.passwordHash,
      createdAt: at,
    });
  }

  /** The owner with passkeys and recovery codes, or null before the owner is created. */
  async getOwnerRecord(tx: Executor = this.db): Promise<OwnerRecord | null> {
    const [row] = await tx.select().from(owner).limit(1);
    if (row === undefined) return null;
    const keys = await tx.select().from(passkeys).orderBy(asc(passkeys.createdAt));
    const codes = await tx.select().from(recoveryCodes).orderBy(asc(recoveryCodes.createdAt));
    return OwnerRecord.parse({
      id: row.ownerId,
      fullName: row.fullName,
      preferredName: row.preferredName,
      email: row.email,
      passkeys: keys.map(toPasskey),
      timezone: row.timezone,
      workingHours: row.workingHours,
      updatePreference: row.updatePreference,
      createdAt: iso(row.createdAt),
      passwordHash: row.passwordHash,
      totp:
        row.totpSecretRef === null || row.totpConfirmedAt === null
          ? null
          : {
              secretRef: row.totpSecretRef,
              confirmedAt: iso(row.totpConfirmedAt),
              lastUsedStep: row.totpLastUsedStep,
            },
      recoveryCodes: codes.map((code) => ({ hash: code.hash, usedAt: isoOrNull(code.usedAt) })),
      failedAttempts: row.failedAttempts,
      lockCount: row.lockCount,
      lockedUntil: isoOrNull(row.lockedUntil),
    });
  }

  /** The public view of the owner: no hashes, secrets or lock state. */
  toOwner(record: OwnerRecord): Owner {
    return Owner.parse({ ...record, twoStepEnabled: record.totp !== null });
  }

  /** Changes the owner's timezone, working hours or update preference (B2, Settings). */
  async updateOwnerProfile(
    patch: {
      [K in "timezone" | "workingHours" | "updatePreference"]?: OwnerRecord[K] | undefined;
    },
    tx: Executor = this.db,
  ): Promise<void> {
    const set = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ) as Partial<typeof owner.$inferInsert>;
    await tx.update(owner).set(set).where(eq(owner.id, 1));
  }

  /** The lock state; pass `lock` inside a transaction to hold the owner row until it commits. */
  async getAttemptState(tx: Executor = this.db, lock = false): Promise<AttemptState | null> {
    const query = tx
      .select({
        failedAttempts: owner.failedAttempts,
        lockCount: owner.lockCount,
        lockedUntil: owner.lockedUntil,
      })
      .from(owner);
    const [row] = lock ? await query.for("update") : await query;
    return row ?? null;
  }

  /** Adds one failed attempt in a single statement; returns the state after it. */
  async addFailedAttempt(tx: Executor = this.db): Promise<AttemptState> {
    const [row] = await tx
      .update(owner)
      .set({ failedAttempts: sql`${owner.failedAttempts} + 1` })
      .returning({
        failedAttempts: owner.failedAttempts,
        lockCount: owner.lockCount,
        lockedUntil: owner.lockedUntil,
      });
    if (row === undefined) throw new Error("no owner to count a failed attempt for");
    return row;
  }

  /** Locks sign-in until `until`: one more lock, and the failure count starts again. */
  async lockSignIn(until: Date, tx: Executor = this.db): Promise<void> {
    await tx
      .update(owner)
      .set({ lockedUntil: until, lockCount: sql`${owner.lockCount} + 1`, failedAttempts: 0 });
  }

  /** A successful sign-in: no failures, and the next lock is the shortest again. */
  async resetFailedAttempts(tx: Executor = this.db): Promise<void> {
    await tx.update(owner).set({ failedAttempts: 0, lockCount: 0 });
  }

  /** Records the TOTP step just used, so its code cannot be used again. */
  async setTotpLastUsedStep(step: number, tx: Executor = this.db): Promise<void> {
    await tx.update(owner).set({ totpLastUsedStep: step });
  }

  /**
   * The owner's TOTP references, or null before the owner is created. Pass `lock` inside a
   * transaction to hold the owner row until it commits.
   */
  async getTotpState(tx: Executor = this.db, lock = false): Promise<TotpState | null> {
    const query = tx
      .select({
        secretRef: owner.totpSecretRef,
        pendingSecretRef: owner.totpPendingSecretRef,
        lastUsedStep: owner.totpLastUsedStep,
      })
      .from(owner);
    const [row] = lock ? await query.for("update") : await query;
    return row ?? null;
  }

  /** Points at a new secret being set up (or none); the active secret is left alone. */
  async setTotpPending(secretRef: string | null, tx: Executor = this.db): Promise<void> {
    await tx.update(owner).set({ totpPendingSecretRef: secretRef });
  }

  /**
   * Turns two-step sign-in on with this secret, or off with null. Either way nothing is being
   * set up any more. Delete the secrets these replace after this, not before (the owner row
   * references them).
   */
  async setTotp(totp: ActiveTotp | null, tx: Executor = this.db): Promise<void> {
    await tx.update(owner).set({
      totpSecretRef: totp?.secretRef ?? null,
      totpConfirmedAt: totp?.confirmedAt ?? null,
      totpLastUsedStep: totp?.lastUsedStep ?? null,
      totpPendingSecretRef: null,
    });
  }

  // ── Recovery codes ───────────────────────────────────────────────────────

  /** Marks the unused code with this hash used, atomically; false when there is none. */
  async useRecoveryCode(hash: string, at: Date, tx: Executor = this.db): Promise<boolean> {
    const rows = await tx
      .update(recoveryCodes)
      .set({ usedAt: at })
      .where(and(eq(recoveryCodes.hash, hash), isNull(recoveryCodes.usedAt)))
      .returning({ id: recoveryCodes.id });
    return rows.length > 0;
  }

  async countUnusedRecoveryCodes(tx: Executor = this.db): Promise<number> {
    const [row] = await tx
      .select({ left: count() })
      .from(recoveryCodes)
      .where(isNull(recoveryCodes.usedAt));
    return row?.left ?? 0;
  }

  /** Deletes every recovery code, used or not, and stores these hashes instead. */
  async replaceRecoveryCodes(
    hashes: readonly string[],
    at: Date,
    tx: Executor = this.db,
  ): Promise<void> {
    await tx.delete(recoveryCodes);
    await this.insertRecoveryCodes(hashes, at, tx);
  }

  async insertRecoveryCodes(
    hashes: readonly string[],
    at: Date,
    tx: Executor = this.db,
  ): Promise<void> {
    if (hashes.length === 0) return;
    await tx.insert(recoveryCodes).values(hashes.map((hash) => ({ hash, createdAt: at })));
  }

  // ── Devices ──────────────────────────────────────────────────────────────

  async insertDevice(device: DeviceRecord, tx: Executor = this.db): Promise<void> {
    await tx.insert(devices).values({
      id: device.id,
      name: device.name,
      platform: device.platform,
      locale: device.locale,
      keyHash: device.keyHash,
      createdAt: new Date(device.createdAt),
      lastSeenAt: new Date(device.lastSeenAt),
      confirmedAt: device.confirmedAt === null ? null : new Date(device.confirmedAt),
      revokedAt: device.revokedAt === null ? null : new Date(device.revokedAt),
    });
  }

  /** Pass `lock` inside a transaction to hold the device row until it commits. */
  async findDevice(id: string, tx: Executor = this.db, lock = false): Promise<DeviceRecord | null> {
    const query = tx.select().from(devices).where(eq(devices.id, id));
    const [row] = lock ? await query.for("update") : await query;
    return row === undefined ? null : toDeviceRecord(row);
  }

  /**
   * The device with this id and key hash, revoked or not; null if either does not match. Pass
   * `lock` inside a transaction to hold the device row until it commits.
   */
  async findDeviceByKey(
    deviceId: string,
    keyHash: string,
    tx: Executor = this.db,
    lock = false,
  ): Promise<DeviceRecord | null> {
    const query = tx
      .select()
      .from(devices)
      .where(and(eq(devices.id, deviceId), eq(devices.keyHash, keyHash)));
    const [row] = lock ? await query.for("update") : await query;
    return row === undefined ? null : toDeviceRecord(row);
  }

  async listDevices(tx: Executor = this.db): Promise<DeviceRecord[]> {
    const rows = await tx.select().from(devices).orderBy(asc(devices.createdAt), asc(devices.id));
    return rows.map(toDeviceRecord);
  }

  async updateDevice(
    id: string,
    patch: DevicePatch,
    tx: Executor = this.db,
  ): Promise<DeviceRecord | null> {
    const [row] = await tx.update(devices).set(patch).where(eq(devices.id, id)).returning();
    return row === undefined ? null : toDeviceRecord(row);
  }

  // ── Sessions ─────────────────────────────────────────────────────────────

  async insertSession(session: SessionRecord, tx: Executor = this.db): Promise<void> {
    await tx.insert(sessions).values({
      id: session.id,
      deviceId: session.deviceId,
      accessTokenHash: session.accessTokenHash,
      accessExpiresAt: new Date(session.accessExpiresAt),
      refreshTokenHash: session.refreshTokenHash,
      previousRefreshTokenHash: session.previousRefreshTokenHash,
      refreshedAt: new Date(session.refreshedAt),
      authenticatedAt: new Date(session.authenticatedAt),
      lastActiveAt: new Date(session.lastActiveAt),
      expiresAt: new Date(session.expiresAt),
      idleLockMinutes: session.idleLockMinutes,
      createdAt: new Date(session.createdAt),
      revokedAt: session.revokedAt === null ? null : new Date(session.revokedAt),
    });
  }

  private async findSession(
    where: SQL,
    tx: Executor,
    lock: boolean,
  ): Promise<SessionRecord | null> {
    const query = tx.select().from(sessions).where(where);
    const [row] = lock ? await query.for("update") : await query;
    return row === undefined ? null : toSessionRecord(row);
  }

  /**
   * A session whose device is not revoked: revoking a device cuts its sessions whatever the
   * path. `lock` holds the device row and then the session row until the transaction commits
   * (the order a device revoke writes them in).
   */
  private async findLiveDeviceSession(
    where: SQL,
    tx: Executor,
    lock = false,
  ): Promise<SessionRecord | null> {
    const query = tx
      .select({ session: sessions })
      .from(sessions)
      .innerJoin(devices, and(eq(devices.id, sessions.deviceId), isNull(devices.revokedAt)))
      .where(where);
    const [row] = lock ? await query.for("update", { of: [devices, sessions] }) : await query;
    return row === undefined ? null : toSessionRecord(row.session);
  }

  /**
   * The session, or null when it is unknown or its device is revoked. Pass `lock` inside a
   * transaction to hold its device and session rows until it commits.
   */
  findSessionById(id: string, tx: Executor = this.db, lock = false): Promise<SessionRecord | null> {
    return this.findLiveDeviceSession(eq(sessions.id, id), tx, lock);
  }

  /** The session whatever the state of its device: revoked ones too. */
  findAnySessionById(id: string, tx: Executor = this.db): Promise<SessionRecord | null> {
    return this.findSession(eq(sessions.id, id), tx, false);
  }

  /** The session holding this access token, or null when unknown or its device is revoked. */
  findSessionByAccessHash(hash: string, tx: Executor = this.db): Promise<SessionRecord | null> {
    return this.findLiveDeviceSession(eq(sessions.accessTokenHash, hash), tx);
  }

  /** Pass `lock` inside a transaction to hold the row until it commits. */
  findSessionByRefreshHash(
    hash: string,
    tx: Executor = this.db,
    lock = false,
  ): Promise<SessionRecord | null> {
    return this.findSession(eq(sessions.refreshTokenHash, hash), tx, lock);
  }

  findSessionByPreviousRefreshHash(
    hash: string,
    tx: Executor = this.db,
    lock = false,
  ): Promise<SessionRecord | null> {
    return this.findSession(eq(sessions.previousRefreshTokenHash, hash), tx, lock);
  }

  async updateSession(
    id: string,
    patch: SessionPatch,
    tx: Executor = this.db,
  ): Promise<SessionRecord | null> {
    const [row] = await tx.update(sessions).set(patch).where(eq(sessions.id, id)).returning();
    return row === undefined ? null : toSessionRecord(row);
  }

  /** Sets `last_active_at` to `at` only if it is older than `before`; one statement, no read. */
  async touchSession(id: string, at: Date, before: Date, tx: Executor = this.db): Promise<void> {
    await tx
      .update(sessions)
      .set({ lastActiveAt: at })
      .where(
        and(eq(sessions.id, id), lt(sessions.lastActiveAt, before), isNull(sessions.revokedAt)),
      );
  }

  /** Revokes the live sessions of a device or one session; returns the ids it revoked. */
  async revokeSessions(
    where: { deviceId: string } | { sessionId: string },
    at: Date,
    tx: Executor = this.db,
  ): Promise<string[]> {
    const match =
      "deviceId" in where
        ? eq(sessions.deviceId, where.deviceId)
        : eq(sessions.id, where.sessionId);
    const rows = await tx
      .update(sessions)
      .set({ revokedAt: at })
      .where(and(match, isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    return rows.map((row) => row.id);
  }

  // ── Passkeys ─────────────────────────────────────────────────────────────

  /** Pass `lock` inside a transaction to hold the row until it commits. */
  async findPasskey(id: string, tx: Executor = this.db, lock = false): Promise<Passkey | null> {
    const query = tx.select().from(passkeys).where(eq(passkeys.id, id));
    const [row] = lock ? await query.for("update") : await query;
    return row === undefined ? null : toPasskey(row);
  }

  /** Saves a passkey; false when one with this credential id exists already. */
  async insertPasskey(passkey: Passkey, tx: Executor = this.db): Promise<boolean> {
    const rows = await tx
      .insert(passkeys)
      .values({
        id: passkey.id,
        name: passkey.name,
        publicKey: passkey.publicKey,
        counter: passkey.counter,
        transports: passkey.transports,
        deviceId: passkey.deviceId,
        deviceType: passkey.deviceType,
        backedUp: passkey.backedUp,
        createdAt: new Date(passkey.createdAt),
        lastUsedAt: passkey.lastUsedAt === null ? null : new Date(passkey.lastUsedAt),
      })
      .onConflictDoNothing({ target: passkeys.id })
      .returning({ id: passkeys.id });
    return rows.length > 0;
  }

  /**
   * Deletes every `singleDevice` passkey bound to this device; returns how many. Transports are
   * unauthenticated client hints, so a passkey claiming `usb` or `nfc` is deleted too (fail
   * closed): a hardware security key used on the device must be registered again.
   */
  async deleteSingleDevicePasskeys(deviceId: string, tx: Executor = this.db): Promise<number> {
    const rows = await tx
      .delete(passkeys)
      .where(and(eq(passkeys.deviceId, deviceId), eq(passkeys.deviceType, "singleDevice")))
      .returning({ id: passkeys.id });
    return rows.length;
  }

  /** A successful assertion: the new signature counter and the time of use. */
  async usePasskey(id: string, counter: number, at: Date, tx: Executor = this.db): Promise<void> {
    await tx.update(passkeys).set({ counter, lastUsedAt: at }).where(eq(passkeys.id, id));
  }

  // ── WebAuthn challenges ──────────────────────────────────────────────────

  /**
   * Stores a challenge and prunes expired ones. Anonymous sign-in issuance has a persistent
   * rolling budget, checked and inserted under one transaction lock across server processes.
   * Used challenges still count until the window passes. Authenticated unlock/registration
   * use their caller's transaction and are independent of the anonymous budget.
   */
  async insertChallenge(challenge: NewChallenge, now: () => Date, tx?: Executor): Promise<void> {
    const work = async (executor: Executor) => {
      if (challenge.purpose === "sign_in") {
        await executor.execute(sql`SELECT pg_advisory_xact_lock(${CHALLENGE_LOCK})`);
      }
      // Read the clock after waiting for the budget lock, not before entering its queue.
      const at = now();
      await executor.delete(webauthnChallenges).where(lte(webauthnChallenges.expiresAt, at));
      if (challenge.purpose === "sign_in") {
        const recent = await executor
          .select({ createdAt: webauthnChallenges.createdAt })
          .from(webauthnChallenges)
          .where(
            and(
              eq(webauthnChallenges.purpose, "sign_in"),
              gt(webauthnChallenges.createdAt, new Date(at.getTime() - CHALLENGE_WINDOW_MS)),
            ),
          )
          .orderBy(asc(webauthnChallenges.createdAt))
          .limit(CHALLENGES_PER_WINDOW);
        const oldest = recent[0];
        if (recent.length >= CHALLENGES_PER_WINDOW && oldest !== undefined) {
          const wait = oldest.createdAt.getTime() + CHALLENGE_WINDOW_MS - at.getTime();
          throw new ChallengeRateLimitError(Math.max(1, Math.ceil(wait / 1000)));
        }
      }
      await executor.insert(webauthnChallenges).values({ ...challenge, createdAt: at });
    };
    await (tx === undefined ? this.db.transaction(work) : work(tx));
  }

  /**
   * Uses up an unused, unexpired challenge with this id and purpose (and session, for unlock and
   * registration) in one UPDATE, so of two concurrent uses one wins. Returns the challenge, or
   * null when there is no such challenge.
   */
  async consumeChallenge(
    id: string,
    purpose: ChallengePurpose,
    sessionId: string | null,
    now: Date,
    tx: Executor = this.db,
  ): Promise<string | null> {
    const [row] = await tx
      .update(webauthnChallenges)
      .set({ usedAt: now })
      .where(
        and(
          eq(webauthnChallenges.id, id),
          eq(webauthnChallenges.purpose, purpose),
          sessionId === null
            ? isNull(webauthnChallenges.sessionId)
            : eq(webauthnChallenges.sessionId, sessionId),
          isNull(webauthnChallenges.usedAt),
          gt(webauthnChallenges.expiresAt, now),
        ),
      )
      .returning({ challenge: webauthnChallenges.challenge });
    return row?.challenge ?? null;
  }
}

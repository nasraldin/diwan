import { randomUUID } from "node:crypto";

import {
  type DeviceCredential,
  type Platform,
  type SessionRecord,
  StreamCloseCode,
  type TokenPair,
  idleLockMinutes,
} from "@diwan/contracts";

import type { Database, Executor } from "../db/client.js";
import type { AuthStore } from "./store.js";
import type { StreamRegistry } from "./streams.js";
import { hashToken, newToken } from "./tokens.js";

const MINUTE = 60_000;
/** Access tokens last 15 minutes. */
export const ACCESS_TTL_MS = 15 * MINUTE;
/** A session ends 30 days after its last refresh (sliding). */
export const REFRESH_TTL_MS = 30 * 24 * 60 * MINUTE;
/** The refresh token just replaced is accepted once more within this, from the same device. */
export const REFRESH_GRACE_MS = 60_000;
/** `last_active_at` is written at most this often. */
export const TOUCH_INTERVAL_MS = 30_000;

const ACCESS_TOKEN = /^dwa_[A-Za-z0-9_-]{43}$/;
const REFRESH_TOKEN = /^dwr_[A-Za-z0-9_-]{43}$/;

/**
 * Closes the streams of sessions a call ended. Call it once the transaction commits; it does
 * nothing the second time. Methods that own their transaction call it themselves.
 */
export type AfterCommit = () => void;

/** `ended`: revoked or past `expiresAt`. `locked`: idle for more than its lock minutes. */
export type SessionState = "active" | "locked" | "ended";

const ms = (timestamp: string): number => new Date(timestamp).getTime();

/** Where a session stands at `now`, ignoring its access token (streams outlive it). */
export function sessionState(session: SessionRecord, now: Date): SessionState {
  const at = now.getTime();
  if (session.revokedAt !== null || at >= ms(session.expiresAt)) return "ended";
  if (at - ms(session.lastActiveAt) > session.idleLockMinutes * MINUTE) return "locked";
  return "active";
}

export interface SessionServiceOptions {
  db: Database;
  store: AuthStore;
  streams: StreamRegistry;
  /** The clock every decision uses. */
  now: () => Date;
}

/**
 * Device sessions (docs/14 §3): one rotating access and refresh token pair per signed-in
 * device. Only token hashes are stored. Ending a session closes its event streams with 4401.
 */
export class SessionService {
  /** The clock; the auth hook and routes read time through it too. */
  readonly now: () => Date;
  private readonly db: Database;
  private readonly store: AuthStore;
  private readonly streams: StreamRegistry;

  constructor(options: SessionServiceOptions) {
    this.db = options.db;
    this.store = options.store;
    this.streams = options.streams;
    this.now = options.now;
  }

  /**
   * Signs a device in: a new session that is authenticated now, with fresh tokens. The device's
   * earlier sessions are revoked (one session per device). Their streams close after commit:
   * here when no `tx` is passed, otherwise when the caller runs `afterCommit`.
   */
  async issue(
    deviceId: string,
    platform: Platform,
    tx?: Executor,
  ): Promise<{ session: SessionRecord; tokens: TokenPair; afterCommit: AfterCommit }> {
    return this.inTransaction(
      tx,
      (executor) => this.issueIn(deviceId, platform, executor),
      (result) => result.afterCommit,
    );
  }

  private async issueIn(
    deviceId: string,
    platform: Platform,
    tx: Executor,
  ): Promise<{ session: SessionRecord; tokens: TokenPair; afterCommit: AfterCommit }> {
    const now = this.now();
    const revoked = await this.store.revokeSessions({ deviceId }, now, tx);
    const { tokens, hashes } = mint(now);
    const at = now.toISOString();
    const session: SessionRecord = {
      id: randomUUID(),
      deviceId,
      createdAt: at,
      lastActiveAt: at,
      authenticatedAt: at,
      expiresAt: tokens.refreshExpiresAt,
      idleLockMinutes: idleLockMinutes[platform],
      accessTokenHash: hashes.access,
      accessExpiresAt: tokens.accessExpiresAt,
      refreshTokenHash: hashes.refresh,
      previousRefreshTokenHash: null,
      refreshedAt: at,
      revokedAt: null,
    };
    await this.store.insertSession(session, tx);
    return { session, tokens, afterCommit: this.closer({ sessionIds: revoked }) };
  }

  /**
   * The session an access token belongs to, or null when the token is malformed, unknown,
   * expired, or its session has ended. `locked` says whether it is idle-locked.
   */
  async authenticate(
    accessToken: string,
  ): Promise<{ session: SessionRecord; locked: boolean } | null> {
    if (!ACCESS_TOKEN.test(accessToken)) return null;
    const session = await this.store.findSessionByAccessHash(hashToken(accessToken));
    if (session === null) return null;
    const now = this.now();
    if (now.getTime() >= ms(session.accessExpiresAt)) return null;
    const state = sessionState(session, now);
    if (state === "ended") return null;
    return { session, locked: state === "locked" };
  }

  /** Where a session stands now; an unknown id has `ended`. Open streams check this each ping. */
  async state(sessionId: string): Promise<SessionState> {
    const session = await this.store.findSessionById(sessionId);
    return session === null ? "ended" : sessionState(session, this.now());
  }

  /**
   * Records activity: moves `lastActiveAt` to now when it is older than 30 s. Pass the
   * `lastActiveAt` already read to skip the write when it is recent; the UPDATE is still
   * conditional, so a stale value only costs a no-op statement.
   */
  async touch(sessionId: string, lastActiveAt?: string): Promise<void> {
    const now = this.now();
    const before = new Date(now.getTime() - TOUCH_INTERVAL_MS);
    if (lastActiveAt !== undefined && ms(lastActiveAt) >= before.getTime()) return;
    await this.store.touchSession(sessionId, now, before);
  }

  /** A sign-in or passkey unlock on this session: it may change credentials for a while. */
  async markAuthenticated(sessionId: string, tx: Executor = this.db): Promise<void> {
    const now = this.now();
    await this.store.updateSession(sessionId, { authenticatedAt: now, lastActiveAt: now }, tx);
  }

  /**
   * Rotates a session's tokens.
   * - The current refresh token, with the session's own device credential, gets a new pair.
   *   With any other credential it gets null and the session is left alone.
   * - The token it just replaced gets one more new pair within 60 s of the rotation, from the
   *   same device (a client whose answer was lost retries). Any other use of it, or a use after
   *   60 s, is reuse: the session is revoked and `"reused"` returned.
   * - Anything else (unknown, older, expired or revoked) is null.
   */
  async refresh(
    refreshToken: string,
    credential: DeviceCredential,
  ): Promise<TokenPair | "reused" | null> {
    if (!REFRESH_TOKEN.test(refreshToken)) return null;
    const hash = hashToken(refreshToken);
    const result = await this.db.transaction(async (tx) => {
      const current = await this.store.findSessionByRefreshHash(hash, tx, true);
      if (current !== null) {
        // A refresh can wait behind another session write until its deadline has passed.
        const now = this.now();
        if (sessionState(current, now) === "ended") return null;
        if (!(await this.isSessionDevice(current, credential, tx))) return null;
        return this.rotate(current, now, tx);
      }
      const previous = await this.store.findSessionByPreviousRefreshHash(hash, tx, true);
      const now = this.now();
      if (previous === null || sessionState(previous, now) === "ended") return null;
      const inGrace = now.getTime() - ms(previous.refreshedAt) <= REFRESH_GRACE_MS;
      if (inGrace && (await this.isSessionDevice(previous, credential, tx))) {
        return this.rotate(previous, now, tx);
      }
      await this.store.revokeSessions({ sessionId: previous.id }, now, tx);
      return { reused: previous.id };
    });
    if (result !== null && "reused" in result) {
      this.closeStreams([result.reused]);
      return "reused";
    }
    return result;
  }

  /**
   * Ends one session (sign-out). Its streams close after commit: here when no `tx` is passed,
   * otherwise when the caller runs the returned `afterCommit`.
   */
  async revoke(sessionId: string, tx?: Executor): Promise<AfterCommit> {
    return this.inTransaction(
      tx,
      async (executor) => {
        const revoked = await this.store.revokeSessions({ sessionId }, this.now(), executor);
        return this.closer({ sessionIds: revoked });
      },
      self,
    );
  }

  /**
   * Revokes a device: sets its `revokedAt` and ends all its sessions, in one transaction. The
   * only way to revoke a device. Streams close after commit, as for {@link revoke}.
   */
  async revokeDevice(deviceId: string, tx?: Executor): Promise<AfterCommit> {
    return this.inTransaction(
      tx,
      async (executor) => {
        const now = this.now();
        await this.store.updateDevice(deviceId, { revokedAt: now }, executor);
        await this.store.revokeSessions({ deviceId }, now, executor);
        return this.closer({ deviceId });
      },
      self,
    );
  }

  /**
   * Runs `work` in the caller's transaction, or in its own and then runs the returned
   * `afterCommit` once it has committed.
   */
  private async inTransaction<T>(
    tx: Executor | undefined,
    work: (tx: Executor) => Promise<T>,
    afterCommit: (result: T) => AfterCommit,
  ): Promise<T> {
    if (tx !== undefined) return work(tx);
    const result = await this.db.transaction(work);
    afterCommit(result)();
    return result;
  }

  /** A once-only closure that closes the streams of these sessions or this device with 4401. */
  private closer(where: { sessionIds: readonly string[] } | { deviceId: string }): AfterCommit {
    let done = false;
    return () => {
      if (done) return;
      done = true;
      if ("deviceId" in where) {
        this.streams.close({ deviceId: where.deviceId }, StreamCloseCode.sessionEnded);
      } else {
        this.closeStreams(where.sessionIds);
      }
    };
  }

  private async isSessionDevice(
    session: SessionRecord,
    credential: DeviceCredential,
    tx: Executor,
  ): Promise<boolean> {
    if (credential.deviceId !== session.deviceId) return false;
    const device = await this.store.findDeviceByKey(
      credential.deviceId,
      hashToken(credential.deviceKey),
      tx,
    );
    return device !== null && device.revokedAt === null;
  }

  /** New pair; the refresh token being replaced becomes the previous one; 30 days slide. */
  private async rotate(session: SessionRecord, now: Date, tx: Executor): Promise<TokenPair> {
    const { tokens, hashes } = mint(now);
    await this.store.updateSession(
      session.id,
      {
        accessTokenHash: hashes.access,
        accessExpiresAt: new Date(tokens.accessExpiresAt),
        refreshTokenHash: hashes.refresh,
        previousRefreshTokenHash: session.refreshTokenHash,
        refreshedAt: now,
        expiresAt: new Date(tokens.refreshExpiresAt),
      },
      tx,
    );
    return tokens;
  }

  private closeStreams(sessionIds: readonly string[]): void {
    for (const sessionId of sessionIds) {
      this.streams.close({ sessionId }, StreamCloseCode.sessionEnded);
    }
  }
}

const self = (close: AfterCommit): AfterCommit => close;

function mint(now: Date): { tokens: TokenPair; hashes: { access: string; refresh: string } } {
  const accessToken = newToken("access");
  const refreshToken = newToken("refresh");
  return {
    tokens: {
      accessToken,
      accessExpiresAt: new Date(now.getTime() + ACCESS_TTL_MS).toISOString(),
      refreshToken,
      refreshExpiresAt: new Date(now.getTime() + REFRESH_TTL_MS).toISOString(),
    },
    hashes: { access: hashToken(accessToken), refresh: hashToken(refreshToken) },
  };
}

import { randomUUID } from "node:crypto";

import {
  Device,
  type OwnerRecord,
  type Passkey,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  Session,
  type SignInResult,
  addPasskey,
  getPasskeyRegistrationOptions,
  getPasskeySignInOptions,
  getUnlockOptions,
  refreshSession,
  signInWithPassword,
  signInWithPasskey,
  signInWithRecoveryCode,
  signOut,
  unlockSession,
} from "@diwan/contracts";
import type { FastifyInstance } from "fastify";

import { verifyPassword } from "../auth/password.js";
import { hashRecoveryCode, normaliseRecoveryCode } from "../auth/recovery-codes.js";
import type { SecretStore } from "../auth/secrets.js";
import type { SessionService } from "../auth/sessions.js";
import type { CompletedSignIn, Locked, SignInInput, SignInService } from "../auth/sign-in.js";
import type { AuthStore } from "../auth/store.js";
import { verifyTotp } from "../auth/totp.js";
import { CHALLENGE_TTL_MS, type ChallengePurpose, type Webauthn } from "../auth/webauthn.js";
import type { Executor } from "../db/client.js";
import type { EventLog } from "../events/log.js";
import { registerRoute } from "../http/route.js";

export interface AuthRouteOptions {
  store: AuthStore;
  sessions: SessionService;
  signIn: SignInService;
  secrets: SecretStore;
  webauthn: Webauthn;
  eventLog: EventLog;
  now: () => Date;
}

const error = <C extends string>(code: C) => ({ code, issues: [], retryAfterSeconds: null });

/** A completed sign-in and the owner and codes left as they stand after it. */
interface SignedIn {
  completed: CompletedSignIn;
  owner: OwnerRecord;
  recoveryCodesLeft: number;
}

/**
 * Sign-in with the password or a recovery code (counted toward the failed-attempt lock) or a
 * passkey (not counted, and not blocked by the lock), passkey unlock and registration, token
 * refresh and sign-out (docs/14 §3). Nothing here logs a password, code, token, key, challenge
 * or assertion.
 */
export function registerAuthRoutes(app: FastifyInstance, options: AuthRouteOptions): void {
  const { store, sessions, signIn, secrets, webauthn, eventLog, now } = options;

  /** 429 with the whole seconds left, in the body and in `Retry-After`. */
  const lockedReply = ({ locked }: Locked) => {
    const seconds = Math.max(1, Math.ceil((locked.getTime() - now().getTime()) / 1000));
    return {
      status: 429 as const,
      body: { ...error("too_many_attempts"), retryAfterSeconds: seconds },
      headers: { "retry-after": String(seconds) },
    };
  };

  /** Signs the device in, then reads the owner and codes left in the same transaction. */
  const finish = async (input: SignInInput, tx: Executor): Promise<SignedIn> => {
    const completed = await signIn.completeSignIn(input, tx);
    const owner = await store.getOwnerRecord(tx);
    if (owner === null) throw new Error("owner disappeared during sign-in");
    return { completed, owner, recoveryCodesLeft: await store.countUnusedRecoveryCodes(tx) };
  };

  /** Runs `afterCommit` (the transaction has committed) and builds the public result. */
  const result = ({ completed, owner, recoveryCodesLeft }: SignedIn): SignInResult => {
    completed.afterCommit();
    return {
      owner: store.toOwner(owner),
      device: Device.parse(completed.device),
      session: Session.parse(completed.session),
      tokens: completed.tokens,
      // Only a new device gets its key; completeSignIn leaves it null for a known one.
      deviceKey: completed.isNew ? completed.deviceKey : null,
      recoveryCodesLeft,
    };
  };

  registerRoute(app, signInWithPassword, async ({ body }) => {
    const device = { device: body.device, credential: body.credential };
    const outcome = await signIn.withAttemptLimit<SignedIn>(async (tx, owner) => {
      if (!(await verifyPassword(body.password, owner.passwordHash))) return "failed";
      // Two-step sign-in is asked for only on a device that has not signed in before.
      if (owner.totp !== null && (await signIn.knownDevice(body.credential, tx)) === null) {
        if (body.twoStepCode === null) return "totp_required";
        const secret = await secrets.get(owner.totp.secretRef);
        const step = verifyTotp(secret, body.twoStepCode, now(), owner.totp.lastUsedStep);
        if (step === null) return "failed";
        await store.setTotpLastUsedStep(step, tx);
      }
      return finish(device, tx);
    });
    if (outcome === "failed") return { status: 401, body: error("unauthorized") };
    if (outcome === "totp_required") return { status: 401, body: error("totp_required") };
    if ("locked" in outcome) return lockedReply(outcome);
    return { status: 200, body: result(outcome) };
  });

  registerRoute(app, signInWithRecoveryCode, async ({ body }) => {
    const normalised = normaliseRecoveryCode(body.recoveryCode);
    const outcome = await signIn.withAttemptLimit<SignedIn>(async (tx) => {
      if (normalised === null) return "failed";
      // One UPDATE … WHERE used_at IS NULL: of two concurrent uses, one wins.
      if (!(await store.useRecoveryCode(hashRecoveryCode(normalised), now(), tx))) return "failed";
      return finish({ device: body.device, credential: body.credential }, tx);
    });
    if (outcome === "failed" || outcome === "totp_required") {
      return { status: 401, body: error("unauthorized") };
    }
    if ("locked" in outcome) return lockedReply(outcome);
    return { status: 200, body: result(outcome) };
  });

  /** Stores a new challenge for these options and returns its id with them. */
  const challenge = async <O extends { challenge: string }>(
    purpose: ChallengePurpose,
    sessionId: string | null,
    options: O,
  ): Promise<{ challengeId: string; options: O }> => {
    const at = now();
    const challengeId = randomUUID();
    await store.insertChallenge(
      {
        id: challengeId,
        purpose,
        challenge: options.challenge,
        sessionId,
        expiresAt: new Date(at.getTime() + CHALLENGE_TTL_MS),
      },
      at,
    );
    return { challengeId, options };
  };

  const ownerRecord = async (tx?: Executor): Promise<OwnerRecord> => {
    const owner = await store.getOwnerRecord(tx);
    if (owner === null) throw new Error("a signed-in session without an owner");
    return owner;
  };

  registerRoute(app, getPasskeySignInOptions, async () => {
    const options: PublicKeyCredentialRequestOptionsJSON = await webauthn.signInOptions();
    return { status: 200, body: await challenge("sign_in", null, options) };
  });

  registerRoute(app, signInWithPasskey, async ({ body }) => {
    // Used up first, in its own statement: a failed check cannot be retried with it.
    const expected = await store.consumeChallenge(body.challengeId, "sign_in", null, now());
    if (expected === null) return { status: 401, body: error("unauthorized") };
    // Not under withAttemptLimit: a passkey works during a lock and its failures are not counted.
    const outcome = await store.transaction(async (tx): Promise<SignedIn | null> => {
      // The owner row first (lock order: owner → device → event log head).
      if ((await store.getAttemptState(tx, true)) === null) return null;
      const passkey = await store.findPasskey(body.response.id, tx, true);
      if (passkey === null) return null;
      const verified = await webauthn.verifySignIn(body.response, expected, passkey);
      if (verified === null) return null;
      await store.usePasskey(passkey.id, verified.newCounter, now(), tx);
      // A successful sign-in resets the failure count and the escalation.
      await store.resetFailedAttempts(tx);
      return finish({ device: body.device, credential: body.credential }, tx);
    });
    if (outcome === null) return { status: 401, body: error("unauthorized") };
    return { status: 200, body: result(outcome) };
  });

  registerRoute(app, getUnlockOptions, async ({ auth }) => {
    if (auth === undefined) throw new Error("unlock without a session");
    const { passkeys } = await ownerRecord();
    if (passkeys.length === 0) return { status: 409, body: error("no_passkey") };
    const options = await webauthn.signInOptions(passkeys);
    return { status: 200, body: await challenge("unlock", auth.session.id, options) };
  });

  registerRoute(app, unlockSession, async ({ auth, body }) => {
    if (auth === undefined) throw new Error("unlock without a session");
    const sessionId = auth.session.id;
    const expected = await store.consumeChallenge(body.challengeId, "unlock", sessionId, now());
    if (expected === null) return { status: 401, body: error("unauthorized") };
    const unlocked = await store.transaction(async (tx) => {
      const passkey = await store.findPasskey(body.response.id, tx, true);
      if (passkey === null) return null;
      const verified = await webauthn.verifySignIn(body.response, expected, passkey);
      if (verified === null) return null;
      await store.usePasskey(passkey.id, verified.newCounter, now(), tx);
      // Active again, and re-authenticated: the same session on the same device.
      await sessions.markAuthenticated(sessionId, tx);
      return store.findSessionById(sessionId, tx);
    });
    if (unlocked === null) return { status: 401, body: error("unauthorized") };
    return { status: 200, body: Session.parse(unlocked) };
  });

  registerRoute(app, getPasskeyRegistrationOptions, async ({ auth }) => {
    if (auth === undefined) throw new Error("passkey registration without a session");
    const owner = await ownerRecord();
    const options: PublicKeyCredentialCreationOptionsJSON = await webauthn.registrationOptions(
      owner,
      owner.passkeys,
    );
    return { status: 200, body: await challenge("register", auth.session.id, options) };
  });

  registerRoute(app, addPasskey, async ({ auth, body }) => {
    if (auth === undefined) throw new Error("passkey registration without a session");
    const at = now();
    const expected = await store.consumeChallenge(
      body.challengeId,
      "register",
      auth.session.id,
      at,
    );
    if (expected === null) return { status: 400, body: error("bad_request") };
    const verified = await webauthn.verifyRegistration(body.response, expected);
    if (verified === null) return { status: 400, body: error("bad_request") };
    const passkey: Passkey = {
      ...verified,
      name: body.name,
      deviceId: auth.deviceId,
      createdAt: at.toISOString(),
      lastUsedAt: null,
    };
    const saved = await store.transaction(async (tx) => {
      // The owner row first (lock order: owner → device → event log head).
      if ((await store.getAttemptState(tx, true)) === null) return false;
      if (!(await store.insertPasskey(passkey, tx))) return false;
      const owner = store.toOwner(await ownerRecord(tx));
      // Appended last: the append holds the event log head until commit.
      await eventLog.append([{ type: "owner.updated", payload: owner }], tx);
      return true;
    });
    if (!saved) return { status: 400, body: error("bad_request") };
    return { status: 201, body: passkey };
  });

  registerRoute(app, refreshSession, async ({ body }) => {
    const tokens = await sessions.refresh(body.refreshToken, body.credential);
    // "reused" has revoked the session already; either way the client signs in again.
    if (tokens === null || tokens === "reused") {
      return { status: 401, body: error("unauthorized") };
    }
    return { status: 200, body: tokens };
  });

  registerRoute(app, signOut, async ({ auth }) => {
    if (auth === undefined) throw new Error("sign-out without a session");
    // Its own transaction: the session's streams close once it commits.
    await sessions.revoke(auth.session.id);
    const ended = await store.findSessionById(auth.session.id);
    if (ended === null) throw new Error("signed-out session not found");
    return { status: 200, body: Session.parse(ended) };
  });
}

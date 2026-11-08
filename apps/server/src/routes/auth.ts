import {
  Device,
  type OwnerRecord,
  Session,
  type SignInResult,
  refreshSession,
  signInWithPassword,
  signInWithRecoveryCode,
  signOut,
} from "@diwan/contracts";
import type { FastifyInstance } from "fastify";

import { verifyPassword } from "../auth/password.js";
import { hashRecoveryCode, normaliseRecoveryCode } from "../auth/recovery-codes.js";
import type { SecretStore } from "../auth/secrets.js";
import type { SessionService } from "../auth/sessions.js";
import type { CompletedSignIn, Locked, SignInInput, SignInService } from "../auth/sign-in.js";
import type { AuthStore } from "../auth/store.js";
import { verifyTotp } from "../auth/totp.js";
import type { Executor } from "../db/client.js";
import { registerRoute } from "../http/route.js";

export interface AuthRouteOptions {
  store: AuthStore;
  sessions: SessionService;
  signIn: SignInService;
  secrets: SecretStore;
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
 * Sign-in with the password or a recovery code (counted toward the failed-attempt lock),
 * token refresh and sign-out (docs/14 §2–3). Nothing here logs a password, code, token or key.
 */
export function registerAuthRoutes(app: FastifyInstance, options: AuthRouteOptions): void {
  const { store, sessions, signIn, secrets, now } = options;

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

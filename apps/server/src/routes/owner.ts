import { randomUUID } from "node:crypto";

import {
  Device,
  Session,
  ValidationMessage,
  type WorkingHours,
  createOwner,
  getAuthStatus,
  getOwner,
} from "@diwan/contracts";
import type { FastifyInstance } from "fastify";

import { checkPassword, hashPassword } from "../auth/password.js";
import { hashRecoveryCode, newRecoveryCodes } from "../auth/recovery-codes.js";
import type { SetupCode } from "../auth/setup-code.js";
import type { SignInService } from "../auth/sign-in.js";
import type { AuthStore } from "../auth/store.js";
import { registerRoute } from "../http/route.js";

export interface OwnerRouteOptions {
  store: AuthStore;
  signIn: SignInService;
  /** Made at start when there was no owner; null when the owner existed already. */
  setupCode: SetupCode | null;
  now: () => Date;
}

/** Sunday to Thursday, 09:00–18:00 (ISO weekdays: 7 is Sunday). The owner changes it later. */
export const DEFAULT_WORKING_HOURS: WorkingHours = {
  days: [7, 1, 2, 3, 4],
  start: "09:00",
  end: "18:00",
};

const PASSWORD_MESSAGE = {
  too_short: ValidationMessage.passwordTooShort,
  too_long: ValidationMessage.passwordTooLong,
  breached: ValidationMessage.passwordBreached,
} as const;

const error = <C extends string>(code: C) => ({ code, issues: [], retryAfterSeconds: null });

/** True when `error` (or its cause) is the owner table refusing a second row. */
function isSecondOwner(failure: unknown): boolean {
  for (let current: unknown = failure; current instanceof Error; current = current.cause) {
    const { code, table } = current as { code?: unknown; table?: unknown };
    if (code === "23505" && table === "owner") return true;
  }
  return false;
}

/** First run (`getAuthStatus`, `createOwner`) and the owner profile (`getOwner`). */
export function registerOwnerRoutes(app: FastifyInstance, options: OwnerRouteOptions): void {
  const { store, signIn, setupCode, now } = options;

  registerRoute(app, getAuthStatus, async ({ local }) => {
    const ownerExists = await store.ownerExists();
    // Not local and no owner: always a code. An expired one means restarting the server.
    return { status: 200, body: { ownerExists, setupCodeRequired: !ownerExists && !local } };
  });

  registerRoute(app, getOwner, async () => {
    const record = await store.getOwnerRecord();
    if (record === null) throw new Error("a signed-in session without an owner");
    return { status: 200, body: store.toOwner(record) };
  });

  registerRoute(app, createOwner, async ({ body, local }) => {
    // Order: owner exists, then the setup code, then the password (docs/14).
    if (await store.ownerExists()) return { status: 409, body: error("owner_exists") };
    if (!local) {
      const code = body.setupCode;
      if (code === null || setupCode?.matches(code, now()) !== true) {
        return { status: 403, body: error("setup_code_required") };
      }
    }
    const check = checkPassword(body.password);
    if (check !== "ok") {
      return {
        status: 400,
        body: {
          ...error("bad_request"),
          issues: [{ path: ["body", "password"], message: PASSWORD_MESSAGE[check] }],
        },
      };
    }

    const passwordHash = await hashPassword(body.password);
    const codes = newRecoveryCodes();
    let completed;
    try {
      completed = await store.transaction(async (tx) => {
        const at = now();
        // The singleton row: a concurrent second create fails here and rolls back whole.
        await store.insertOwner(
          {
            id: randomUUID(),
            fullName: body.fullName,
            preferredName: body.preferredName,
            email: body.email,
            timezone: body.timezone,
            workingHours: DEFAULT_WORKING_HOURS,
            updatePreference: "balanced",
            passwordHash,
          },
          at,
          tx,
        );
        await store.insertRecoveryCodes(codes.map(hashRecoveryCode), at, tx);
        const signedIn = await signIn.completeSignIn(
          { device: body.device, credential: body.credential, ownerCreated: true },
          tx,
        );
        const record = await store.getOwnerRecord(tx);
        if (record === null) throw new Error("owner insert not visible in its transaction");
        return { ...signedIn, owner: store.toOwner(record) };
      });
    } catch (failure) {
      if (isSecondOwner(failure)) return { status: 409, body: error("owner_exists") };
      throw failure;
    }
    completed.afterCommit();
    // The owner exists now, so no code is asked for again; using it up says so explicitly.
    if (!local && body.setupCode !== null) setupCode?.consume(body.setupCode, now());

    return {
      status: 201,
      body: {
        owner: completed.owner,
        device: Device.parse(completed.device),
        session: Session.parse(completed.session),
        tokens: completed.tokens,
        deviceKey: completed.deviceKey,
        recoveryCodesLeft: codes.length,
        recoveryCodes: { codes },
      },
    };
  });
}

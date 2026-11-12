import { createPublicKey, randomUUID } from "node:crypto";

import {
  type ProviderAccount,
  RUNNER_ENROLLMENT_MINUTES,
  createRunnerEnrollment,
  enrollRunner,
  listProviderAccounts,
  listRunners,
  revokeRunner,
  runnerChannel,
} from "@diwan/contracts";
import type { FastifyInstance } from "fastify";

import type { AuthStore } from "../auth/store.js";
import { hashToken, newToken } from "../auth/tokens.js";
import { withAuthTransaction } from "../auth/transaction.js";
import type { Executor } from "../db/client.js";
import type { EventLog } from "../events/log.js";
import { registerRoute } from "../http/route.js";
import type { RunnerHub } from "../runners/hub.js";
import { type RunnerStore, toRunner } from "../runners/store.js";

export interface RunnerRouteOptions {
  store: RunnerStore;
  auth: AuthStore;
  hub: RunnerHub;
  eventLog: EventLog;
  now: () => Date;
  /** Runs in the revoking transaction: settles the machine's runs that can never report again. */
  onRevoked?: (runnerId: string, tx: Executor) => Promise<void>;
}

const MINUTE = 60_000;
/** Ed25519 SPKI DER: a 12-byte header and the 32-byte key. */
const ED25519_SPKI_BYTES = 44;

/** True when `key` is an Ed25519 public key in SPKI DER, base64url. */
function isEd25519PublicKey(key: string): boolean {
  try {
    const der = Buffer.from(key, "base64url");
    if (der.length !== ED25519_SPKI_BYTES) return false;
    return (
      createPublicKey({ key: der, format: "der", type: "spki" }).asymmetricKeyType === "ed25519"
    );
  } catch {
    return false;
  }
}

/**
 * Machines (docs/14 §3c, ADR-0015): one-time enrollment tokens, enrollment with an Ed25519
 * public key, the list, revocation, implicit accounts, and the runner channel, where each socket
 * signs a server challenge before anything else happens.
 */
export function registerRunnerRoutes(app: FastifyInstance, options: RunnerRouteOptions): void {
  const { store, auth, hub, eventLog, now } = options;

  registerRoute(app, createRunnerEnrollment, async ({ auth: caller }) => {
    const token = newToken("enrollment");
    const expiresAt = new Date(now().getTime() + RUNNER_ENROLLMENT_MINUTES * MINUTE);
    await withAuthTransaction(auth, caller, now, async (tx) => {
      if (caller === undefined) throw new Error("unreachable: step-up route without a session");
      await store.insertEnrollment(
        { id: randomUUID(), tokenHash: hashToken(token), expiresAt, deviceId: caller.deviceId },
        now(),
        tx,
      );
    });
    return { status: 201, body: { token, expiresAt: expiresAt.toISOString() } };
  });

  registerRoute(app, enrollRunner, async ({ body }) => {
    if (!isEd25519PublicKey(body.publicKey)) {
      return {
        status: 400,
        body: {
          code: "bad_request",
          issues: [{ path: ["body", "publicKey"], message: "validation.runnerPublicKey" }],
          retryAfterSeconds: null,
        },
      };
    }
    const runner = await store.enroll(hashToken(body.token), now(), {
      name: body.name,
      os: body.os,
      publicKey: body.publicKey,
    });
    if (runner === null) {
      return {
        status: 401,
        body: { code: "enrollment_invalid", issues: [], retryAfterSeconds: null },
      };
    }
    await eventLog.append([{ type: "runner.updated", payload: toRunner(runner) }]);
    return { status: 201, body: toRunner(runner) };
  });

  registerRoute(app, listRunners, async () => ({
    status: 200,
    body: { runners: (await store.list()).map(toRunner) },
  }));

  registerRoute(app, revokeRunner, async ({ auth: caller, params }) => {
    const revoked = await withAuthTransaction(auth, caller, now, async (tx) => {
      const current = await store.find(params.runnerId, tx, true);
      if (current === null) return null;
      if (current.revokedAt !== null) return current;
      const updated = await store.update(current.id, { revokedAt: now(), state: "offline" }, tx);
      if (updated === null) throw new Error("revoked runner disappeared");
      const accounts = await store.listLocalCliAccounts(current.id, tx);
      const disabled: ProviderAccount[] = [];
      let accountIndex = 0;
      const disableNext = async (): Promise<boolean> => {
        if (accountIndex >= accounts.length) return false;
        const account = accounts[accountIndex];
        accountIndex += 1;
        if (account === undefined) return false;
        if (account.state !== "disabled") {
          disabled.push(await store.updateAccount(account.id, { state: "disabled" }, tx));
        }
        return true;
      };
      const __poll_disableNext = (): Promise<void> =>
        disableNext().then((again) => (again ? __poll_disableNext() : undefined));
      await __poll_disableNext();
      await eventLog.append(
        [
          { type: "runner.updated", payload: toRunner(updated) },
          ...disabled.map((payload) => ({ type: "provider_account.updated" as const, payload })),
        ],
        tx,
      );
      await options.onRevoked?.(current.id, tx);
      return updated;
    });
    if (revoked === null) {
      return { status: 404, body: { code: "not_found", issues: [], retryAfterSeconds: null } };
    }
    // Committed: the key no longer opens a connection; cut off the one that is open.
    hub.revoked(revoked.id);
    return { status: 200, body: toRunner(revoked) };
  });

  registerRoute(app, listProviderAccounts, async () => ({
    status: 200,
    body: { accounts: await store.listAccounts() },
  }));

  app.get(
    runnerChannel.path,
    {
      websocket: true,
      // Not a session route: the runner proves who it is on the socket, by signing a challenge.
      config: { auth: "public", activity: false },
    },
    (socket, request) => {
      hub.accept(socket, request.socket.remoteAddress ?? "unknown");
    },
  );
}

import { createPublicKey, randomUUID } from "node:crypto";

import {
  RUNNER_ENROLLMENT_MINUTES,
  RunnerCloseCode,
  createRunnerEnrollment,
  enrollRunner,
  listProviderAccounts,
  listRunners,
  revokeRunner,
  runnerChannel,
} from "@diwan/contracts";
import type { FastifyInstance, FastifyRequest } from "fastify";

import type { AuthStore } from "../auth/store.js";
import { hashToken, newToken } from "../auth/tokens.js";
import { withAuthTransaction } from "../auth/transaction.js";
import type { EventLog } from "../events/log.js";
import { sendError } from "../http/errors.js";
import { registerRoute } from "../http/route.js";
import type { RunnerHub } from "../runners/hub.js";
import { type RunnerRecord, type RunnerStore, toRunner } from "../runners/store.js";

export interface RunnerRouteOptions {
  store: RunnerStore;
  auth: AuthStore;
  hub: RunnerHub;
  eventLog: EventLog;
  now: () => Date;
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
 * Machines (docs/14 §3a, ADR-0015): one-time enrollment tokens, enrollment with an Ed25519
 * public key, the list, revocation, implicit accounts, and the signed runner channel.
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
      const disabled = [];
      for (const account of accounts) {
        if (account.state !== "disabled") {
          disabled.push(await store.updateAccount(account.id, { state: "disabled" }, tx));
        }
      }
      await eventLog.append(
        [
          { type: "runner.updated", payload: toRunner(updated) },
          ...disabled.map((payload) => ({ type: "provider_account.updated" as const, payload })),
        ],
        tx,
      );
      return updated;
    });
    if (revoked === null) {
      return { status: 404, body: { code: "not_found", issues: [], retryAfterSeconds: null } };
    }
    // Committed: the key no longer opens a connection; close the one that is open.
    hub.disconnect(revoked.id, RunnerCloseCode.unauthorized, "runner revoked");
    return { status: 200, body: toRunner(revoked) };
  });

  registerRoute(app, listProviderAccounts, async () => ({
    status: 200,
    body: { accounts: await store.listAccounts() },
  }));

  const authenticated = new WeakMap<FastifyRequest, RunnerRecord>();
  app.get(
    runnerChannel.path,
    {
      websocket: true,
      // Not a session route: the runner signs the upgrade itself (checked below, before it).
      config: { auth: "public", activity: false },
      preHandler: async (request, reply) => {
        const runner = await hub.authenticate(request.headers);
        if (runner === null) {
          return sendError(reply.header("www-authenticate", "DiwanRunner"), 401, "unauthorized");
        }
        authenticated.set(request, runner);
        return undefined;
      },
    },
    (socket, request) => {
      const runner = authenticated.get(request);
      if (runner === undefined) {
        // Unreachable: preHandler refuses the upgrade first.
        socket.close(RunnerCloseCode.unauthorized, "unauthorized");
        return;
      }
      hub.attach(socket, runner);
    },
  );
}

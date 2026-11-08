import type { Executor } from "../db/client.js";
import { AuthorizationError } from "./errors.js";
import { decideAccess, type RequestAuth } from "./hook.js";
import type { AuthStore } from "./store.js";

/**
 * Rechecks authorization under the locks held until a protected auth/device change commits.
 * The early HTTP check avoids unauthenticated work; it cannot authorize a later database write.
 * Lock order is owner → device → session, matching sign-in and revoke. Token rotation, sign-out,
 * revoke, expiry, idle lock and step-up expiry while the request waited all fail closed.
 */
export async function withAuthTransaction<T>(
  store: AuthStore,
  auth: RequestAuth | undefined,
  now: () => Date,
  work: (tx: Executor) => Promise<T>,
): Promise<T> {
  if (auth === undefined) throw new AuthorizationError("unauthorized");
  return store.transaction(async (tx) => {
    if ((await store.getAttemptState(tx, true)) === null) {
      throw new AuthorizationError("unauthorized");
    }
    const current = await store.findSessionById(auth.session.id, tx, true);
    if (current?.accessTokenHash !== auth.session.accessTokenHash) {
      throw new AuthorizationError("unauthorized");
    }
    const decision = decideAccess(current, now(), auth.access);
    if (decision !== "ok") throw new AuthorizationError(decision);
    return work(tx);
  });
}

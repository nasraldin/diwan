import type { ApiErrorCode } from "@diwan/contracts";
import {
  getOwner,
  getRun,
  getUsage,
  listProviderAccounts,
  listRunEvents,
  listRunners,
  listRuns,
  pauseRun,
  resumeRun,
  startRun,
  stopRun,
} from "@diwan/contracts";

/**
 * Shapes the page and the main process share over the bridge. Plain module (no Node, no
 * Electron): the page imports it too.
 */

/** Whether this Mac has the owner's session. The page never sees its tokens. */
export type SessionState =
  | { status: "signed_out"; reason: "expired" | "locked" | null }
  | { status: "signed_in"; ownerName: string };

export type SignInOutcome =
  { ok: true } | { ok: false; code: ApiErrorCode; retryAfterSeconds: number | null };

/** An API answer: a status the route documents and its parsed body. */
export interface ApiAnswer {
  status: number;
  body: unknown;
}

/**
 * The owner routes the page may call through the bridge, by operation id. Anything else is
 * refused by the main process.
 */
export const PAGE_ROUTES = {
  getOwner,
  listRunners,
  listProviderAccounts,
  listRuns,
  getRun,
  listRunEvents,
  startRun,
  pauseRun,
  resumeRun,
  stopRun,
  getUsage,
} as const;
export type PageOperation = keyof typeof PAGE_ROUTES;

export const isPageOperation = (value: unknown): value is PageOperation =>
  typeof value === "string" && Object.hasOwn(PAGE_ROUTES, value);

/** Server events the main process forwards to the page from the event stream. */
export const FORWARDED_EVENTS = ["run.event", "run.updated", "runner.updated"] as const;

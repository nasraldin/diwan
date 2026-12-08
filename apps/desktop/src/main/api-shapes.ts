import type { ApiErrorCode } from "@diwan/contracts";
import {
  confirmDevice,
  createRunnerEnrollment,
  createWorkspace,
  getHealth,
  getOwner,
  getRun,
  getUsage,
  listDevices,
  listProviderAccounts,
  listRunEvents,
  listRunners,
  listRuns,
  listWorkspaces,
  pauseRun,
  resumeRun,
  revokeDevice,
  revokeRunner,
  startRun,
  stopRun,
  updateOwner,
} from "@diwan/contracts";

/**
 * Shapes the page and the main process share over the bridge. Plain module (no Node, no
 * Electron): the page imports it too.
 */

/** Whether this Mac has the owner's session. The page never sees its tokens. */
export type SessionState =
  /** The saved session is being read and checked (decide nothing yet). */
  | { status: "restoring" }
  | {
      status: "signed_out";
      reason: "expired" | "locked" | null;
      /** The owner's preferred name from the last sign-in on this Mac ("Welcome back, Nasr"). */
      ownerName: string | null;
      /** The owner has a passkey bound to this device: Sign in leads with Touch ID only then. */
      passkeyHere: boolean;
      /**
       * Skip setup / quick start left a Keychain-held unlock secret on this Mac: Sign in offers
       * Continue instead of a password the owner never chose (never exposes the secret).
       */
      localUnlock: boolean;
    }
  | { status: "signed_in"; ownerName: string };

export type SignInOutcome =
  { ok: true } | { ok: false; code: ApiErrorCode; retryAfterSeconds: number | null };

/** Where this Mac's Diwan runs (first run A2). */
export type ConnectionState =
  { kind: "none" } | { kind: "this_mac" } | { kind: "server"; url: string; host: string };

/** Why a server cannot be used (`ServerConnectionErrorCode`); each has `firstRun.server.error.*` text. */
export type ServerCheckErrorCode =
  | "invalid_url"
  | "insecure_url"
  | "unreachable"
  | "tls_failed"
  | "not_app_server"
  | "not_ready"
  | "forbidden";

/** A2 "Check connection": what to do next on that server, or why it cannot be used. */
export type ServerCheckOutcome =
  | { ok: true; url: string; next: "create_owner" | "sign_in"; setupCodeRequired: boolean }
  | { ok: false; code: ServerCheckErrorCode };

/** A refused request as the page sees it: its code and validation messages (i18n keys). */
export interface Refusal {
  ok: false;
  code: ApiErrorCode;
  /** `validation.*` keys of a bad_request, e.g. validation.passwordBreached. */
  issues: string[];
  retryAfterSeconds: number | null;
}

/** First run B1: what the owner types. The device, timezone and setup code come from the app. */
export interface CreateOwnerInput {
  fullName: string;
  preferredName: string;
  email: string;
  password: string;
  timezone: string;
  /**
   * Quick start only: keep `password` in the encrypted session file so Sign out / idle lock can
   * Continue without asking for a password the owner never chose. Not sent to the API.
   */
  rememberLocalUnlock?: boolean;
}

/** The new owner is signed in; the recovery codes are shown once (B1c). */
export type CreateOwnerOutcome = { ok: true; recoveryCodes: string[] } | Refusal;

/** Options for the page's `navigator.credentials` call; the challenge id stays in main. */
export type PasskeyOptionsOutcome<T> = { ok: true; options: T } | Refusal;

export type PasskeyOutcome = { ok: true } | Refusal;

/** New recovery codes (shown once), or why not (`reauth_required` after 10 minutes). */
export type RecoveryCodesOutcome = { ok: true; codes: string[] } | Refusal;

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
  getHealth,
  getOwner,
  listDevices,
  confirmDevice,
  revokeDevice,
  listRunners,
  createRunnerEnrollment,
  revokeRunner,
  listProviderAccounts,
  listRuns,
  getRun,
  listRunEvents,
  startRun,
  pauseRun,
  resumeRun,
  stopRun,
  getUsage,
  updateOwner,
  listWorkspaces,
  createWorkspace,
} as const;
export type PageOperation = keyof typeof PAGE_ROUTES;

export const isPageOperation = (value: unknown): value is PageOperation =>
  typeof value === "string" && Object.hasOwn(PAGE_ROUTES, value);

/** Server events the main process forwards to the page from the event stream. */
export const FORWARDED_EVENTS = ["run.event", "run.updated", "runner.updated"] as const;

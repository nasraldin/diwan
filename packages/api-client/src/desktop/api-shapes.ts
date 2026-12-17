import type { ApiErrorCode } from "@diwan/contracts";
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
    }
  | { status: "signed_in"; ownerName: string };

export type SignInOutcome =
  { ok: true } | { ok: false; code: ApiErrorCode; retryAfterSeconds: number | null };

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

/** Server events the main process forwards to the page from the event stream. */
export const FORWARDED_EVENTS = [
  "owner.updated",
  "run.event",
  "run.updated",
  "runner.updated",
] as const;

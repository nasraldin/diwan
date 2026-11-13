import { z } from "zod";

import { REAUTH_WINDOW_MINUTES } from "../entities/owner.js";
import { ApiError } from "./errors.js";

/** The rule every step-up route states (`STEP_UP_OPERATIONS`). */
export const STEP_UP_RULE = `needs a sign-in or passkey unlock on this session in the last ${String(REAUTH_WINDOW_MINUTES)} minutes (reauth_required otherwise).`;

/**
 * 403 from the request guard, which runs before every route (docs/03 §2.1, docs/14 §2): a web
 * `Origin` not in `DIWAN_ALLOWED_ORIGINS`, or a `Host` the server does not serve.
 */
export const guardForbidden = {
  403: {
    description:
      "The request came from a web origin or host name the server does not accept (forbidden)",
    schema: ApiError,
  },
} as const;

/** `Retry-After`: whole seconds until a retry is allowed, the same as `retryAfterSeconds`. */
export const retryAfterHeader = {
  "Retry-After": {
    description: "Whole seconds until a retry is allowed (the same as retryAfterSeconds)",
    schema: z.int().positive(),
  },
} as const;

/** Error responses most routes document, so each route lists only what is its own. */
export const commonErrors = {
  400: { description: "The request failed validation (bad_request)", schema: ApiError },
  ...guardForbidden,
  503: { description: "Database unavailable", schema: ApiError },
  500: { description: "Server fault", schema: ApiError },
} as const;

/** 401 for an `owner` route: no valid session, or the session is idle-locked. */
export const ownerUnauthorized = {
  401: {
    description: "No valid session (unauthorized), or the session is idle-locked (session_locked)",
    schema: ApiError,
  },
} as const;

/** 401 for a `session` route, which a locked session may still call. */
export const sessionUnauthorized = {
  401: {
    description: "No valid session: missing, expired, revoked or signed out (unauthorized)",
    schema: ApiError,
  },
} as const;

/** 401 for an `owner` route that changes sign-in credentials or revokes a device (`STEP_UP_OPERATIONS`). */
export const stepUpUnauthorized = {
  401: {
    description:
      "No valid session (unauthorized), the session is idle-locked (session_locked), or its last sign-in or unlock is too old (reauth_required)",
    schema: ApiError,
  },
} as const;

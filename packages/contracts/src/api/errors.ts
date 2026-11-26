import { z } from "zod";

import { publish } from "../registry.js";

/** What went wrong, for clients to branch on. Clients show `error.<code>` from `packages/i18n`. */
export const ApiErrorCode = publish(
  z.enum([
    "bad_request",
    "forbidden",
    "not_found",
    "cursor_ahead",
    "unavailable",
    "internal",
    "unauthorized",
    "session_locked",
    "owner_exists",
    "too_many_attempts",
    "challenge_rate_limited",
    "totp_required",
    "setup_code_required",
    "no_passkey",
    "reauth_required",
    "two_step_enabled",
    "enrollment_invalid",
    "runner_unavailable",
    "run_refused",
    "run_not_active",
    "run_already_paused",
    "run_not_paused",
    "run_still_stopping",
    "run_machine_removed",
    "workspace_exists",
    "last_owner",
    "address_taken",
    "invitation_unusable",
    "rate_limited",
  ]),
  "ApiErrorCode",
  {
    extensible: true,
    description:
      "bad_request: the request failed validation (see issues). forbidden: the request came from a web origin or host name the server does not accept. not_found: no such resource or route. cursor_ahead: `after` is past the end of the event log (the log was restored or reset); start again from 0. unavailable: the database or another dependency is down; retry later. internal: a server fault, logged on the server. unauthorized: no valid session (missing, expired, revoked or signed out) or wrong credentials; sign in again. session_locked: the session is idle-locked; unlock it with the passkey. owner_exists: this server already has an owner; sign in instead. too_many_attempts: sign-in is locked after repeated failures; retry after retryAfterSeconds (passkey sign-in still works). challenge_rate_limited: too many anonymous passkey challenges; retry after retryAfterSeconds or use the password (authenticated unlock and issued challenges still work). totp_required: this sign-in needs a two-step code. setup_code_required: creating the first owner needs the setup code the server printed (unless the request is local and the server listens only on loopback). no_passkey: the owner has no passkey; sign in with the password. reauth_required: the operation changes sign-in credentials and the session's last sign-in or unlock is older than 10 minutes; unlock with the passkey or sign in again, then retry. two_step_enabled: two-step sign-in is already on; turn it off with a current code, then set it up again. enrollment_invalid: the machine enrollment token is wrong, used or expired; create a new one. runner_unavailable: the machine is not connected or did not answer in time; check that it is on and try again. run_refused: the machine refused the run (see issues for its reason: validation.runRefused.<code>). run_not_active: the run already ended. run_already_paused: the run is already paused. run_not_paused: the run is still going; only a paused or failed run can be resumed or retried. run_still_stopping: the run's machine has not finished pausing or stopping it yet (its checkpoint is not in); try again shortly. run_machine_removed: the run's machine was removed from Moca Studio, so it cannot continue there; stop it instead. workspace_exists: a workspace has this name already (names are unique, ignoring case); choose another. last_owner: the change would leave the installation with no Owner; make someone else an Owner first. address_taken: the email address has an account or an open invitation already. invitation_unusable: the invitation is expired, used, revoked, or its inviter may no longer grant its role; ask for a new one. rate_limited: too many sign-in attempts from this address; retry after retryAfterSeconds.",
  },
);
export type ApiErrorCode = z.infer<typeof ApiErrorCode>;

/** One validation problem in a request. */
export const ApiIssue = publish(
  z.object({
    path: z.array(z.string()).describe('Where the problem is, e.g. ["query", "limit"]'),
    message: z
      .string()
      .regex(/^validation\.[A-Za-z0-9_.]+$/)
      .describe("i18n key in packages/i18n (validation.*), never English text"),
  }),
  "ApiIssue",
);
export type ApiIssue = z.infer<typeof ApiIssue>;

/** Body of every error response. */
export const ApiError = publish(
  z.object({
    code: ApiErrorCode,
    issues: z.array(ApiIssue).default([]).describe("Set when code is bad_request"),
    retryAfterSeconds: z
      .int()
      .positive()
      .nullable()
      .default(null)
      .describe(
        "Set for too_many_attempts or challenge_rate_limited: seconds until retry is allowed",
      ),
  }),
  "ApiError",
);
export type ApiError = z.infer<typeof ApiError>;

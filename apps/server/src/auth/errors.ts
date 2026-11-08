/** An authorization decision made inside a transaction; the HTTP layer returns the same 401 as the hook. */
export class AuthorizationError extends Error {
  readonly code: "unauthorized" | "session_locked" | "reauth_required";

  constructor(code: "unauthorized" | "session_locked" | "reauth_required") {
    super(code);
    this.code = code;
    this.name = "AuthorizationError";
  }
}

/** Anonymous challenge issuance is bounded independently of the owner's failed-attempt lock. */
export class ChallengeRateLimitError extends Error {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super("challenge_rate_limited");
    this.name = "ChallengeRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

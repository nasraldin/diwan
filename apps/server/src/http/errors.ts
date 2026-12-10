import { ApiError, type ApiErrorCode, type ApiIssue } from "@diwan/contracts";
import { validationMessageKey } from "@diwan/i18n";
import type { FastifyError, FastifyInstance, FastifyReply } from "fastify";

import { AuthorizationError, ChallengeRateLimitError } from "../auth/errors.js";

import { type HttpPart, RequestValidationError } from "./zod.js";

const PART: Record<HttpPart, string> = {
  body: "body",
  querystring: "query",
  params: "path",
  headers: "headers",
};

/** The per-address request budget was exceeded before session authentication. */
export class RequestRateLimitError extends Error {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super("too_many_attempts");
    this.name = "RequestRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Sends an `ApiError`, serialised through its own schema whatever the route declared. */
export function sendError(
  reply: FastifyReply,
  status: number,
  code: ApiErrorCode,
  issues: ApiIssue[] = [],
  retryAfterSeconds: number | null = null,
): FastifyReply {
  return reply
    .code(status)
    .type("application/json; charset=utf-8")
    .serializer((payload: unknown) => JSON.stringify(ApiError.parse(payload)))
    .send({ code, issues, retryAfterSeconds });
}

/** The 401 answers of the auth hook, with the challenge RFC 6750 asks for. */
export function sendUnauthorized(
  reply: FastifyReply,
  code: Extract<ApiErrorCode, "unauthorized" | "session_locked" | "reauth_required">,
): FastifyReply {
  return sendError(reply.header("www-authenticate", "Bearer"), 401, code);
}

// node-postgres and Postgres codes that mean "the database is not reachable right now".
const UNAVAILABLE_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "ETIMEDOUT",
  "57P01",
  "57P03",
]);

/** True when an error means the database (not the request) is the problem. */
export function isDatabaseUnavailable(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" && (UNAVAILABLE_CODES.has(code) || code.startsWith("08")))
    return true;
  if (/timeout exceeded when trying to connect|Connection terminated/i.test(error.message))
    return true;
  return error.cause !== undefined && isDatabaseUnavailable(error.cause);
}

/** Every failure leaves the server as an `ApiError` (docs/04 §5: validation messages are i18n keys). */
export function registerErrorHandling(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) => sendError(reply, 404, "not_found"));

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof ChallengeRateLimitError || error instanceof RequestRateLimitError) {
      return sendError(
        reply.header("retry-after", String(error.retryAfterSeconds)),
        429,
        error instanceof RequestRateLimitError ? "too_many_attempts" : "challenge_rate_limited",
        [],
        error.retryAfterSeconds,
      );
    }
    if (error instanceof AuthorizationError) return sendUnauthorized(reply, error.code);
    if (error instanceof RequestValidationError) {
      const prefix = PART[error.part];
      return sendError(
        reply,
        400,
        "bad_request",
        error.issues.map((issue) => ({
          path: [prefix, ...issue.path.map(String)],
          message: validationMessageKey(issue),
        })),
      );
    }
    if (isDatabaseUnavailable(error)) {
      request.log.warn({ err: error }, "database unavailable");
      return sendError(reply, 503, "unavailable");
    }
    // Fastify's own client errors: bad JSON, wrong content type, body too large.
    const status = error.statusCode;
    if (status !== undefined && status >= 400 && status < 500) {
      return sendError(
        reply,
        status === 404 ? 404 : status,
        status === 404 ? "not_found" : "bad_request",
      );
    }
    request.log.error({ err: error }, "request failed");
    return sendError(reply, 500, "internal");
  });
}

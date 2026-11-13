import type { IncomingMessage } from "node:http";

import { type DestinationStream, type Logger, pino } from "pino";

import type { LogLevel } from "./config.js";

/** What Fastify logs for a request (its own default serializer), with the URL's query cut off. */
interface LoggedRequest {
  method?: string;
  url?: string;
  headers?: IncomingMessage["headers"];
  host?: string;
  ip?: string;
  socket?: { remotePort?: number };
}

/**
 * The URL without its query string: queries can carry tokens or cursors that do not belong in
 * the log (docs/14).
 */
export function withoutQuery(url: string | undefined): string | undefined {
  if (url === undefined) return undefined;
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

/** Fields of a Postgres error that name what failed without quoting any value. */
const DATABASE_ERROR_FIELDS = [
  "code",
  "severity",
  "constraint",
  "table",
  "column",
  "schema",
  "dataType",
  "routine",
] as const;

type Serialised = Record<string, unknown>;

const isErrorLike = (value: unknown): value is Error =>
  typeof value === "object" && value !== null && typeof (value as Error).message === "string";

const typeOf = (error: Error): string => error.constructor.name || error.name;

/**
 * drizzle's `DrizzleQueryError`: its message and stack quote the query's parameters, and it
 * keeps them in `params` (password hashes, emails, recovery-code hashes on a failed write).
 */
function isQueryError(error: Error): error is Error & { query: string } {
  const { query, params } = error as { query?: unknown; params?: unknown };
  return (
    typeof query === "string" && (Array.isArray(params) || typeOf(error) === "DrizzleQueryError")
  );
}

/** node-postgres's `DatabaseError`: its message, `detail` and `where` can quote values. */
function isDatabaseError(error: Error): boolean {
  const { code, severity } = error as { code?: unknown; severity?: unknown };
  return typeof code === "string" && typeof severity === "string";
}

function serializeDatabaseError(
  error: Error,
  withCause: (fields: Serialised) => Serialised,
): unknown {
  const fields: Serialised = { type: typeOf(error) };
  for (const key of DATABASE_ERROR_FIELDS) {
    const value = (error as unknown as Record<string, unknown>)[key];
    if (value !== undefined) fields[key] = value;
  }
  return withCause(fields);
}

function serializeGenericError(
  error: Error,
  seen: Set<unknown>,
  withCause: (fields: Serialised) => Serialised,
): unknown {
  const fields: Serialised = { type: typeOf(error), message: error.message, stack: error.stack };
  for (const [key, value] of Object.entries(error)) {
    if (key === "cause" || key in fields) continue;
    fields[key] = isErrorLike(value) ? serializeError(value, seen) : value;
  }
  const { errors } = error as { errors?: unknown };
  if (Array.isArray(errors)) {
    fields["aggregateErrors"] = errors.map((each: unknown) => serializeError(each, seen));
  }
  return withCause(fields);
}

/**
 * The `err` serializer: pino's own, except that no query parameter reaches the log. A failed
 * query keeps its type, SQL text and cause; a Postgres error keeps its type, code and the names
 * of what failed (constraint, table, column), never its message or detail. Causes are
 * serialised the same way, never folded into the message or stack.
 */
export function serializeError(error: unknown, seen = new Set<unknown>()): unknown {
  if (!isErrorLike(error)) return error;
  if (seen.has(error)) return { type: typeOf(error), circular: true };
  seen.add(error);
  const cause = isErrorLike(error.cause) ? serializeError(error.cause, seen) : undefined;
  const withCause = (fields: Serialised): Serialised =>
    cause === undefined ? fields : { ...fields, cause };

  if (isQueryError(error)) return withCause({ type: typeOf(error), query: error.query });
  if (isDatabaseError(error)) return serializeDatabaseError(error, withCause);
  return serializeGenericError(error, seen, withCause);
}

/**
 * The server logger. Credentials never reach the log: headers that carry them, any field
 * named like a secret, and request query strings are left out or redacted (docs/14).
 */
export function createLogger(
  level: LogLevel,
  destination?: DestinationStream,
  service = "diwan-server",
): Logger {
  const options = {
    level,
    base: { service },
    hooks: {
      // `logger.error(queryError)` alone would log its message, parameters included, as `msg`.
      logMethod(this: Logger, args: unknown[], method: (...args: unknown[]) => void) {
        const [first, second] = args;
        if (isErrorLike(first) && isQueryError(first) && typeof second !== "string") {
          method.apply(this, [{ err: first }, "query failed", ...args.slice(1)]);
          return;
        }
        method.apply(this, args);
      },
    },
    serializers: {
      err: serializeError,
      // Overrides Fastify's default `req` serializer (it merges ours over its own).
      req: (req: LoggedRequest) => ({
        method: req.method,
        url: withoutQuery(req.url),
        version: req.headers?.["accept-version"],
        host: req.host,
        remoteAddress: req.ip,
        remotePort: req.socket?.remotePort,
      }),
    },
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        "req.headers['sec-websocket-protocol']",
        "databaseUrl",
        "secretKey",
        "setupCode",
        "password",
        "*.password",
        "*.secret",
        "*.token",
        "*.accessToken",
        "*.refreshToken",
        "*.deviceKey",
        "*.recoveryCode",
        "*.twoStepCode",
        "*.setupCode",
        "*.secretKey",
        "*.databaseUrl",
      ],
      censor: "[redacted]",
    },
  };
  return destination === undefined ? pino(options) : pino(options, destination);
}

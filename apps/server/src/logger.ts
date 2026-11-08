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

/**
 * The server logger. Credentials never reach the log: headers that carry them, any field
 * named like a secret, and request query strings are left out or redacted (docs/14).
 */
export function createLogger(level: LogLevel, destination?: DestinationStream): Logger {
  const options = {
    level,
    base: { service: "diwan-server" },
    serializers: {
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
        "*.password",
        "*.secret",
        "*.token",
        "*.accessToken",
        "*.refreshToken",
        "*.deviceKey",
        "*.recoveryCode",
        "*.twoStepCode",
        "*.setupCode",
      ],
      censor: "[redacted]",
    },
  };
  return destination === undefined ? pino(options) : pino(options, destination);
}

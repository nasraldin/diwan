import { pino, type Logger } from "pino";

import type { LogLevel } from "./config.js";

/**
 * The server logger. Credentials never reach the log: headers that carry them and any field
 * named like a secret are redacted (docs/14).
 */
export function createLogger(level: LogLevel): Logger {
  return pino({
    level,
    base: { service: "diwan-server" },
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        "req.headers['sec-websocket-protocol']",
        "databaseUrl",
        "*.password",
        "*.secret",
        "*.token",
      ],
      censor: "[redacted]",
    },
  });
}

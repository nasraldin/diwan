import { pino } from "pino";

import { createLogger } from "../logger.js";
import { type RunningServer, startServer } from "../server.js";
import {
  type EmbeddedChildMessage,
  type EmbeddedFailure,
  EmbeddedParentMessage,
  type EmbeddedStart,
} from "./protocol.js";

/** The parts of the Node process the embedded server uses; tests pass their own. */
export interface EmbeddedProcess {
  send?: ((message: EmbeddedChildMessage) => boolean) | undefined;
  on(event: "message", listener: (message: unknown) => void): unknown;
  on(event: "disconnect", listener: () => void): unknown;
  /** IPC write failures (the parent died while we sent); unhandled they would crash us. */
  on(event: "error", listener: (error: unknown) => void): unknown;
  once(event: "SIGTERM" | "SIGINT", listener: () => void): unknown;
  exit(code: number): never;
}

const errorCode = (error: unknown): string | undefined => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
};

/** Network errors that mean the database is not there (yet). */
const CONNECTION_CODES = new Set(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EPIPE"]);

/** Classifies a start failure without quoting its message (it can hold values). */
export function classifyStartFailure(error: unknown): EmbeddedFailure {
  const code = errorCode(error);
  if (code === "EADDRINUSE") return "port_in_use";
  if (code !== undefined && (CONNECTION_CODES.has(code) || /^(08|28|3D|57)/.test(code))) {
    return "database_unavailable";
  }
  const cause = (error as { cause?: unknown } | null)?.cause;
  if (cause !== undefined && cause !== error) {
    const inner = classifyStartFailure(cause);
    if (inner !== "start_failed") return inner;
  }
  if (error instanceof Error && /connection|terminat|timeout/i.test(error.message)) {
    return "database_unavailable";
  }
  return "start_failed";
}

/**
 * The embedded server process: waits for one `start` message, runs {@link startServer} with
 * it, and reports back. It stops on `stop`, SIGTERM or SIGINT, and also when the IPC channel
 * closes, so a desktop app that dies (even with kill -9) never leaves it running.
 */
export function runEmbedded(proc: EmbeddedProcess): void {
  const send = (message: EmbeddedChildMessage): void => {
    try {
      proc.send?.(message);
    } catch {
      // The parent is gone; the disconnect handler stops the server.
    }
  };
  if (proc.send === undefined) {
    process.stderr.write("diwan-server embedded: start me with an IPC channel (fork)\n");
    proc.exit(2);
  }

  let starting: Promise<RunningServer | undefined> | undefined;
  let stopping = false;

  const stop = async (code: number): Promise<void> => {
    if (stopping) return;
    stopping = true;
    let exitCode = code;
    try {
      const server = await starting;
      await server?.close();
    } catch {
      exitCode = 1;
    }
    proc.exit(exitCode);
  };

  const start = (message: EmbeddedStart): Promise<RunningServer | undefined> => {
    const logger = createLogger(message.logLevel, pino.destination({ dest: 1, sync: true }));
    return startServer({
      databaseUrl: message.databaseUrl,
      host: message.host,
      port: message.port,
      logger,
      secretKey: Buffer.from(message.secretKey, "base64"),
      allowedOrigins: message.allowedOrigins,
      // Embedded: every local process reaches loopback; only the app window has the code.
      requireSetupCode: true,
      ...(message.webauthn === undefined ? {} : { webauthn: message.webauthn }),
      onSetupCode: (code, expiresAt) => {
        send({ type: "setup_code", code, expiresAt: expiresAt.toISOString() });
      },
    }).then(
      (server) => {
        send({ type: "listening", url: server.url });
        return server;
      },
      (error: unknown) => {
        logger.error({ err: error }, "embedded server failed to start");
        const code = errorCode(error);
        send({
          type: "failed",
          reason: classifyStartFailure(error),
          ...(error instanceof Error ? { errorType: error.constructor.name } : {}),
          ...(code === undefined ? {} : { errorCode: code }),
        });
        void stop(1);
        return undefined;
      },
    );
  };

  proc.on("message", (raw: unknown) => {
    const parsed = EmbeddedParentMessage.safeParse(raw);
    if (!parsed.success) {
      send({ type: "failed", reason: "bad_start" });
      void stop(2);
      return;
    }
    if (parsed.data.type === "stop") {
      void stop(0);
      return;
    }
    if (starting !== undefined || stopping) return;
    starting = start(parsed.data);
  });
  proc.on("disconnect", () => void stop(0));
  // The channel to the app broke (asynchronous EPIPE): stop the server like on disconnect.
  proc.on("error", () => void stop(1));
  proc.once("SIGTERM", () => void stop(0));
  proc.once("SIGINT", () => void stop(0));
}

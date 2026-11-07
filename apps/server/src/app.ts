import websocket from "@fastify/websocket";
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from "fastify";
import type pg from "pg";
import type { Logger } from "pino";

import type { EventLog } from "./events/log.js";
import type { EventNotifier } from "./events/notifier.js";
import { registerErrorHandling } from "./http/errors.js";
import { serializerCompiler, validatorCompiler } from "./http/zod.js";
import { registerEventRoutes } from "./routes/events.js";
import { registerSystemRoutes } from "./routes/system.js";

export interface AppDependencies {
  logger: Logger;
  pool: pg.Pool;
  eventLog: EventLog;
  notifier: EventNotifier;
  version: string;
  expectedMigrations: number;
}

/** Largest request body accepted (1 MiB). Event payloads are summaries, never files. */
const BODY_LIMIT = 1_048_576;

/**
 * Builds the API: every route from `@diwan/contracts`, the event stream, and error handling.
 * Not listening yet; {@link startServer} does that.
 */
export async function buildApp(deps: AppDependencies): Promise<FastifyInstance> {
  const shutdown = new AbortController();
  // Fastify types its instance by logger; the base type keeps one FastifyInstance everywhere.
  const logger: FastifyBaseLogger = deps.logger;
  const app = Fastify({
    loggerInstance: logger,
    bodyLimit: BODY_LIMIT,
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);

  await app.register(websocket, {
    options: { maxPayload: 64 * 1024 },
    // A stream that fails before its first frame (bad cursor) answers with an ApiError.
    errorHandler: (error, socket) => {
      deps.logger.warn({ err: error }, "event stream failed");
      socket.close(1011, "stream failed");
    },
  });
  app.addHook("preClose", (done) => {
    shutdown.abort();
    done();
  });

  registerSystemRoutes(app, {
    pool: deps.pool,
    version: deps.version,
    expectedMigrations: deps.expectedMigrations,
  });
  registerEventRoutes(app, {
    eventLog: deps.eventLog,
    notifier: deps.notifier,
    shutdown: shutdown.signal,
  });
  return app;
}

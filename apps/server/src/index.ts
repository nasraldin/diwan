/**
 * @diwan/server: Fastify API and WebSocket event stream.
 *
 * `startServer` runs the control-plane API. The desktop app runs it in a child process
 * (`@diwan/server/embedded`, embedded mode); `node dist/main.js` runs it as a process
 * (Compose mode). Both apply migrations first.
 */
export { type RunningServer, type ServerOptions, startServer } from "./server.js";
export {
  ConfigError,
  DEFAULT_HOST,
  DEFAULT_PORT,
  type ServerConfig,
  loadConfig,
  loadSecretKey,
} from "./config.js";
export { type DomainEventInput, EVENTS_CHANNEL, EventLog } from "./events/log.js";
export { MIGRATIONS_FOLDER, runMigrations } from "./db/migrate.js";
export type { Executor } from "./db/client.js";
export {
  RunOwnershipError,
  RunnerCommandFailedError,
  RunnerCommandTimeoutError,
  RunnerHub,
  RunnerUnavailableError,
} from "./runners/hub.js";

/**
 * @diwan/server: Fastify API, WebSocket event stream, notifications, and GitHub/Telegram webhooks.
 *
 * `startServer` runs the control-plane API in-process (the desktop app's embedded mode);
 * `node dist/main.js` runs it as a process (Compose mode). Both apply migrations first.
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

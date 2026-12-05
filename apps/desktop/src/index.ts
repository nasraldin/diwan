/**
 * @diwan/desktop: Electron desktop shell. The node on this Mac is a separate program
 * (`appnode`); the Electron entry is src/main/main.ts.
 */
export { LocalNode, type LocalNodeOptions } from "./node/local-node.js";
export type { KeyProtector } from "./main/key-protector.js";
export * from "./node/status.js";
export type { DiwanDesktopApi } from "./main/api.js";
export {
  ServerConnectionError,
  callRoute,
  checkServer,
  serverUrl,
  type RouteAnswer,
  type ServerCheck,
  type ServerConnectionErrorCode,
  type ServerConnectionOptions,
} from "./server-connection/server-connection.js";

/**
 * @diwan/desktop: Electron desktop shell, with the embedded control plane and an optional local
 * runner. The control plane (src/control-plane) is plain Node and has no Electron import; the
 * Electron entry is src/main/main.ts.
 */
export {
  EmbeddedControlPlane,
  type EmbeddedControlPlaneOptions,
} from "./control-plane/control-plane.js";
export type { KeyProtector } from "./control-plane/secret-key.js";
export * from "./control-plane/status.js";
export type { DiwanDesktopApi } from "./main/api.js";
export {
  ServerConnectionError,
  callRoute,
  checkServer,
  createOwner,
  serverUrl,
  type CreateOwnerOutcome,
  type RouteAnswer,
  type ServerCheck,
  type ServerConnectionErrorCode,
  type ServerConnectionOptions,
} from "./server-connection/server-connection.js";

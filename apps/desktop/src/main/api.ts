import type { ControlPlaneStatus, SetupCodeInfo } from "../control-plane/status.js";

export type {
  ComponentName,
  ComponentState,
  ComponentStatus,
  ControlPlaneError,
  ControlPlaneErrorCode,
  ControlPlanePhase,
  ControlPlaneStatus,
  SetupCodeInfo,
} from "../control-plane/status.js";

/**
 * What the preload exposes to the renderer as `window.diwan` (DIW-111 and DIW-113 render it).
 * Status and error text come from `@diwan/i18n` by `messageKey`.
 */
export interface DiwanDesktopApi {
  controlPlane: {
    getStatus(): Promise<ControlPlaneStatus>;
    /** Calls `listener` with every new status; returns the unsubscribe function. */
    onStatus(listener: (status: ControlPlaneStatus) => void): () => void;
    /** After `failed`: start again. */
    retry(): Promise<ControlPlaneStatus>;
    /** The first-run setup code while it is valid, for the window only (docs/14 §3). */
    getSetupCode(): Promise<SetupCodeInfo | null>;
  };
}

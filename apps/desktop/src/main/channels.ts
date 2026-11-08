/**
 * IPC channels of the control-plane bridge. The sandboxed preload cannot import this module,
 * so it repeats the names; a test keeps them equal.
 */
export const CONTROL_PLANE_CHANNELS = {
  getStatus: "diwan:control-plane:get-status",
  retry: "diwan:control-plane:retry",
  getSetupCode: "diwan:control-plane:get-setup-code",
  /** Main → renderer: every new status. */
  status: "diwan:control-plane:status",
} as const;

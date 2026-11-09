/**
 * IPC channels of the preload bridge. The sandboxed preload cannot import this module, so it
 * repeats the names; a test keeps them equal.
 */
export const CONTROL_PLANE_CHANNELS = {
  getStatus: "diwan:control-plane:get-status",
  retry: "diwan:control-plane:retry",
  getSetupCode: "diwan:control-plane:get-setup-code",
  /** Main → renderer: every new status. */
  status: "diwan:control-plane:status",
} as const;

export const PREFERENCES_CHANNELS = {
  getPreferences: "diwan:preferences:get",
  setLocale: "diwan:preferences:set-locale",
} as const;

export const SESSION_CHANNELS = {
  getSession: "diwan:session:get",
  signInWithPassword: "diwan:session:sign-in-password",
  signOut: "diwan:session:sign-out",
  /** Main → renderer: every new session state. */
  session: "diwan:session:state",
  call: "diwan:api:call",
  /** Main → renderer: run and machine changes from the event stream. */
  event: "diwan:api:event",
  /** Main → renderer: whether the event stream is connected (false: offline). */
  connected: "diwan:api:connected",
  chooseFolder: "diwan:dialog:choose-folder",
} as const;

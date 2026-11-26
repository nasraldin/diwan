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
  setLayout: "diwan:preferences:set-layout",
  setFirstRunProgress: "diwan:preferences:set-first-run-progress",
} as const;

export const WINDOW_CHANNELS = {
  setSidebarMode: "diwan:window:set-sidebar-mode",
} as const;

export const CONNECTION_CHANNELS = {
  get: "diwan:connection:get",
  check: "diwan:connection:check",
  useThisMac: "diwan:connection:use-this-mac",
  useServer: "diwan:connection:use-server",
  reset: "diwan:connection:reset",
  authStatus: "diwan:connection:auth-status",
  /** Main → renderer: every new connection state. */
  state: "diwan:connection:state",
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
  streamStatus: "diwan:api:stream-status",
  connected: "diwan:api:connected",
  enableRunner: "diwan:runner:enable",
  chooseFolder: "diwan:dialog:choose-folder",
  createOwner: "diwan:session:create-owner",
  signInWithRecoveryCode: "diwan:session:sign-in-recovery-code",
  passkeySignInOptions: "diwan:session:passkey-sign-in-options",
  signInWithPasskey: "diwan:session:sign-in-passkey",
  passkeyRegistrationOptions: "diwan:session:passkey-registration-options",
  addPasskey: "diwan:session:add-passkey",
  saveText: "diwan:dialog:save-text",
  copyText: "diwan:clipboard:copy-text",
  regenerateRecoveryCodes: "diwan:session:regenerate-recovery-codes",
} as const;

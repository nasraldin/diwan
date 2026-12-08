/**
 * IPC channels of the preload bridge. The sandboxed preload cannot import this module, so it
 * repeats the names; a test keeps them equal.
 */
export const CONTROL_PLANE_CHANNELS = {
  getStatus: "app:control-plane:get-status",
  retry: "app:control-plane:retry",
  getSetupCode: "app:control-plane:get-setup-code",
  /** Main → renderer: every new status. */
  status: "app:control-plane:status",
} as const;

export const PREFERENCES_CHANNELS = {
  getPreferences: "app:preferences:get",
  setLocale: "app:preferences:set-locale",
  setLayout: "app:preferences:set-layout",
  setFirstRunProgress: "app:preferences:set-first-run-progress",
  setUiPreferences: "app:preferences:set-ui",
} as const;

export const WINDOW_CHANNELS = {
  setSidebarMode: "app:window:set-sidebar-mode",
  windowAction: "app:window:action",
  setMenu: "app:window:set-menu",
  /** Main → renderer: Settings… was chosen in the app menu. */
  openSettings: "app:window:open-settings",
} as const;

export const CONNECTION_CHANNELS = {
  get: "app:connection:get",
  check: "app:connection:check",
  useThisMac: "app:connection:use-this-mac",
  useServer: "app:connection:use-server",
  reset: "app:connection:reset",
  authStatus: "app:connection:auth-status",
  /** Main → renderer: every new connection state. */
  state: "app:connection:state",
} as const;

export const SESSION_CHANNELS = {
  getSession: "app:session:get",
  signInWithPassword: "app:session:sign-in-password",
  continueLocalUnlock: "app:session:continue-local-unlock",
  signOut: "app:session:sign-out",
  /** Main → renderer: every new session state. */
  session: "app:session:state",
  call: "app:api:call",
  /** Main → renderer: run and machine changes from the event stream. */
  event: "app:api:event",
  /** Main → renderer: whether the event stream is connected (false: offline). */
  streamStatus: "app:api:stream-status",
  connected: "app:api:connected",
  enableRunner: "app:runner:enable",
  chooseFolder: "app:dialog:choose-folder",
  chooseImage: "app:dialog:choose-image",
  createOwner: "app:session:create-owner",
  signInWithRecoveryCode: "app:session:sign-in-recovery-code",
  passkeySignInOptions: "app:session:passkey-sign-in-options",
  signInWithPasskey: "app:session:sign-in-passkey",
  passkeyRegistrationOptions: "app:session:passkey-registration-options",
  addPasskey: "app:session:add-passkey",
  saveText: "app:dialog:save-text",
  copyText: "app:clipboard:copy-text",
  regenerateRecoveryCodes: "app:session:regenerate-recovery-codes",
} as const;

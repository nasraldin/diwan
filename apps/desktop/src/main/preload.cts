import type * as Electron from "electron";
type IpcRendererEvent = Electron.IpcRendererEvent;

import type {
  AuthStatus,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@diwan/contracts";

import type {
  ApiAnswer,
  ConnectionState,
  ControlPlaneStatus,
  CreateOwnerOutcome,
  DiwanDesktopApi,
  PasskeyOptionsOutcome,
  PasskeyOutcome,
  Preferences,
  RecoveryCodesOutcome,
  ServerCheckOutcome,
  SessionState,
  SetupCodeInfo,
  SignInOutcome,
} from "./api.js";

// A sandboxed preload is CommonJS and may only require "electron".
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { contextBridge, ipcRenderer } = require("electron") as typeof Electron;

// Sandboxed preloads cannot load local modules: these equal the channels.ts names (a test checks).
const channels = {
  getStatus: "diwan:control-plane:get-status",
  retry: "diwan:control-plane:retry",
  getSetupCode: "diwan:control-plane:get-setup-code",
  status: "diwan:control-plane:status",
  getPreferences: "diwan:preferences:get",
  setLocale: "diwan:preferences:set-locale",
  setLayout: "diwan:preferences:set-layout",
  get: "diwan:connection:get",
  check: "diwan:connection:check",
  useThisMac: "diwan:connection:use-this-mac",
  useServer: "diwan:connection:use-server",
  reset: "diwan:connection:reset",
  authStatus: "diwan:connection:auth-status",
  state: "diwan:connection:state",
  getSession: "diwan:session:get",
  signInWithPassword: "diwan:session:sign-in-password",
  signOut: "diwan:session:sign-out",
  session: "diwan:session:state",
  call: "diwan:api:call",
  event: "diwan:api:event",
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
  setFirstRunProgress: "diwan:preferences:set-first-run-progress",
  setSidebarMode: "diwan:window:set-sidebar-mode",
} as const;

/** Subscribes to a main → renderer channel; returns the unsubscribe function. */
function listen(channel: string, listener: (value: never) => void): () => void {
  // The main process sends exactly the type each channel's listener takes.
  const handler = (_event: IpcRendererEvent, value: unknown) => {
    listener(value as never);
  };
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

const api: DiwanDesktopApi = {
  controlPlane: {
    enableRunner: () => ipcRenderer.invoke(channels.enableRunner) as Promise<boolean>,
    getStatus: () => ipcRenderer.invoke(channels.getStatus) as Promise<ControlPlaneStatus>,
    retry: () => ipcRenderer.invoke(channels.retry) as Promise<ControlPlaneStatus>,
    getSetupCode: () => ipcRenderer.invoke(channels.getSetupCode) as Promise<SetupCodeInfo | null>,
    onStatus(listener) {
      const handler = (_event: IpcRendererEvent, status: ControlPlaneStatus) => {
        listener(status);
      };
      ipcRenderer.on(channels.status, handler);
      return () => {
        ipcRenderer.removeListener(channels.status, handler);
      };
    },
  },
  preferences: {
    get: () => ipcRenderer.invoke(channels.getPreferences) as Promise<Preferences>,
    setLocale: (locale) => ipcRenderer.invoke(channels.setLocale, locale) as Promise<Preferences>,
    setLayout: (layout) => ipcRenderer.invoke(channels.setLayout, layout) as Promise<Preferences>,
    setFirstRunProgress: (progress) =>
      ipcRenderer.invoke(channels.setFirstRunProgress, progress) as Promise<Preferences>,
  },
  window: {
    setSidebarMode: (mode) => ipcRenderer.invoke(channels.setSidebarMode, mode) as Promise<void>,
  },
  connection: {
    get: () => ipcRenderer.invoke(channels.get) as Promise<ConnectionState>,
    onChange: (listener) => listen(channels.state, listener),
    check: (url) => ipcRenderer.invoke(channels.check, url) as Promise<ServerCheckOutcome>,
    useThisMac: () => ipcRenderer.invoke(channels.useThisMac) as Promise<ConnectionState>,
    useServer: (url) => ipcRenderer.invoke(channels.useServer, url) as Promise<ServerCheckOutcome>,
    reset: () => ipcRenderer.invoke(channels.reset) as Promise<ConnectionState>,
    authStatus: () => ipcRenderer.invoke(channels.authStatus) as Promise<AuthStatus | null>,
  },
  session: {
    get: () => ipcRenderer.invoke(channels.getSession) as Promise<SessionState>,
    onChange: (listener) => listen(channels.session, listener),
    signInWithPassword: (password, twoStepCode = null) =>
      ipcRenderer.invoke(
        channels.signInWithPassword,
        password,
        twoStepCode,
      ) as Promise<SignInOutcome>,
    regenerateRecoveryCodes: () =>
      ipcRenderer.invoke(channels.regenerateRecoveryCodes) as Promise<RecoveryCodesOutcome>,
    signInWithRecoveryCode: (code) =>
      ipcRenderer.invoke(channels.signInWithRecoveryCode, code) as Promise<SignInOutcome>,
    createOwner: (input) =>
      ipcRenderer.invoke(channels.createOwner, input) as Promise<CreateOwnerOutcome>,
    passkeySignInOptions: () =>
      ipcRenderer.invoke(channels.passkeySignInOptions) as Promise<
        PasskeyOptionsOutcome<PublicKeyCredentialRequestOptionsJSON>
      >,
    signInWithPasskey: (response) =>
      ipcRenderer.invoke(channels.signInWithPasskey, response) as Promise<SignInOutcome>,
    passkeyRegistrationOptions: () =>
      ipcRenderer.invoke(channels.passkeyRegistrationOptions) as Promise<
        PasskeyOptionsOutcome<PublicKeyCredentialCreationOptionsJSON>
      >,
    addPasskey: (response) =>
      ipcRenderer.invoke(channels.addPasskey, response) as Promise<PasskeyOutcome>,
    signOut: () => ipcRenderer.invoke(channels.signOut) as Promise<void>,
  },
  api: {
    call: (operation, input) =>
      ipcRenderer.invoke(channels.call, operation, input) as Promise<ApiAnswer>,
    onEvent: (listener) => listen(channels.event, listener),
    streamStatus: () =>
      ipcRenderer.invoke(channels.streamStatus) as ReturnType<
        DiwanDesktopApi["api"]["streamStatus"]
      >,
    onConnected: (listener) => listen(channels.connected, listener),
  },
  dialog: {
    chooseFolder: () => ipcRenderer.invoke(channels.chooseFolder) as Promise<string | null>,
    saveText: (name, text) => ipcRenderer.invoke(channels.saveText, name, text) as Promise<boolean>,
    copyText: (text) => ipcRenderer.invoke(channels.copyText, text) as Promise<boolean>,
  },
};

contextBridge.exposeInMainWorld("diwan", api);

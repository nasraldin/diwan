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
  DesktopApi,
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
  getStatus: "app:control-plane:get-status",
  retry: "app:control-plane:retry",
  getSetupCode: "app:control-plane:get-setup-code",
  status: "app:control-plane:status",
  getPreferences: "app:preferences:get",
  setLocale: "app:preferences:set-locale",
  setLayout: "app:preferences:set-layout",
  get: "app:connection:get",
  check: "app:connection:check",
  useThisMac: "app:connection:use-this-mac",
  useServer: "app:connection:use-server",
  reset: "app:connection:reset",
  authStatus: "app:connection:auth-status",
  state: "app:connection:state",
  getSession: "app:session:get",
  signInWithPassword: "app:session:sign-in-password",
  continueLocalUnlock: "app:session:continue-local-unlock",
  signOut: "app:session:sign-out",
  session: "app:session:state",
  call: "app:api:call",
  event: "app:api:event",
  streamStatus: "app:api:stream-status",
  connected: "app:api:connected",
  enableRunner: "app:runner:enable",
  chooseFolder: "app:dialog:choose-folder",
  createOwner: "app:session:create-owner",
  signInWithRecoveryCode: "app:session:sign-in-recovery-code",
  passkeySignInOptions: "app:session:passkey-sign-in-options",
  signInWithPasskey: "app:session:sign-in-passkey",
  passkeyRegistrationOptions: "app:session:passkey-registration-options",
  addPasskey: "app:session:add-passkey",
  saveText: "app:dialog:save-text",
  copyText: "app:clipboard:copy-text",
  regenerateRecoveryCodes: "app:session:regenerate-recovery-codes",
  setFirstRunProgress: "app:preferences:set-first-run-progress",
  setUiPreferences: "app:preferences:set-ui",
  setSidebarMode: "app:window:set-sidebar-mode",
  windowAction: "app:window:action",
  setMenu: "app:window:set-menu",
  openSettings: "app:window:open-settings",
  chooseImage: "app:dialog:choose-image",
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

const api: DesktopApi = {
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
    setUiPreferences: (patch) =>
      ipcRenderer.invoke(channels.setUiPreferences, patch) as Promise<Preferences>,
  },
  window: {
    platform: process.platform,
    setSidebarMode: (mode) => ipcRenderer.invoke(channels.setSidebarMode, mode) as Promise<void>,
    action: (kind) => ipcRenderer.invoke(channels.windowAction, kind) as Promise<void>,
    setMenu: (state) => ipcRenderer.invoke(channels.setMenu, state) as Promise<void>,
    onOpenSettings: (listener) => listen(channels.openSettings, listener),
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
    continueLocalUnlock: () =>
      ipcRenderer.invoke(channels.continueLocalUnlock) as Promise<SignInOutcome>,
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
      ipcRenderer.invoke(channels.streamStatus) as ReturnType<DesktopApi["api"]["streamStatus"]>,
    onConnected: (listener) => listen(channels.connected, listener),
  },
  dialog: {
    chooseFolder: () => ipcRenderer.invoke(channels.chooseFolder) as Promise<string | null>,
    chooseImage: () => ipcRenderer.invoke(channels.chooseImage) as Promise<string | null>,
    saveText: (name, text) => ipcRenderer.invoke(channels.saveText, name, text) as Promise<boolean>,
    copyText: (text) => ipcRenderer.invoke(channels.copyText, text) as Promise<boolean>,
  },
};

contextBridge.exposeInMainWorld("app", api);

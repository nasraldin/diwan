import type * as Electron from "electron";
import type { IpcRendererEvent } from "electron";

import type {
  ApiAnswer,
  ControlPlaneStatus,
  DiwanDesktopApi,
  Preferences,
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
  getSession: "diwan:session:get",
  signInWithPassword: "diwan:session:sign-in-password",
  signOut: "diwan:session:sign-out",
  session: "diwan:session:state",
  call: "diwan:api:call",
  event: "diwan:api:event",
  connected: "diwan:api:connected",
  chooseFolder: "diwan:dialog:choose-folder",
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
  },
  session: {
    get: () => ipcRenderer.invoke(channels.getSession) as Promise<SessionState>,
    onChange: (listener) => listen(channels.session, listener),
    signInWithPassword: (password) =>
      ipcRenderer.invoke(channels.signInWithPassword, password) as Promise<SignInOutcome>,
    signOut: () => ipcRenderer.invoke(channels.signOut) as Promise<void>,
  },
  api: {
    call: (operation, input) =>
      ipcRenderer.invoke(channels.call, operation, input) as Promise<ApiAnswer>,
    onEvent: (listener) => listen(channels.event, listener),
    onConnected: (listener) => listen(channels.connected, listener),
  },
  dialog: {
    chooseFolder: () => ipcRenderer.invoke(channels.chooseFolder) as Promise<string | null>,
  },
};

contextBridge.exposeInMainWorld("diwan", api);

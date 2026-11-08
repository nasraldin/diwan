import type * as Electron from "electron";
import type { IpcRendererEvent } from "electron";

import type { ControlPlaneStatus, DiwanDesktopApi, SetupCodeInfo } from "./api.js";

// A sandboxed preload is CommonJS and may only require "electron".
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { contextBridge, ipcRenderer } = require("electron") as typeof Electron;

// Sandboxed preloads cannot load local modules: these equal CONTROL_PLANE_CHANNELS (a test checks).
const channels = {
  getStatus: "diwan:control-plane:get-status",
  retry: "diwan:control-plane:retry",
  getSetupCode: "diwan:control-plane:get-setup-code",
  status: "diwan:control-plane:status",
} as const;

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
};

contextBridge.exposeInMainWorld("diwan", api);

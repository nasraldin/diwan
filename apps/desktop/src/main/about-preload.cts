/**
 * Preload for the About window only: copy the version block, and ask the main process to
 * check for updates (or say that updates are not available yet).
 */
import type * as Electron from "electron";

// A sandboxed preload is CommonJS and may only require "electron".
// eslint-disable-next-line @typescript-eslint/no-require-imports -- sandboxed Electron preload requires CommonJS
const { contextBridge, ipcRenderer } = require("electron") as typeof Electron;

contextBridge.exposeInMainWorld("diwanAbout", {
  copyVersionInfo: (): Promise<void> => ipcRenderer.invoke("app:about:copy-version"),
  checkForUpdates: (): Promise<void> => ipcRenderer.invoke("app:about:check-updates"),
});

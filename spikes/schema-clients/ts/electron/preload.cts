// The only bridge between the sandboxed page and the main process.
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("stream", {
  sandboxed: process.sandboxed && process.contextIsolated,
  onEvent: (listener: (sequence: number) => void) =>
    ipcRenderer.on("event", (_event, sequence: number) => listener(sequence)),
  onDone: (listener: () => void) => ipcRenderer.once("done", () => listener()),
  report: (result: unknown) => ipcRenderer.send("result", result),
});

import type { IpcMain, IpcMainInvokeEvent, WebContents } from "electron";

import type { EmbeddedControlPlane } from "../control-plane/control-plane.js";
import { CONTROL_PLANE_CHANNELS } from "./channels.js";

/**
 * Answers the renderer's control-plane calls, only from the app's own page in its main frame,
 * and pushes every status change to `targets()`.
 */
export function registerControlPlaneIpc(
  ipcMain: IpcMain,
  controlPlane: EmbeddedControlPlane,
  options: { trustedUrl: string; targets: () => readonly WebContents[] },
): () => void {
  const trusted = (event: IpcMainInvokeEvent): boolean => {
    const frame = event.senderFrame;
    return frame !== null && frame.parent === null && frame.url === options.trustedUrl;
  };
  const guard =
    <T>(handler: () => T) =>
    (event: IpcMainInvokeEvent): T => {
      if (!trusted(event)) throw new Error("refused: not the Diwan window");
      return handler();
    };

  ipcMain.handle(
    CONTROL_PLANE_CHANNELS.getStatus,
    guard(() => controlPlane.status()),
  );
  ipcMain.handle(
    CONTROL_PLANE_CHANNELS.retry,
    guard(() => controlPlane.retry()),
  );
  ipcMain.handle(
    CONTROL_PLANE_CHANNELS.getSetupCode,
    guard(() => controlPlane.setupCode()),
  );
  const unsubscribe = controlPlane.subscribe((status) => {
    for (const contents of options.targets()) {
      if (!contents.isDestroyed()) contents.send(CONTROL_PLANE_CHANNELS.status, status);
    }
  });
  return () => {
    unsubscribe();
    ipcMain.removeHandler(CONTROL_PLANE_CHANNELS.getStatus);
    ipcMain.removeHandler(CONTROL_PLANE_CHANNELS.retry);
    ipcMain.removeHandler(CONTROL_PLANE_CHANNELS.getSetupCode);
  };
}

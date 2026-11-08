import type { IpcMain, IpcMainInvokeEvent, WebContents } from "electron";
import { describe, expect, it } from "vitest";

import type { EmbeddedControlPlane } from "../control-plane/control-plane.js";
import type { ControlPlaneStatus } from "../control-plane/status.js";
import { CONTROL_PLANE_CHANNELS } from "./channels.js";
import { registerControlPlaneIpc } from "./ipc.js";

const PAGE = "file:///Applications/Diwan.app/Contents/Resources/app/dist/renderer/index.html";
const status = { phase: "ready" } as ControlPlaneStatus;

/** Stand-ins for Electron's ipcMain and the control plane: only what the bridge touches. */
function setup() {
  const handlers = new Map<string, (event: IpcMainInvokeEvent) => unknown>();
  const ipcMain = {
    handle: (channel: string, handler: (event: IpcMainInvokeEvent) => unknown) => {
      handlers.set(channel, handler);
    },
    removeHandler: (channel: string) => {
      handlers.delete(channel);
    },
  } as unknown as IpcMain;
  let listener: ((status: ControlPlaneStatus) => void) | null = null;
  const controlPlane = {
    status: () => status,
    retry: () => Promise.resolve(status),
    setupCode: () => ({ code: "ABCD-EFGH-JKMN", expiresAt: "2026-11-08T12:00:00.000Z" }),
    subscribe: (each: (status: ControlPlaneStatus) => void) => {
      listener = each;
      return () => {
        listener = null;
      };
    },
  } as unknown as EmbeddedControlPlane;
  const sent: unknown[] = [];
  const contents = {
    isDestroyed: () => false,
    send: (channel: string, value: unknown) => sent.push([channel, value]),
  } as unknown as WebContents;
  const dispose = registerControlPlaneIpc(ipcMain, controlPlane, {
    trustedUrl: PAGE,
    targets: () => [contents],
  });
  const call = (channel: string, frame: { url: string; parent: object | null } | null) => {
    const handler = handlers.get(channel);
    if (handler === undefined) throw new Error(`no handler for ${channel}`);
    return handler({ senderFrame: frame } as unknown as IpcMainInvokeEvent);
  };
  return { call, handlers, sent, dispose, push: (value: ControlPlaneStatus) => listener?.(value) };
}

describe("registerControlPlaneIpc", () => {
  it("answers the app's own page in its main frame", () => {
    const { call } = setup();
    expect(call(CONTROL_PLANE_CHANNELS.getStatus, { url: PAGE, parent: null })).toBe(status);
    expect(call(CONTROL_PLANE_CHANNELS.getSetupCode, { url: PAGE, parent: null })).toMatchObject({
      code: "ABCD-EFGH-JKMN",
    });
  });

  it.each([
    ["another page", { url: "https://attacker.example/", parent: null }],
    ["a sub-frame of the app's page", { url: PAGE, parent: {} }],
    ["no frame", null],
  ])("refuses %s, setup code included", (_name, frame) => {
    const { call } = setup();
    for (const channel of [
      CONTROL_PLANE_CHANNELS.getStatus,
      CONTROL_PLANE_CHANNELS.getSetupCode,
      CONTROL_PLANE_CHANNELS.retry,
    ]) {
      expect(() => call(channel, frame)).toThrow(/refused/);
    }
  });

  it("pushes every status to the window and unregisters cleanly", () => {
    const { push, sent, dispose, handlers } = setup();
    push(status);
    expect(sent).toEqual([[CONTROL_PLANE_CHANNELS.status, status]]);
    dispose();
    expect(handlers.size).toBe(0);
  });
});

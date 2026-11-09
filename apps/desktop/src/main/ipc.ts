import { Locale } from "@diwan/contracts";
import type { IpcMain, IpcMainInvokeEvent, WebContents } from "electron";
import { z } from "zod";

import type { EmbeddedControlPlane } from "../control-plane/control-plane.js";
import { PAGE_ROUTES, type PageOperation, isPageOperation } from "./api-shapes.js";
import { CONTROL_PLANE_CHANNELS, PREFERENCES_CHANNELS, SESSION_CHANNELS } from "./channels.js";
import type { Preferences, PreferencesStore } from "./preferences.js";
import type { OwnerSession, RouteInput } from "./session.js";
import { isAppPage } from "./protocol.js";

/** Only the app's own page (`diwan://app/index.html`, any route) in its main frame. */
function trusted(event: IpcMainInvokeEvent): boolean {
  const frame = event.senderFrame;
  return frame !== null && frame.parent === null && isAppPage(frame.url);
}

function guard<A extends unknown[], T>(handler: (...args: A) => T) {
  return (event: IpcMainInvokeEvent, ...args: A): T => {
    if (!trusted(event)) throw new Error("refused: not the Diwan window");
    return handler(...args);
  };
}

/**
 * Answers the renderer's control-plane calls, only from the app's own page in its main frame,
 * and pushes every status change to `targets()`.
 */
export function registerControlPlaneIpc(
  ipcMain: IpcMain,
  controlPlane: EmbeddedControlPlane,
  options: { targets: () => readonly WebContents[] },
): () => void {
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

/** The window's preferences (the UI language). `onChange` runs after a change is saved. */
export function registerPreferencesIpc(
  ipcMain: IpcMain,
  store: PreferencesStore,
  onChange: (preferences: Preferences) => void,
): () => void {
  ipcMain.handle(
    PREFERENCES_CHANNELS.getPreferences,
    guard(() => store.get()),
  );
  ipcMain.handle(
    PREFERENCES_CHANNELS.setLocale,
    guard(async (locale: unknown) => {
      const saved = await store.setLocale(Locale.parse(locale));
      onChange(saved);
      return saved;
    }),
  );
  return () => {
    ipcMain.removeHandler(PREFERENCES_CHANNELS.getPreferences);
    ipcMain.removeHandler(PREFERENCES_CHANNELS.setLocale);
  };
}

const RouteInputShape = z.object({
  params: z.record(z.string(), z.string()).optional(),
  query: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  body: z.unknown().optional(),
});

/**
 * The owner's session and the API, for the page: sign in with the password, sign out, and call
 * the owner routes in `PAGE_ROUTES` (nothing else). The main process adds the token.
 */
export function registerSessionIpc(
  ipcMain: IpcMain,
  session: OwnerSession,
  chooseFolder: () => Promise<string | null>,
): () => void {
  ipcMain.handle(
    SESSION_CHANNELS.getSession,
    guard(() => session.state()),
  );
  ipcMain.handle(
    SESSION_CHANNELS.signInWithPassword,
    guard((password: unknown) =>
      session.signInWithPassword(z.string().min(1).max(1024).parse(password)),
    ),
  );
  ipcMain.handle(
    SESSION_CHANNELS.signOut,
    guard(() => session.signOut()),
  );
  ipcMain.handle(
    SESSION_CHANNELS.call,
    guard((operation: unknown, input: unknown) => {
      if (!isPageOperation(operation))
        throw new Error("refused: not an operation the page may call");
      const route = PAGE_ROUTES[operation satisfies PageOperation];
      return session.call(route, RouteInputShape.parse(input ?? {}) as RouteInput);
    }),
  );
  ipcMain.handle(
    SESSION_CHANNELS.chooseFolder,
    guard(() => chooseFolder()),
  );
  return () => {
    for (const channel of [
      SESSION_CHANNELS.getSession,
      SESSION_CHANNELS.signInWithPassword,
      SESSION_CHANNELS.signOut,
      SESSION_CHANNELS.call,
      SESSION_CHANNELS.chooseFolder,
    ]) {
      ipcMain.removeHandler(channel);
    }
  };
}

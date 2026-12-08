import {
  AuthenticationResponseJSON,
  Locale,
  NewPassword,
  RecoveryCodeInput,
  RegistrationResponseJSON,
  SetupCodeInput,
  TimeZone,
  TwoStepCode,
} from "@diwan/contracts";
import type { IpcMain, IpcMainInvokeEvent, WebContents } from "electron";
import { z } from "zod";

import type { LocalNode } from "../node/local-node.js";
import {
  PAGE_ROUTES,
  type PageOperation,
  type Refusal,
  type ServerCheckOutcome,
  isPageOperation,
} from "./api-shapes.js";
import { AppMenuState } from "./app-menu.js";
import {
  CONNECTION_CHANNELS,
  CONTROL_PLANE_CHANNELS,
  PREFERENCES_CHANNELS,
  SESSION_CHANNELS,
  WINDOW_CHANNELS,
} from "./channels.js";
import type { Connections } from "./connection.js";
import {
  FirstRunProgress,
  FlowLayout,
  type Preferences,
  type PreferencesStore,
  UiPreferencesPatch,
} from "./preferences.js";
import { isAppPage } from "./protocol.js";
import type { OwnerSession, RouteInput } from "./session.js";
import type { SidebarMode } from "./window-buttons.js";

/** Accepts calls only from the app's own page (`<origin>/index.html`, any route) in its main frame. */
export type Guard = <A extends unknown[], T>(
  handler: (...args: A) => T,
) => (event: IpcMainInvokeEvent, ...args: A) => T;

export function pageGuard(origin: string): Guard {
  const trusted = (event: IpcMainInvokeEvent): boolean => {
    const frame = event.senderFrame;
    return frame !== null && frame.parent === null && isAppPage(frame.url, origin);
  };
  return (handler) =>
    (event, ...args) => {
      if (!trusted(event)) throw new Error("refused: not the Diwan window");
      return handler(...args);
    };
}

/** Removes the invoke handlers of `channels`, except the main → renderer ones in `except`. */
function unregister(ipcMain: IpcMain, channels: Record<string, string>, except: string[] = []) {
  return () => {
    for (const channel of Object.values(channels)) {
      if (!except.includes(channel)) ipcMain.removeHandler(channel);
    }
  };
}

/**
 * Answers the renderer's control-plane calls, only from the app's own page in its main frame,
 * and pushes every status change to `targets()`.
 */
export function registerControlPlaneIpc(
  ipcMain: IpcMain,
  controlPlane: LocalNode,
  options: { targets: () => readonly WebContents[]; guard: Guard },
): () => void {
  const { guard } = options;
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
  const remove = unregister(ipcMain, CONTROL_PLANE_CHANNELS, [CONTROL_PLANE_CHANNELS.status]);
  return () => {
    unsubscribe();
    remove();
  };
}

/** The window's preferences (UI language, first-run layout). `onChange` runs after a save. */
export function registerPreferencesIpc(
  ipcMain: IpcMain,
  store: PreferencesStore,
  onChange: (preferences: Preferences) => void,
  guard: Guard,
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
  ipcMain.handle(
    PREFERENCES_CHANNELS.setLayout,
    guard((layout: unknown) => store.setLayout(FlowLayout.parse(layout))),
  );
  ipcMain.handle(
    PREFERENCES_CHANNELS.setFirstRunProgress,
    guard((progress: unknown) =>
      store.setFirstRunProgress(progress === null ? null : FirstRunProgress.parse(progress)),
    ),
  );
  ipcMain.handle(
    PREFERENCES_CHANNELS.setUiPreferences,
    guard((patch: unknown) => store.setUiPreferences(UiPreferencesPatch.parse(patch))),
  );
  return unregister(ipcMain, PREFERENCES_CHANNELS);
}

const SidebarModeShape = z.enum(["expanded", "collapsed"]);
const WindowActionShape = z.enum(["close", "minimize", "maximize"]);

/**
 * The window: the page says how its sidebar is drawn, and `onSidebarMode` moves the macOS window
 * controls to match (docs/12 §5.1); it also sends the app menu's labels. Only the page's own
 * code produces these values, so any other value throws.
 */
export function registerWindowIpc(
  ipcMain: IpcMain,
  onSidebarMode: (mode: SidebarMode) => void,
  guard: Guard,
  onWindowAction?: (action: "close" | "minimize" | "maximize") => void,
  onMenu?: (state: AppMenuState) => void,
): () => void {
  ipcMain.handle(
    WINDOW_CHANNELS.setMenu,
    guard((state: unknown) => {
      onMenu?.(AppMenuState.parse(state));
    }),
  );
  ipcMain.handle(
    WINDOW_CHANNELS.setSidebarMode,
    guard((mode: unknown) => {
      onSidebarMode(SidebarModeShape.parse(mode));
    }),
  );
  ipcMain.handle(
    WINDOW_CHANNELS.windowAction,
    guard((action: unknown) => {
      onWindowAction?.(WindowActionShape.parse(action));
    }),
  );
  return unregister(ipcMain, WINDOW_CHANNELS, [WINDOW_CHANNELS.openSettings]);
}

/**
 * The bridge's rule for bad input: what the owner types (a server URL, a password, a code, the
 * owner form, a file to save, a route's input) is answered with a typed refusal the page shows;
 * values only the page's own code produces (a language, a layout, a sidebar mode, an operation
 * name) and
 * changing where Diwan runs while signed in are programming errors and throw.
 */

/** A server URL as typed in A2: text, not too long; the transport rule checks the rest. */
const TypedUrl = z.string().trim().min(1).max(2048);

const notAUrl = (): ServerCheckOutcome => ({ ok: false, code: "invalid_url" });

/** First run A2: where Diwan runs. */
export function registerConnectionIpc(
  ipcMain: IpcMain,
  connections: Connections,
  guard: Guard,
): () => void {
  ipcMain.handle(
    CONNECTION_CHANNELS.get,
    guard(() => connections.state()),
  );
  ipcMain.handle(
    CONNECTION_CHANNELS.check,
    guard((url: unknown) => {
      const parsed = TypedUrl.safeParse(url);
      return parsed.success ? connections.check(parsed.data) : notAUrl();
    }),
  );
  ipcMain.handle(
    CONNECTION_CHANNELS.useThisMac,
    guard(() => connections.useThisMac()),
  );
  ipcMain.handle(
    CONNECTION_CHANNELS.useServer,
    guard((url: unknown) => {
      const parsed = TypedUrl.safeParse(url);
      return parsed.success ? connections.useServer(parsed.data) : notAUrl();
    }),
  );
  ipcMain.handle(
    CONNECTION_CHANNELS.reset,
    guard(() => connections.reset()),
  );
  ipcMain.handle(
    CONNECTION_CHANNELS.authStatus,
    guard(() => connections.authStatus()),
  );
  return unregister(ipcMain, CONNECTION_CHANNELS, [CONNECTION_CHANNELS.state]);
}

const RouteInputShape = z.object({
  params: z.record(z.string(), z.string()).optional(),
  query: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  body: z.unknown().optional(),
});

/** What the page sends to create the owner (B1). The page passes the Mac's timezone. */
const CreateOwnerShape = z.object({
  fullName: z.string().trim().min(1).max(200),
  preferredName: z.string().trim().min(1).max(200),
  email: z.email().max(320),
  password: NewPassword,
  timezone: TimeZone,
  setupCode: SetupCodeInput.nullable(),
  /** Quick start: keep the generated passphrase for Continue after Sign out (not sent to the API). */
  rememberLocalUnlock: z.boolean().optional(),
});

/**
 * A refusal for input that failed its schema: `bad_request` with the issues' validation keys
 * (`validation.*`; a Zod message that is not one becomes `validation.issue.<code>`).
 */
export function refused(error: z.ZodError): Refusal {
  return {
    ok: false,
    code: "bad_request",
    issues: error.issues.map((issue) =>
      issue.message.startsWith("validation.") ? issue.message : `validation.issue.${issue.code}`,
    ),
    retryAfterSeconds: null,
  };
}

/** Text the page saves or copies (the recovery codes): bounded plain text. */
const PlainText = z.string().min(1).max(16_384);
/** A bare .txt file name for the save panel. */
const FileName = z.string().regex(/^[^/\\:\0]{1,120}\.txt$/);

export interface SessionIpcOptions {
  chooseFolder: () => Promise<string | null>;
  chooseImage?: () => Promise<string | null>;
  /** Shows the save panel with `defaultName`, writes `text`; false when cancelled. */
  saveText: (defaultName: string, text: string) => Promise<boolean>;
  copyText: (text: string) => Promise<void> | void;
  /** The embedded control plane's setup code (null on a server). */
  embeddedSetupCode: () => string | null;
  guard: Guard;
}

/**
 * The owner's session and the API, for the page: create the owner, sign in (password, recovery
 * code, passkey), add a passkey, sign out, and call the owner routes in `PAGE_ROUTES` (nothing
 * else). The main process adds the token; the page never holds one.
 */
export function registerSessionIpc(
  ipcMain: IpcMain,
  session: OwnerSession,
  options: SessionIpcOptions,
): () => void {
  const { guard } = options;
  ipcMain.handle(
    SESSION_CHANNELS.getSession,
    guard(() => session.state()),
  );
  // What the page types is checked here too; a value the server would refuse is answered as
  // the server would (bad_request with its validation keys), never thrown at the page.
  ipcMain.handle(
    SESSION_CHANNELS.signInWithPassword,
    guard((password: unknown, twoStepCode: unknown) => {
      const parsed = z
        .object({ password: z.string().min(1).max(4096), twoStepCode: TwoStepCode.nullable() })
        .safeParse({ password, twoStepCode: twoStepCode ?? null });
      return parsed.success
        ? session.signInWithPassword(parsed.data.password, parsed.data.twoStepCode)
        : refused(parsed.error);
    }),
  );
  ipcMain.handle(
    SESSION_CHANNELS.continueLocalUnlock,
    guard(() => session.continueLocalUnlock()),
  );
  ipcMain.handle(
    SESSION_CHANNELS.regenerateRecoveryCodes,
    guard(() => session.regenerateRecoveryCodes()),
  );
  ipcMain.handle(
    SESSION_CHANNELS.signInWithRecoveryCode,
    guard((code: unknown) => {
      const parsed = RecoveryCodeInput.safeParse(code);
      return parsed.success ? session.signInWithRecoveryCode(parsed.data) : refused(parsed.error);
    }),
  );
  ipcMain.handle(
    SESSION_CHANNELS.createOwner,
    guard((input: unknown) => {
      const parsed = CreateOwnerShape.safeParse(input);
      if (!parsed.success) return refused(parsed.error);
      const { setupCode, rememberLocalUnlock, ...owner } = parsed.data;
      // On this Mac the node does not need a typed code; a server still uses the one the owner typed.
      return session.createOwner(
        {
          ...owner,
          ...(rememberLocalUnlock === true ? { rememberLocalUnlock: true } : {}),
        },
        options.embeddedSetupCode() ?? setupCode,
      );
    }),
  );
  ipcMain.handle(
    SESSION_CHANNELS.passkeySignInOptions,
    guard(() => session.passkeySignInOptions()),
  );
  ipcMain.handle(
    SESSION_CHANNELS.signInWithPasskey,
    guard((response: unknown) => {
      const parsed = AuthenticationResponseJSON.safeParse(response);
      return parsed.success ? session.signInWithPasskey(parsed.data) : refused(parsed.error);
    }),
  );
  ipcMain.handle(
    SESSION_CHANNELS.passkeyRegistrationOptions,
    guard(() => session.passkeyRegistrationOptions()),
  );
  ipcMain.handle(
    SESSION_CHANNELS.addPasskey,
    guard((response: unknown) => {
      const parsed = RegistrationResponseJSON.safeParse(response);
      return parsed.success ? session.addPasskey(parsed.data) : refused(parsed.error);
    }),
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
      const parsed = RouteInputShape.safeParse(input ?? {});
      if (!parsed.success) {
        const refusal = refused(parsed.error);
        return { status: 400, body: { code: refusal.code, issues: [], retryAfterSeconds: null } };
      }
      return session.call(route, parsed.data as RouteInput);
    }),
  );
  ipcMain.handle(
    SESSION_CHANNELS.chooseFolder,
    guard(() => options.chooseFolder()),
  );
  ipcMain.handle(
    SESSION_CHANNELS.chooseImage,
    guard(() => (options.chooseImage ? options.chooseImage() : Promise.resolve(null))),
  );
  ipcMain.handle(
    SESSION_CHANNELS.saveText,
    guard((name: unknown, text: unknown) => {
      const file = FileName.safeParse(name);
      const body = PlainText.safeParse(text);
      return file.success && body.success
        ? options.saveText(file.data, body.data)
        : Promise.resolve(false);
    }),
  );
  ipcMain.handle(
    SESSION_CHANNELS.copyText,
    guard(async (text: unknown) => {
      const body = PlainText.safeParse(text);
      if (!body.success) return false;
      await options.copyText(body.data);
      return true;
    }),
  );
  return unregister(ipcMain, SESSION_CHANNELS, [
    SESSION_CHANNELS.session,
    SESSION_CHANNELS.event,
    SESSION_CHANNELS.connected,
  ]);
}

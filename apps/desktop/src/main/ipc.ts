import {
  AuthenticationResponseJSON,
  Locale,
  NewPassword,
  RecoveryCodeInput,
  RegistrationResponseJSON,
  SetupCodeInput,
  TimeZone,
} from "@diwan/contracts";
import type { IpcMain, IpcMainInvokeEvent, WebContents } from "electron";
import { z } from "zod";

import type { EmbeddedControlPlane } from "../control-plane/control-plane.js";
import { PAGE_ROUTES, type PageOperation, type Refusal, isPageOperation } from "./api-shapes.js";
import {
  CONNECTION_CHANNELS,
  CONTROL_PLANE_CHANNELS,
  PREFERENCES_CHANNELS,
  SESSION_CHANNELS,
} from "./channels.js";
import type { Connections } from "./connection.js";
import { FlowLayout, type Preferences, type PreferencesStore } from "./preferences.js";
import { isAppPage } from "./protocol.js";
import type { OwnerSession, RouteInput } from "./session.js";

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
  controlPlane: EmbeddedControlPlane,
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
  return unregister(ipcMain, PREFERENCES_CHANNELS);
}

/** A server URL as typed in A2: text, not too long; the transport rule checks the rest. */
const TypedUrl = z.string().trim().min(1).max(2048);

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
    guard((url: unknown) => connections.check(TypedUrl.parse(url))),
  );
  ipcMain.handle(
    CONNECTION_CHANNELS.useThisMac,
    guard(() => connections.useThisMac()),
  );
  ipcMain.handle(
    CONNECTION_CHANNELS.useServer,
    guard((url: unknown) => connections.useServer(TypedUrl.parse(url))),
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
    guard((password: unknown) => {
      const parsed = z.string().min(1).max(4096).safeParse(password);
      return parsed.success ? session.signInWithPassword(parsed.data) : refused(parsed.error);
    }),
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
      const { setupCode, ...owner } = parsed.data;
      // On this Mac the app hands over the embedded server's code itself (docs/17 A2).
      return session.createOwner(owner, options.embeddedSetupCode() ?? setupCode);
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
      return session.call(route, RouteInputShape.parse(input ?? {}) as RouteInput);
    }),
  );
  ipcMain.handle(
    SESSION_CHANNELS.chooseFolder,
    guard(() => options.chooseFolder()),
  );
  ipcMain.handle(
    SESSION_CHANNELS.saveText,
    guard((name: unknown, text: unknown) =>
      options.saveText(FileName.parse(name), PlainText.parse(text)),
    ),
  );
  ipcMain.handle(
    SESSION_CHANNELS.copyText,
    guard(async (text: unknown) => {
      await options.copyText(PlainText.parse(text));
    }),
  );
  return unregister(ipcMain, SESSION_CHANNELS, [
    SESSION_CHANNELS.session,
    SESSION_CHANNELS.event,
    SESSION_CHANNELS.connected,
  ]);
}

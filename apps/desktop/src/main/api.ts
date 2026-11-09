import type { ControlPlaneStatus, SetupCodeInfo } from "../control-plane/status.js";
import type { DomainEvent } from "@diwan/contracts";

import type { ApiAnswer, PageOperation, SessionState, SignInOutcome } from "./api-shapes.js";
import type { Preferences } from "./preferences-schema.js";

export type { Preferences } from "./preferences-schema.js";
export type { ApiAnswer, PageOperation, SessionState, SignInOutcome } from "./api-shapes.js";

export type {
  ComponentName,
  ComponentState,
  ComponentStatus,
  ControlPlaneError,
  ControlPlaneErrorCode,
  ControlPlanePhase,
  ControlPlaneStatus,
  SetupCodeInfo,
} from "../control-plane/status.js";

/**
 * What the preload exposes to the renderer as `window.diwan` (DIW-111 and DIW-113 render it).
 * Status and error text come from `@diwan/i18n` by `messageKey`.
 */
export interface DiwanDesktopApi {
  controlPlane: {
    getStatus(): Promise<ControlPlaneStatus>;
    /** Calls `listener` with every new status; returns the unsubscribe function. */
    onStatus(listener: (status: ControlPlaneStatus) => void): () => void;
    /** After `failed`: start again. */
    retry(): Promise<ControlPlaneStatus>;
    /** The first-run setup code while it is valid, for the window only (docs/14 §3). */
    getSetupCode(): Promise<SetupCodeInfo | null>;
  };
  /** What this Mac remembers for the window. */
  preferences: {
    get(): Promise<Preferences>;
    /** Switches the UI language (English or Arabic) and remembers it on this Mac. */
    setLocale(locale: Preferences["locale"]): Promise<Preferences>;
  };
  /** The owner's session on this Mac; tokens stay in the main process. */
  session: {
    get(): Promise<SessionState>;
    onChange(listener: (state: SessionState) => void): () => void;
    signInWithPassword(password: string): Promise<SignInOutcome>;
    signOut(): Promise<void>;
  };
  /** Owner routes (`PAGE_ROUTES`) and the live changes from the event stream. */
  api: {
    call(
      operation: PageOperation,
      input?: {
        params?: Record<string, string>;
        query?: Record<string, string | number>;
        body?: unknown;
      },
    ): Promise<ApiAnswer>;
    onEvent(listener: (event: DomainEvent) => void): () => void;
    onConnected(listener: (connected: boolean) => void): () => void;
  };
  /** Native dialogs. */
  dialog: {
    /** The macOS folder picker; null when cancelled. */
    chooseFolder(): Promise<string | null>;
  };
}

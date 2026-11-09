import type { ControlPlaneStatus, SetupCodeInfo } from "../control-plane/status.js";
import type {
  AuthStatus,
  AuthenticationResponseJSON,
  DomainEvent,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@diwan/contracts";

import type {
  ApiAnswer,
  ConnectionState,
  CreateOwnerInput,
  CreateOwnerOutcome,
  PageOperation,
  PasskeyOptionsOutcome,
  PasskeyOutcome,
  ServerCheckOutcome,
  SessionState,
  SignInOutcome,
} from "./api-shapes.js";
import type { FlowLayout, Preferences } from "./preferences-schema.js";

export type { Connection, FlowLayout, Preferences } from "./preferences-schema.js";
export type {
  ApiAnswer,
  ConnectionState,
  CreateOwnerInput,
  CreateOwnerOutcome,
  PageOperation,
  PasskeyOptionsOutcome,
  PasskeyOutcome,
  Refusal,
  ServerCheckErrorCode,
  ServerCheckOutcome,
  SessionState,
  SignInOutcome,
} from "./api-shapes.js";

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
    /** Remembers the first-run layout (Conversation or Step by step). */
    setLayout(layout: FlowLayout): Promise<Preferences>;
  };
  /** Where this Mac's Diwan runs (first run A2). */
  connection: {
    get(): Promise<ConnectionState>;
    onChange(listener: (state: ConnectionState) => void): () => void;
    /** Checks a server URL the owner typed, without using it yet. */
    check(url: string): Promise<ServerCheckOutcome>;
    /** Starts the embedded control plane. */
    useThisMac(): Promise<ConnectionState>;
    /** Checks the URL again, then uses that server. */
    useServer(url: string): Promise<ServerCheckOutcome>;
    /** Back to no choice (A1 "I already have a Diwan", A2 "Use a different server"). */
    reset(): Promise<ConnectionState>;
    /** Create the owner or sign in on the API in use; null while it cannot be reached. */
    authStatus(): Promise<AuthStatus | null>;
  };
  /** The owner's session on this Mac; tokens stay in the main process. */
  session: {
    get(): Promise<SessionState>;
    onChange(listener: (state: SessionState) => void): () => void;
    signInWithPassword(password: string): Promise<SignInOutcome>;
    signInWithRecoveryCode(code: string): Promise<SignInOutcome>;
    /** B1. On a server, `setupCode` is the code it printed; on this Mac the app fills it in. */
    createOwner(
      input: CreateOwnerInput & { setupCode: string | null },
    ): Promise<CreateOwnerOutcome>;
    /** Passkey sign-in: options for `navigator.credentials.get()`, then its answer. */
    passkeySignInOptions(): Promise<PasskeyOptionsOutcome<PublicKeyCredentialRequestOptionsJSON>>;
    signInWithPasskey(response: AuthenticationResponseJSON): Promise<SignInOutcome>;
    /** B1b: options for `navigator.credentials.create()`, then the new passkey. */
    passkeyRegistrationOptions(): Promise<
      PasskeyOptionsOutcome<PublicKeyCredentialCreationOptionsJSON>
    >;
    addPasskey(response: RegistrationResponseJSON): Promise<PasskeyOutcome>;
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
    /** The macOS save panel for a .txt file (B1c recovery codes); false when cancelled. */
    saveText(defaultName: string, text: string): Promise<boolean>;
    /** Puts text on the clipboard. */
    copyText(text: string): Promise<void>;
  };
}

import type { ControlPlaneStatus, SetupCodeInfo } from "../node/status.js";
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
  RecoveryCodesOutcome,
  ServerCheckOutcome,
  SessionState,
  SignInOutcome,
} from "./api-shapes.js";
import type { AppMenuState } from "./app-menu.js";
import type {
  FirstRunProgress,
  FlowLayout,
  Preferences,
  UiPreferencesPatch,
} from "./preferences-schema.js";
import type { SidebarMode } from "./window-buttons.js";

export type {
  Connection,
  FirstRunProgress,
  FlowLayout,
  Preferences,
} from "./preferences-schema.js";
export type {
  ApiAnswer,
  ConnectionState,
  CreateOwnerInput,
  CreateOwnerOutcome,
  PageOperation,
  PasskeyOptionsOutcome,
  PasskeyOutcome,
  RecoveryCodesOutcome,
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
} from "../node/status.js";

/**
 * What the preload exposes to the renderer as `window.app` (DIW-111 and DIW-113 render it).
 * Status and error text come from `@diwan/i18n` by `messageKey`.
 */
export interface DesktopApi {
  controlPlane: {
    enableRunner(): Promise<boolean>;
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
    /** What first run on this Mac has done for the owner of its place (resume after a quit). */
    setFirstRunProgress(progress: FirstRunProgress | null): Promise<Preferences>;
    /** Persists per-device UI appearance, backdrop and toolbar preferences. */
    setUiPreferences(patch: UiPreferencesPatch): Promise<Preferences>;
  };
  /** The window itself. */
  window: {
    platform: string;
    /**
     * Tells the main process how the sidebar is drawn, so the macOS window controls sit inside
     * it: 24 px from the corner when expanded, centred over the rail when collapsed (docs/12 §5.1).
     */
    setSidebarMode(mode: SidebarMode): Promise<void>;
    action(kind: "close" | "minimize" | "maximize"): Promise<void>;
    /** The macOS app menu: labels in the page's language, and whether Settings… can open. */
    setMenu(state: AppMenuState): Promise<void>;
    /** Settings… was chosen in the app menu (or ⌘, pressed while the menu owns it). */
    onOpenSettings(listener: () => void): () => void;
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
    /** Back to no choice (A1 "I already have a server", A2 "Use a different server"). */
    reset(): Promise<ConnectionState>;
    /** Create the owner or sign in on the API in use; null while it cannot be reached. */
    authStatus(): Promise<AuthStatus | null>;
  };
  /** The owner's session on this Mac; tokens stay in the main process. */
  session: {
    get(): Promise<SessionState>;
    onChange(listener: (state: SessionState) => void): () => void;
    /** `twoStepCode` after `totp_required` (two-step sign-in is on and this device is new). */
    signInWithPassword(password: string, twoStepCode?: string | null): Promise<SignInOutcome>;
    /**
     * Quick-start re-entry: signs in with the Keychain-held unlock secret (never shown to the
     * page). Used when `SessionState.localUnlock` is true.
     */
    continueLocalUnlock(): Promise<SignInOutcome>;
    /** Ten new recovery codes, the old ones stop working (needs a sign-in in the last 10 min). */
    regenerateRecoveryCodes(): Promise<RecoveryCodesOutcome>;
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
    streamStatus(): Promise<{ connected: boolean; lastSynced: number | null }>;
    onConnected(listener: (connected: boolean) => void): () => void;
  };
  /** Native dialogs. */
  dialog: {
    /** The macOS folder picker; null when cancelled. */
    chooseFolder(): Promise<string | null>;
    /** Image picker for custom backdrop as a data URL; null when cancelled. */
    chooseImage(): Promise<string | null>;
    /** The macOS save panel for a .txt file (B1c recovery codes); false when cancelled. */
    saveText(defaultName: string, text: string): Promise<boolean>;
    /** Puts text on the clipboard (cleared after a while if it still holds it); false if refused. */
    copyText(text: string): Promise<boolean>;
  };
}

import { catalogs, locales } from "@diwan/i18n";
import {
  CapsuleButton,
  EmptyState,
  Icon,
  InlineAlert,
  LocaleMenu,
  ProvisioningStep,
  TextField,
  WindowBackdrop,
} from "@diwan/ui";
import {
  type RefObject,
  type SyntheticEvent,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";

import type { ControlPlaneStatus } from "../main/api.js";
import { desktop } from "./bridge.js";
import { BrandLogo, BrandWindow } from "./first-run/chrome.js";
import { useT } from "./i18n.js";
import "./sign-in.css";
import { type PasskeyFailure, getPasskey, platformAuthenticatorAvailable } from "./webauthn.js";

/** The globe Locale Menu in the top end corner of the brand screens (S12). */
function CornerLanguage({ className }: Readonly<{ className: string }>): React.JSX.Element {
  const { t, locale, setLocale } = useT();
  return (
    <div className={className}>
      <LocaleMenu
        value={locale}
        options={locales.map((each) => ({
          value: each,
          nativeName: catalogs[each]["firstRun.welcome.languageName"],
          name: t(`shell.languageName.${each}`),
        }))}
        label={t("shell.language")}
        onChange={(next) => {
          void setLocale(next);
        }}
      />
    </div>
  );
}

/**
 * The API in use does not answer (a server that is down or off the tailnet, or the embedded API
 * failing a call): say so, try again, and — signed out on a server — use a different one.
 */
export function UnreachableSurface({
  message,
  onRetry,
  onChangeServer,
}: Readonly<{
  /** i18n key of what is wrong. */
  message: string;
  onRetry: () => void;
  /** Only while signed out on a server. */
  onChangeServer: (() => void) | null;
}>): React.JSX.Element {
  const { t } = useT();
  return (
    <div className="dw-centre">
      <WindowBackdrop kind="glow" />
      <CornerLanguage className="dw-centre__toolbar" />
      <div className="dw-sign-in" role="alert">
        <BrandLogo className="dw-sign-in__logo" />
        <EmptyState icon="Server" title={t("systemPreview.unreachable")} body={t(message)} />
        <div className="dw-sign-in-screen__buttons">
          <CapsuleButton variant="Prominent" size="LG" onClick={onRetry}>
            {t("controlPlane.action.retry")}
          </CapsuleButton>
          {onChangeServer !== null && (
            <CapsuleButton variant="Glass" size="LG" onClick={onChangeServer}>
              {t("firstRun.server.useDifferent")}
            </CapsuleButton>
          )}
        </div>
      </div>
    </div>
  );
}

/** While the embedded control plane starts (or after it failed): what it is doing, and retry. */
export function StartingSurface({
  status,
}: Readonly<{
  status: ControlPlaneStatus | null;
}>): React.JSX.Element {
  const { t } = useT();
  const failed = status?.phase === "failed";
  return (
    <div className="dw-centre">
      <WindowBackdrop kind="glow" />
      <CornerLanguage className="dw-centre__toolbar" />
      <div className="dw-sign-in" role="status" aria-live="polite">
        <BrandLogo className="dw-sign-in__logo" />
        <h1 className="dw-type-title-l">
          {t(`controlPlane.phase.${status?.phase ?? "starting"}`)}
        </h1>
        {status?.progress !== undefined && (
          <div className="dw-sign-in-progress">
            <label>
              {t(`firstRun.sidebar.serviceStage.${status.progress.stage}`)}
              <progress max={100} value={status.progress.percent} />
            </label>
          </div>
        )}
        {status !== null && status.components.length > 0 && (
          <div className="dw-sign-in-services">
            {status.components.map(({ name, state }) => (
              <ProvisioningStep
                key={name}
                label={t(`controlPlane.component.${name}`)}
                detail={t(`installation.process.${state}`)}
                state={
                  state === "ready"
                    ? "done"
                    : state === "failed" || state === "unhealthy"
                      ? "failed"
                      : state === "stopped"
                        ? "pending"
                        : "running"
                }
              />
            ))}
          </div>
        )}
        {failed && status.error !== null && (
          <p className="dw-form-error">{t(status.error.messageKey)}</p>
        )}
        {failed && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void desktop.controlPlane.retry();
            }}
          >
            <CapsuleButton type="submit" variant="Prominent" size="LG">
              {t("controlPlane.action.retry")}
            </CapsuleButton>
          </form>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// The screen's state (pure; sign-in.test.ts)
// ---------------------------------------------------------------------------------------------

/**
 * Figma states Touch ID (with Waiting and Locked), Password (Wrong password), Recovery code;
 * plus Continue when quick start left a local unlock secret (no password the owner chose).
 */
export type SignInMode = "touchId" | "password" | "recovery" | "continue";
export type Attempt = "passkey" | "password" | "recovery" | "continue";

/**
 * A message key with its values, rendered at display time so it follows a live language switch.
 * `info` says why this Mac was signed out; `error` is a failure.
 */
export interface Notice {
  key: string;
  values?: Record<string, unknown>;
  tone: "info" | "error";
}

export interface SignInState {
  /** Whether this Mac can use Touch ID (a platform authenticator); null while that is checked. */
  touchId: boolean | null;
  /**
   * Whether the owner has a passkey bound to this device. Touch ID leads only then: without one
   * it could only fail, so the password comes first (Touch ID stays one button away).
   */
  passkeyHere: boolean;
  /**
   * Quick start left a Keychain-held unlock secret: offer Continue instead of a password field
   * the owner cannot fill.
   */
  localUnlock: boolean;
  mode: SignInMode;
  /**
   * The server asked for a two-step code after a right password (two-step sign-in is on and
   * this device is new): the password form shows the code field and sends both again.
   */
  twoStep: boolean;
  /** The attempt waiting for macOS or the server (its button shows Loading). */
  pending: Attempt | null;
  /** The field's error, a message key: a wrong password or recovery code. */
  fieldError: string | null;
  /** A line above the buttons: why this Mac was signed out, or a failure that has no field. */
  notice: Notice | null;
  /**
   * After too many failed attempts the server locks password and recovery-code sign-in until
   * `until` (epoch ms); `minutes` is the length it gave, for the alert. Passkeys still work.
   */
  lock: { until: number; minutes: number } | null;
}

export type SignInFailure =
  | { code: string; retryAfterSeconds: number | null }
  | { passkey: Exclude<PasskeyFailure, "cancelled"> };

export type SignInAction =
  | { type: "available"; touchId: boolean }
  | { type: "mode"; mode: SignInMode }
  | { type: "start"; attempt: Attempt }
  | { type: "cancelled" }
  | { type: "failed"; attempt: Attempt; failure: SignInFailure; now: number }
  | { type: "edited" }
  | { type: "tick"; now: number };

export function initialSignInState(
  reason: "expired" | "locked" | null,
  passkeyHere = true,
  localUnlock = false,
): SignInState {
  let notice: Notice | null = null;
  if (reason === "locked") notice = { key: "error.session_locked", tone: "info" };
  // Skip setup never set a password, so a signed-out session is not a failed confirmation.
  else if (reason === "expired" && !localUnlock)
    notice = { key: "error.unauthorized", tone: "info" };
  return {
    touchId: localUnlock && !passkeyHere ? false : null,
    passkeyHere,
    localUnlock,
    // Continue when there is no password to type; Touch ID still leads when a passkey is here.
    mode: localUnlock && !passkeyHere ? "continue" : "password",
    twoStep: false,
    pending: null,
    fieldError: null,
    notice,
    lock: null,
  };
}

const failure = (key: string): Notice => ({ key, tone: "error" });

function refusedPasskey(
  settled: SignInState,
  reason: Extract<SignInFailure, { passkey: string }>,
): SignInState {
  // No platform authenticator after all (Touch ID turned off): password, or Continue for skip.
  if (reason.passkey === "unavailable") {
    return {
      ...settled,
      touchId: false,
      mode: settled.localUnlock ? "continue" : "password",
      notice: failure("signIn.passkeyFailed"),
    };
  }
  return { ...settled, notice: failure("signIn.passkeyFailed") };
}

function lockedAfterTooMany(
  settled: SignInState,
  state: SignInState,
  attempt: Attempt,
  retryAfterSeconds: number,
  now: number,
): SignInState {
  return {
    ...settled,
    // As in Figma's Locked state: back to the Touch ID buttons when this Mac has Touch ID.
    mode:
      attempt === "password" && state.touchId === true && state.passkeyHere
        ? "touchId"
        : state.mode,
    lock: {
      until: now + retryAfterSeconds * 1000,
      minutes: Math.max(1, Math.ceil(retryAfterSeconds / 60)),
    },
  };
}

function refusedApiCode(
  settled: SignInState,
  state: SignInState,
  attempt: Attempt,
  code: string,
  retryAfterSeconds: number | null,
  now: number,
): SignInState {
  // Lock even when the body omitted retryAfterSeconds (a parse gap must not hide the lock).
  if (code === "too_many_attempts") {
    const wait = retryAfterSeconds !== null && retryAfterSeconds > 0 ? retryAfterSeconds : 60;
    return lockedAfterTooMany(settled, state, attempt, wait, now);
  }
  if (code === "no_passkey") {
    // The account has no passkey, so Touch ID cannot sign in: stop offering it.
    return {
      ...settled,
      touchId: false,
      passkeyHere: false,
      mode: settled.localUnlock ? "continue" : "password",
      notice: failure("error.no_passkey"),
    };
  }
  if (code === "totp_required" && attempt === "password") {
    // The password was right; this new device also needs the two-step code.
    // The code field appears under it, focused, with its helper saying where the code comes from.
    return { ...settled, mode: "password", twoStep: true };
  }
  const field = fieldErrorFor(attempt, code, state.twoStep);
  if (field !== null) return { ...settled, fieldError: field };
  const notice = noticeFor(attempt, code);
  if (notice !== null) return { ...settled, notice: failure(notice) };
  return { ...settled, notice: failure(`error.${code}`) };
}

function fieldErrorFor(
  attempt: Attempt,
  code: string,
  twoStep: boolean,
): SignInState["fieldError"] {
  if (code === "unauthorized" && attempt === "password") {
    // With the code asked for, the password was already accepted: the code is what is wrong.
    return twoStep ? "validation.twoStepCodeWrong" : "signIn.wrongPassword";
  }
  if (code === "unauthorized" && attempt === "recovery") return "signIn.wrongRecoveryCode";
  if (code === "bad_request" && attempt === "recovery") return "validation.recoveryCode";
  return null;
}

function noticeFor(attempt: Attempt, code: string): string | null {
  if ((code === "unauthorized" || code === "not_found") && attempt === "passkey") {
    return "signIn.passkeyNotRecognised";
  }
  if (code === "bad_request" && attempt === "passkey") return "signIn.passkeyFailed";
  return null;
}

/** What a refused attempt shows, and where. */
function refused(
  state: SignInState,
  attempt: Attempt,
  reason: SignInFailure,
  now: number,
): SignInState {
  const settled: SignInState = { ...state, pending: null, fieldError: null, notice: null };
  if ("passkey" in reason) return refusedPasskey(settled, reason);
  return refusedApiCode(settled, state, attempt, reason.code, reason.retryAfterSeconds, now);
}

function availableMode(state: SignInState, touchId: boolean): SignInMode {
  // Touch ID first when this Mac has it and a passkey of the owner's is bound to it;
  // otherwise password, or Continue when quick start left a local unlock secret.
  if (
    (state.mode === "password" || state.mode === "continue") &&
    !state.twoStep &&
    touchId &&
    state.passkeyHere
  ) {
    return "touchId";
  }
  if (state.localUnlock && !state.passkeyHere) return "continue";
  return state.mode;
}

function reduceMode(state: SignInState, mode: SignInMode): SignInState {
  if (state.pending !== null) return state;
  if (mode === "touchId" && state.touchId !== true) return state;
  return {
    ...state,
    mode,
    // Leaving the password asks for it again, so the code is asked for again too.
    twoStep: mode === "password" ? state.twoStep : false,
    fieldError: null,
    notice: state.notice?.tone === "info" ? state.notice : null,
  };
}

function clearLockIfDue(state: SignInState, now: number): SignInState {
  if (state.lock === null || now < state.lock.until) return state;
  return { ...state, lock: null };
}

const signInHandlers: {
  [K in SignInAction["type"]]: (
    state: SignInState,
    action: Extract<SignInAction, { type: K }>,
  ) => SignInState;
} = {
  available: (state, action) => ({
    ...state,
    touchId: action.touchId,
    mode: availableMode(state, action.touchId),
  }),
  mode: (state, action) => reduceMode(state, action.mode),
  start: (state, action) => ({
    ...state,
    pending: action.attempt,
    fieldError: null,
    notice: null,
  }),
  // The owner closed the Touch ID sheet: back to the Touch ID state, quietly.
  cancelled: (state) => ({ ...state, pending: null }),
  failed: (state, action) => refused(state, action.attempt, action.failure, action.now),
  edited: (state) => (state.fieldError === null ? state : { ...state, fieldError: null }),
  tick: (state, action) => clearLockIfDue(state, action.now),
};

export function signInReducer(state: SignInState, action: SignInAction): SignInState {
  const handle = signInHandlers[action.type] as (
    state: SignInState,
    action: SignInAction,
  ) => SignInState;
  return handle(state, action);
}

// ---------------------------------------------------------------------------------------------
// The screen
// ---------------------------------------------------------------------------------------------

/**
 * S12 Sign in (returning), Figma 54:22689: Touch ID (Waiting, Locked), Password (Wrong
 * password) and Recovery code, on the pure brand window with no card. The page runs the passkey
 * ceremony itself (WebAuthn needs the focused document); tokens stay in the main process.
 */
export function SignIn({
  reason,
  ownerName,
  passkeyHere,
  localUnlock = false,
  host,
}: Readonly<{
  reason: "expired" | "locked" | null;
  /** The owner's preferred name from the last sign-in on this Mac, if any. */
  ownerName: string | null;
  /** Whether the owner has a passkey bound to this device (Touch ID leads only then). */
  passkeyHere: boolean;
  /**
   * Quick start left a Keychain-held unlock secret: Continue instead of a password field.
   */
  localUnlock?: boolean;
  /** The server's host on a server connection; null when Diwan runs on this Mac. */
  host: string | null;
}>): React.JSX.Element {
  const { t } = useT();
  const [state, dispatch] = useReducer(signInReducer, null, () =>
    initialSignInState(reason, passkeyHere, localUnlock),
  );
  const [password, setPassword] = useState("");
  const [twoStepCode, setTwoStepCode] = useState("");
  const [code, setCode] = useState("");
  const [revealed, setRevealed] = useState(false);
  const fieldRef = useRef<HTMLInputElement>(null);
  const buttonsRef = useRef<HTMLDivElement>(null);
  const movedByOwner = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void platformAuthenticatorAvailable().then((touchId) => {
      if (!cancelled) dispatch({ type: "available", touchId });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // The lock ends by itself: the buttons come back once the server's time has passed.
  useEffect(() => {
    if (state.lock === null) return;
    const timer = setTimeout(
      () => {
        dispatch({ type: "tick", now: Date.now() });
      },
      Math.max(0, state.lock.until - Date.now()) + 50,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [state.lock]);

  // Moving between states puts the focus on the next action (the fields focus themselves).
  useEffect(() => {
    if (movedByOwner.current && state.mode === "touchId") {
      buttonsRef.current?.querySelector("button")?.focus();
    }
  }, [state.mode]);

  // A wrong password or code stays in the field, selected, so typing replaces it.
  useEffect(() => {
    if (state.fieldError !== null) fieldRef.current?.select();
  }, [state.fieldError]);

  const setMode = useCallback((mode: SignInMode) => {
    movedByOwner.current = true;
    setRevealed(false);
    dispatch({ type: "mode", mode });
  }, []);

  const locked = state.lock !== null;
  const busy = state.pending !== null;

  const signInWithTouchId = async () => {
    if (busy) return;
    dispatch({ type: "start", attempt: "passkey" });
    await runPasskeySignIn(dispatch);
  };

  const continueLocal = async () => {
    if (busy) return;
    dispatch({ type: "start", attempt: "continue" });
    const outcome = await desktop.session.continueLocalUnlock().catch((error: unknown) => {
      console.error("local unlock failed", error);
      return { ok: false as const, code: "internal" as const, retryAfterSeconds: null };
    });
    if (!outcome.ok) {
      dispatch({ type: "failed", attempt: "continue", failure: outcome, now: Date.now() });
    }
    // Signed in: keep Continue loading until this screen is replaced. Clearing it first
    // paints the same Continue page again before Home.
  };

  const submit = async (event: SyntheticEvent, attempt: "password" | "recovery") => {
    event.preventDefault();
    const value = attempt === "password" ? password : code.trim();
    const second = state.twoStep ? twoStepCode.replace(/\s/gu, "") : null;
    if (value === "" || second === "" || busy || locked) return;
    dispatch({ type: "start", attempt });
    const outcome = await (
      attempt === "password"
        ? desktop.session.signInWithPassword(value, second)
        : desktop.session.signInWithRecoveryCode(value)
    ).catch((error: unknown) => {
      console.error("sign-in failed", error);
      return { ok: false as const, code: "internal" as const, retryAfterSeconds: null };
    });
    if (!outcome.ok) dispatch({ type: "failed", attempt, failure: outcome, now: Date.now() });
    // Signed in: keep the button loading until this screen is replaced.
  };

  const screen = useRef<HTMLDivElement>(null);
  useEscapeSignIn(screen, busy, state.mode, state.touchId, state.localUnlock, setMode);

  return (
    <div className="dw-sign-in-screen" ref={screen}>
      <BrandWindow
        toolbar={<CornerLanguage className="dw-flow__toolbar" />}
        footer={t("firstRun.chrome.footer")}
      >
        <div className="dw-sign-in-screen__stack">
          <BrandLogo className="dw-sign-in-screen__logo" />
          <SignInHeading ownerName={ownerName} host={host} />
          <SignInStatus state={state} />
          <SignInActions
            state={state}
            busy={busy}
            locked={locked}
            password={password}
            twoStepCode={twoStepCode}
            code={code}
            revealed={revealed}
            fieldRef={fieldRef}
            buttonsRef={buttonsRef}
            setPassword={setPassword}
            setTwoStepCode={setTwoStepCode}
            setCode={setCode}
            setRevealed={setRevealed}
            setMode={setMode}
            dispatch={dispatch}
            onTouchId={() => void signInWithTouchId()}
            onContinue={() => void continueLocal()}
            onSubmit={submit}
          />
        </div>
      </BrandWindow>
    </div>
  );
}

/** Where Esc goes from `mode`, or null when it does nothing (busy, or nowhere to go back to). */
export function escapeMode(
  mode: SignInMode,
  touchId: boolean | null,
  busy: boolean,
  key: string,
  localUnlock = false,
): SignInMode | null {
  if (key !== "Escape" || busy) return null;
  if (mode === "recovery") {
    if (touchId === true) return "touchId";
    return localUnlock ? "continue" : "password";
  }
  if ((mode === "password" || mode === "continue") && touchId === true) return "touchId";
  return null;
}

async function runPasskeySignIn(dispatch: React.Dispatch<SignInAction>): Promise<void> {
  const failed = (reason: SignInFailure) => {
    dispatch({ type: "failed", attempt: "passkey", failure: reason, now: Date.now() });
  };
  // A bridge call that throws (the main process refused or went away) ends the attempt.
  const internal = { code: "internal" as const, retryAfterSeconds: null };
  const options = await desktop.session.passkeySignInOptions().catch((error: unknown) => {
    console.error("passkey sign-in options failed", error);
    return { ok: false as const, ...internal, issues: [] };
  });
  if (!options.ok) {
    failed(options);
    return;
  }
  const assertion = await getPasskey(options.options);
  if (!assertion.ok) {
    if (assertion.failure === "cancelled") dispatch({ type: "cancelled" });
    else failed({ passkey: assertion.failure === "exists" ? "failed" : assertion.failure });
    return;
  }
  // Signed in: the app leaves this screen when the session changes.
  const outcome = await desktop.session
    .signInWithPasskey(assertion.value)
    .catch((error: unknown) => {
      console.error("passkey sign-in failed", error);
      return { ok: false as const, ...internal };
    });
  if (!outcome.ok) failed(outcome);
}

function SignInHeading({
  ownerName,
  host,
}: Readonly<{ ownerName: string | null; host: string | null }>): React.JSX.Element {
  const { t } = useT();
  const title =
    ownerName === null || ownerName === ""
      ? t("signIn.title")
      : t("signIn.titleNamed", { name: ownerName });
  return (
    <>
      <h1 className="dw-title-xl dw-sign-in-screen__title">{title}</h1>
      <p className="dw-sign-in-screen__where">
        {host === null ? (
          <>
            <Icon name="Laptop" size={14} />
            <span>{t("signIn.thisMac")}</span>
          </>
        ) : (
          <>
            <Icon name="Server" size={14} />
            <bdi className="dw-sign-in-screen__host" dir="ltr">
              {host}
            </bdi>
          </>
        )}
      </p>
    </>
  );
}

function SignInStatus({ state }: Readonly<{ state: SignInState }>): React.JSX.Element {
  const { t } = useT();
  return (
    <div className="dw-sign-in-screen__status" aria-live="polite">
      {state.lock !== null && (
        <InlineAlert
          className="dw-sign-in-screen__alert"
          tone="Error"
          title={t("signIn.lockedTitle")}
          body={t("signIn.lockedBody", { minutes: state.lock.minutes })}
        />
      )}
      {state.notice !== null && (
        <p
          className="dw-sign-in-screen__notice"
          data-tone={state.notice.tone}
          role={state.notice.tone === "error" ? "alert" : undefined}
        >
          {t(state.notice.key, state.notice.values)}
        </p>
      )}
    </div>
  );
}

function useEscapeSignIn(
  screen: RefObject<HTMLDivElement | null>,
  busy: boolean,
  mode: SignInMode,
  touchId: boolean | null,
  localUnlock: boolean,
  setMode: (mode: SignInMode) => void,
): void {
  // Esc goes back: from the recovery code, and from the password to Touch ID. Only keys from
  // inside this screen count (they bubble up to it), never Esc pressed elsewhere in the window.
  useEffect(() => {
    const element = screen.current;
    if (element === null) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      const next = escapeMode(mode, touchId, busy, event.key, localUnlock);
      if (next !== null) setMode(next);
    };
    element.addEventListener("keydown", onKey);
    return () => {
      element.removeEventListener("keydown", onKey);
    };
  }, [screen, busy, mode, touchId, localUnlock, setMode]);
}

type SignInActionsProps = Readonly<{
  state: SignInState;
  busy: boolean;
  locked: boolean;
  password: string;
  twoStepCode: string;
  code: string;
  revealed: boolean;
  fieldRef: React.RefObject<HTMLInputElement | null>;
  buttonsRef: React.RefObject<HTMLDivElement | null>;
  setPassword: (value: string) => void;
  setTwoStepCode: (value: string) => void;
  setCode: (value: string) => void;
  setRevealed: React.Dispatch<React.SetStateAction<boolean>>;
  setMode: (mode: SignInMode) => void;
  dispatch: React.Dispatch<SignInAction>;
  onTouchId: () => void;
  onContinue: () => void;
  onSubmit: (event: SyntheticEvent, attempt: "password" | "recovery") => Promise<void>;
}>;

function SignInActions(props: SignInActionsProps): React.JSX.Element | null {
  // No passkey on this Mac: lead with the password / Continue without waiting for the UVPA check
  // (U9). Only wait when Touch ID might lead (passkeyHere and still probing).
  if (props.state.touchId === null && props.state.passkeyHere) return null;
  if (props.state.mode === "touchId") return <SignInTouchIdActions {...props} />;
  if (props.state.mode === "continue") return <SignInContinueActions {...props} />;
  if (props.state.mode === "password") return <SignInPasswordForm {...props} />;
  return <SignInRecoveryForm {...props} />;
}

function recoveryLinkOf(
  busy: boolean,
  setMode: (mode: SignInMode) => void,
  t: (key: string) => string,
): React.JSX.Element {
  return (
    <CapsuleButton
      variant="Plain"
      size="MD"
      disabled={busy}
      onClick={() => {
        setMode("recovery");
      }}
    >
      {t("signIn.recoveryLink")}
    </CapsuleButton>
  );
}

function SignInTouchIdActions({
  state,
  busy,
  locked,
  buttonsRef,
  setMode,
  onTouchId,
  onContinue,
}: SignInActionsProps): React.JSX.Element {
  const { t } = useT();
  return (
    <div className="dw-sign-in-screen__actions">
      <div className="dw-sign-in-screen__buttons" ref={buttonsRef}>
        {/* Enabled while locked: passkey sign-in is not locked (docs/03 §2.1). */}
        <CapsuleButton
          variant="Prominent"
          size="LG"
          icon="Fingerprint"
          loading={state.pending === "passkey"}
          loadingLabel={t("signIn.touchIdWaiting")}
          disabled={busy && state.pending !== "passkey"}
          onClick={onTouchId}
        >
          {t("signIn.touchId")}
        </CapsuleButton>
        {state.localUnlock ? (
          <CapsuleButton
            variant="Glass"
            size="LG"
            loading={state.pending === "continue"}
            disabled={busy || locked}
            onClick={onContinue}
          >
            {t("signIn.continue")}
          </CapsuleButton>
        ) : (
          <CapsuleButton
            variant="Glass"
            size="LG"
            disabled={busy || locked}
            onClick={() => {
              setMode("password");
            }}
          >
            {t("signIn.usePassword")}
          </CapsuleButton>
        )}
      </div>
      {!state.localUnlock && recoveryLinkOf(busy, setMode, t)}
    </div>
  );
}

function SignInContinueActions({
  state,
  busy,
  locked,
  buttonsRef,
  onContinue,
}: SignInActionsProps): React.JSX.Element {
  const { t } = useT();
  return (
    <div className="dw-sign-in-screen__actions">
      <div className="dw-sign-in-screen__buttons" ref={buttonsRef}>
        <CapsuleButton
          variant="Prominent"
          size="LG"
          loading={state.pending === "continue"}
          disabled={busy || locked}
          onClick={onContinue}
        >
          {t("signIn.continue")}
        </CapsuleButton>
      </div>
    </div>
  );
}

function SignInPasswordForm({
  state,
  busy,
  locked,
  password,
  twoStepCode,
  revealed,
  fieldRef,
  setPassword,
  setTwoStepCode,
  setRevealed,
  setMode,
  dispatch,
  onSubmit,
}: SignInActionsProps): React.JSX.Element {
  const { t } = useT();
  return (
    <form
      className="dw-sign-in-screen__actions"
      onSubmit={(event) => void onSubmit(event, "password")}
    >
      <TextField
        ref={state.twoStep ? undefined : fieldRef}
        className="dw-sign-in-screen__field"
        label={t("signIn.password")}
        type={revealed ? "text" : "password"}
        autoComplete="current-password"
        autoFocus
        spellCheck={false}
        value={password}
        error={state.fieldError === null || state.twoStep ? undefined : t(state.fieldError)}
        trailing={
          <button
            type="button"
            className="dw-sign-in-screen__reveal"
            // A title, not an aria-label, so the field stays the only thing labelled “Password”.
            title={t("signIn.showPassword")}
            aria-pressed={revealed}
            onClick={() => {
              setRevealed((shown) => !shown);
            }}
          >
            <Icon name="Eye" size={16} />
          </button>
        }
        onChange={(event) => {
          setPassword(event.target.value);
          dispatch({ type: "edited" });
        }}
      />
      {state.twoStep && (
        <TextField
          ref={fieldRef}
          className="dw-sign-in-screen__field"
          label={t("glossary.twoStepCode")}
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          autoFocus
          spellCheck={false}
          value={twoStepCode}
          helper={t("validation.twoStepCode")}
          error={state.fieldError === null ? undefined : t(state.fieldError)}
          onChange={(event) => {
            setTwoStepCode(event.target.value);
            dispatch({ type: "edited" });
          }}
        />
      )}
      <div className="dw-sign-in-screen__buttons">
        <CapsuleButton
          type="submit"
          variant="Prominent"
          size="LG"
          shortcut="↵"
          loading={state.pending === "password"}
          disabled={locked || (busy && state.pending !== "password")}
        >
          {t("signIn.submit")}
        </CapsuleButton>
        {state.touchId && (
          <CapsuleButton
            variant="Glass"
            size="LG"
            icon="Fingerprint"
            disabled={busy}
            onClick={() => {
              setMode("touchId");
            }}
          >
            {t("signIn.useTouchIdInstead")}
          </CapsuleButton>
        )}
      </div>
      {recoveryLinkOf(busy, setMode, t)}
    </form>
  );
}

function SignInRecoveryForm({
  state,
  busy,
  locked,
  code,
  fieldRef,
  setCode,
  setMode,
  dispatch,
  onSubmit,
}: SignInActionsProps): React.JSX.Element {
  const { t } = useT();
  return (
    <form
      className="dw-sign-in-screen__actions"
      onSubmit={(event) => void onSubmit(event, "recovery")}
    >
      <TextField
        ref={fieldRef}
        className="dw-sign-in-screen__field"
        label={t("signIn.recoveryCode")}
        dir="ltr"
        autoComplete="off"
        autoCapitalize="characters"
        autoFocus
        spellCheck={false}
        value={code}
        helper={t("signIn.recoveryHelper")}
        error={state.fieldError === null ? undefined : t(state.fieldError)}
        onChange={(event) => {
          setCode(event.target.value);
          dispatch({ type: "edited" });
        }}
      />
      <div className="dw-sign-in-screen__buttons">
        <CapsuleButton
          type="submit"
          variant="Prominent"
          size="LG"
          shortcut="↵"
          loading={state.pending === "recovery"}
          disabled={locked || (busy && state.pending !== "recovery")}
        >
          {t("signIn.useCode")}
        </CapsuleButton>
        <CapsuleButton
          variant="Glass"
          size="LG"
          disabled={busy}
          onClick={() => {
            setMode(state.touchId ? "touchId" : "password");
          }}
        >
          {t(state.touchId ? "signIn.backToTouchId" : "signIn.backToPassword")}
        </CapsuleButton>
      </div>
    </form>
  );
}

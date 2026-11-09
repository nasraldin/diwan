import { CapsuleButton, Icon, InlineAlert, LanguageSwitch, LogoSymbol, TextField } from "@diwan/ui";
import {
  type KeyboardEvent,
  type SyntheticEvent,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";

import type { ControlPlaneStatus } from "../main/api.js";
import logo from "./assets/logo-symbol-96.svg";
import { desktop } from "./bridge.js";
import { BrandAurora, BrandWindow } from "./first-run/chrome.js";
import { useT } from "./i18n.js";
import { Aurora } from "./shell/app-shell.js";
import "./sign-in.css";
import { type PasskeyFailure, getPasskey, platformAuthenticatorAvailable } from "./webauthn.js";

/** The language switch in the top end corner of the brand screens (S12). */
function CornerLanguage({ className }: { className: string }): React.JSX.Element {
  const { t, locale, setLocale } = useT();
  return (
    <div className={className}>
      <LanguageSwitch
        value={locale}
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
}: {
  /** i18n key of what is wrong. */
  message: string;
  onRetry: () => void;
  /** Only while signed out on a server. */
  onChangeServer: (() => void) | null;
}): React.JSX.Element {
  const { t } = useT();
  return (
    <div className="dw-centre">
      <Aurora />
      <CornerLanguage className="dw-centre__toolbar" />
      <div className="dw-sign-in" role="alert">
        <img className="dw-sign-in__logo" src={logo} alt="" />
        <p className="dw-form-error">{t(message)}</p>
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
}: {
  status: ControlPlaneStatus | null;
}): React.JSX.Element {
  const { t } = useT();
  const failed = status?.phase === "failed";
  return (
    <div className="dw-centre">
      <Aurora />
      <CornerLanguage className="dw-centre__toolbar" />
      <div className="dw-sign-in" role="status" aria-live="polite">
        <img className="dw-sign-in__logo" src={logo} alt="" />
        <p className="dw-subtitle">{t(`controlPlane.phase.${status?.phase ?? "starting"}`)}</p>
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

/** Figma states Touch ID (with Waiting and Locked), Password (Wrong password), Recovery code. */
export type SignInMode = "touchId" | "password" | "recovery";
export type Attempt = "passkey" | "password" | "recovery";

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
): SignInState {
  return {
    touchId: null,
    passkeyHere,
    mode: "password",
    twoStep: false,
    pending: null,
    fieldError: null,
    notice:
      reason === "locked"
        ? { key: "error.session_locked", tone: "info" }
        : reason === "expired"
          ? { key: "error.unauthorized", tone: "info" }
          : null,
    lock: null,
  };
}

const failure = (key: string): Notice => ({ key, tone: "error" });

/** What a refused attempt shows, and where. */
function refused(
  state: SignInState,
  attempt: Attempt,
  reason: SignInFailure,
  now: number,
): SignInState {
  const settled: SignInState = { ...state, pending: null, fieldError: null, notice: null };
  if ("passkey" in reason) {
    // No platform authenticator after all (Touch ID turned off): offer the password only.
    if (reason.passkey === "unavailable") {
      return {
        ...settled,
        touchId: false,
        mode: "password",
        notice: failure("signIn.passkeyFailed"),
      };
    }
    return { ...settled, notice: failure("signIn.passkeyFailed") };
  }
  const { code, retryAfterSeconds } = reason;
  if (code === "too_many_attempts" && retryAfterSeconds !== null && retryAfterSeconds > 0) {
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
  if (code === "no_passkey") {
    // The account has no passkey, so Touch ID cannot sign in: stop offering it.
    return {
      ...settled,
      touchId: false,
      passkeyHere: false,
      mode: "password",
      notice: failure("error.no_passkey"),
    };
  }
  if (code === "totp_required" && attempt === "password") {
    // The password was right; this new device also needs the two-step code.
    // The code field appears under it, focused, with its helper saying where the code comes from.
    return { ...settled, mode: "password", twoStep: true };
  }
  if (code === "unauthorized" && attempt === "password") {
    // With the code asked for, the password was already accepted: the code is what is wrong.
    return {
      ...settled,
      fieldError: state.twoStep ? "validation.twoStepCodeWrong" : "signIn.wrongPassword",
    };
  }
  if (code === "unauthorized" && attempt === "recovery") {
    return { ...settled, fieldError: "signIn.wrongRecoveryCode" };
  }
  if (code === "bad_request" && attempt === "recovery") {
    return { ...settled, fieldError: "validation.recoveryCode" };
  }
  if ((code === "unauthorized" || code === "not_found") && attempt === "passkey") {
    return { ...settled, notice: failure("signIn.passkeyNotRecognised") };
  }
  if (code === "bad_request" && attempt === "passkey") {
    return { ...settled, notice: failure("signIn.passkeyFailed") };
  }
  return { ...settled, notice: failure(`error.${code}`) };
}

export function signInReducer(state: SignInState, action: SignInAction): SignInState {
  switch (action.type) {
    case "available":
      // Touch ID first when this Mac has it and a passkey of the owner's is bound to it;
      // otherwise straight to the password.
      return {
        ...state,
        touchId: action.touchId,
        mode:
          state.mode === "password" && !state.twoStep && action.touchId && state.passkeyHere
            ? "touchId"
            : state.mode,
      };
    case "mode":
      if (state.pending !== null) return state;
      if (action.mode === "touchId" && state.touchId !== true) return state;
      return {
        ...state,
        mode: action.mode,
        // Leaving the password asks for it again, so the code is asked for again too.
        twoStep: action.mode === "password" ? state.twoStep : false,
        fieldError: null,
        notice: state.notice?.tone === "info" ? state.notice : null,
      };
    case "start":
      return { ...state, pending: action.attempt, fieldError: null, notice: null };
    case "cancelled":
      // The owner closed the Touch ID sheet: back to the Touch ID state, quietly.
      return { ...state, pending: null };
    case "failed":
      return refused(state, action.attempt, action.failure, action.now);
    case "edited":
      return state.fieldError === null ? state : { ...state, fieldError: null };
    case "tick":
      return state.lock !== null && action.now >= state.lock.until
        ? { ...state, lock: null }
        : state;
  }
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
  host,
}: {
  reason: "expired" | "locked" | null;
  /** The owner's preferred name from the last sign-in on this Mac, if any. */
  ownerName: string | null;
  /** Whether the owner has a passkey bound to this device (Touch ID leads only then). */
  passkeyHere: boolean;
  /** The server's host on a server connection; null when Diwan runs on this Mac. */
  host: string | null;
}): React.JSX.Element {
  const { t } = useT();
  const [state, dispatch] = useReducer(signInReducer, null, () =>
    initialSignInState(reason, passkeyHere),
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

  const setMode = (mode: SignInMode) => {
    movedByOwner.current = true;
    setRevealed(false);
    dispatch({ type: "mode", mode });
  };

  const locked = state.lock !== null;
  const busy = state.pending !== null;

  const signInWithTouchId = async () => {
    if (busy) return;
    dispatch({ type: "start", attempt: "passkey" });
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
  };

  // Esc goes back: from the recovery code, and from the password to Touch ID.
  const back = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || busy) return;
    if (state.mode === "recovery") setMode(state.touchId === true ? "touchId" : "password");
    else if (state.mode === "password" && state.touchId === true) setMode("touchId");
  };

  const recoveryLink = (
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

  // Checking for Touch ID takes a moment; there is nothing to choose until then.
  let actions: React.JSX.Element | null = null;
  if (state.touchId !== null && state.mode === "touchId") {
    actions = (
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
            onClick={() => void signInWithTouchId()}
          >
            {t("signIn.touchId")}
          </CapsuleButton>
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
        </div>
        {recoveryLink}
      </div>
    );
  } else if (state.touchId !== null && state.mode === "password") {
    actions = (
      <form
        className="dw-sign-in-screen__actions"
        onSubmit={(event) => void submit(event, "password")}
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
        {recoveryLink}
      </form>
    );
  } else if (state.touchId !== null) {
    actions = (
      <form
        className="dw-sign-in-screen__actions"
        onSubmit={(event) => void submit(event, "recovery")}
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

  return (
    <div className="dw-sign-in-screen" onKeyDown={back}>
      <BrandWindow
        toolbar={<CornerLanguage className="dw-flow__toolbar" />}
        footer={t("firstRun.chrome.footer")}
      >
        {/* Dark mode only: a second, fainter aurora brings the assets' 0.16 up to Figma's 0.22. */}
        <div className="dw-sign-in-screen__aurora-boost">
          <BrandAurora />
        </div>
        <div className="dw-sign-in-screen__stack">
          <LogoSymbol variant="Color" size={96} className="dw-sign-in-screen__logo" />
          <h1 className="dw-title-xl dw-sign-in-screen__title">
            {ownerName === null || ownerName === ""
              ? t("signIn.title")
              : t("signIn.titleNamed", { name: ownerName })}
          </h1>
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
          {actions}
        </div>
      </BrandWindow>
    </div>
  );
}

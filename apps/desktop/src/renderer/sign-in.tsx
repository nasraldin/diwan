import { CapsuleButton, LanguageSwitch, TextField } from "@diwan/ui";
import { type SyntheticEvent, useState } from "react";

import type { ControlPlaneStatus } from "../main/api.js";
import logo from "./assets/logo-symbol-96.svg";
import { desktop } from "./bridge.js";
import { useT } from "./i18n.js";
import { Aurora } from "./shell/app-shell.js";

/** The language switch in the top end corner of the brand screens (S12). */
function CornerLanguage(): React.JSX.Element {
  const { t, locale, setLocale } = useT();
  return (
    <div className="dw-centre__toolbar">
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
      <CornerLanguage />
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
            <CapsuleButton type="submit" variant="Prominent" size="Large">
              {t("controlPlane.action.retry")}
            </CapsuleButton>
          </form>
        )}
      </div>
    </div>
  );
}

/**
 * S12 Sign in · Password (and Wrong password, Locked): signs this Mac in with the owner's
 * password. Touch ID, recovery codes and creating the owner are DIW-111.
 */
export function SignIn({ reason }: { reason: "expired" | "locked" | null }): React.JSX.Element {
  const { t } = useT();
  const [password, setPassword] = useState("");
  // The message key, not its text, so the error follows a live language switch.
  const [error, setError] = useState<string | null>(
    reason === "locked"
      ? "error.session_locked"
      : reason === "expired"
        ? "error.unauthorized"
        : null,
  );
  const [busy, setBusy] = useState(false);
  const submit = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (password === "" || busy) return;
    setBusy(true);
    const outcome = await desktop.session.signInWithPassword(password);
    setBusy(false);
    if (outcome.ok) return;
    setPassword("");
    setError(outcome.code === "unauthorized" ? "signIn.wrongPassword" : `error.${outcome.code}`);
  };
  return (
    <div className="dw-centre">
      <Aurora />
      <CornerLanguage />
      <div className="dw-sign-in">
        <img className="dw-sign-in__logo" src={logo} alt="" />
        <h1 className="dw-title-xl">{t("signIn.title")}</h1>
        <form onSubmit={(event) => void submit(event)}>
          <TextField
            label={t("signIn.password")}
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            error={error === null ? undefined : t(error)}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
          />
          <CapsuleButton
            type="submit"
            variant="Prominent"
            size="Large"
            shortcut="↵"
            disabled={busy}
          >
            {t("signIn.submit")}
          </CapsuleButton>
        </form>
      </div>
    </div>
  );
}

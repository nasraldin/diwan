import { RUNNER_ENROLLMENT_MINUTES, type Runner, type RunnerEnrollment } from "@diwan/contracts";
import { Icon, InlineAlert, ModalShell } from "@diwan/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { api, problemKey } from "../api.js";
import { desktop } from "../bridge.js";
import { useT } from "../i18n.js";
import { countdown, enrollCommand } from "./overview-setup.js";

function CopyButton({ text, label }: Readonly<{ text: string; label: string }>) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
    }, 2000);
    return () => {
      clearTimeout(timer);
    };
  }, [copied]);
  return (
    <button
      type="button"
      className="dw-add-machine__copy"
      onClick={() => {
        void desktop.dialog.copyText(text).then(setCopied);
      }}
    >
      <Icon name={copied ? "Check" : "Copy"} size={13} />
      {copied ? t("firstRun.codes.copied") : label}
    </button>
  );
}

/**
 * S14 C2 · Add a machine: a one-time code from the node, the command that uses it, how long it
 * is good for, and the wait until the new machine shows up in `runners`.
 */
export function AddMachineDialog({
  open,
  onClose,
  serverUrl,
  runners,
}: Readonly<{
  open: boolean;
  onClose: () => void;
  serverUrl: string;
  runners: readonly Runner[];
}>): React.JSX.Element {
  const { t } = useT();
  const [enrollment, setEnrollment] = useState<RunnerEnrollment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const known = useRef<ReadonlySet<string>>(new Set());
  const latestRunners = useRef(runners);
  latestRunners.current = runners;

  const create = useCallback(() => {
    setError(null);
    setEnrollment(null);
    known.current = new Set(latestRunners.current.map((runner) => runner.id));
    api.createRunnerEnrollment().then(
      (created) => {
        setEnrollment(created);
        setNow(Date.now());
      },
      (err: unknown) => {
        setError(problemKey(err));
      },
    );
  }, []);

  useEffect(() => {
    if (open) create();
  }, [open, create]);

  const registered =
    enrollment === null ? null : (runners.find((runner) => !known.current.has(runner.id)) ?? null);
  const joined = registered?.state === "online" ? registered : null;
  const msLeft = enrollment === null ? 0 : Date.parse(enrollment.expiresAt) - now;
  const expired = enrollment !== null && registered === null && msLeft <= 0;
  const waiting = enrollment !== null && !expired && joined === null;

  useEffect(() => {
    if (!open || enrollment === null || registered !== null || expired) return;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [open, enrollment, registered, expired]);

  const command = enrollment === null ? "" : enrollCommand(serverUrl, enrollment.token);

  return (
    <ModalShell
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="568"
      eyebrow={t("setup.addMachine.eyebrow")}
      title={t("machines.addMachine")}
      subtitle={t("setup.addMachine.body")}
      closeLabel={t("common.close")}
      secondaryAction={{
        label: t(joined === null ? "common.close" : "common.done"),
        onClick: onClose,
      }}
    >
      <div className="dw-add-machine">
        {error !== null && (
          <InlineAlert
            tone="Error"
            title={t(error)}
            primary={{ label: t("controlPlane.action.retry"), onClick: create }}
          />
        )}
        {enrollment !== null && !expired && registered === null && (
          <>
            <div className="dw-add-machine__command">
              <code className="dw-mono dw-ltr" dir="ltr">
                {command}
              </code>
              <CopyButton text={command} label={t("setup.addMachine.copy")} />
            </div>
            <div className="dw-add-machine__code" aria-label={t("setup.addMachine.code")}>
              <Icon name="Key" size={14} />
              <code className="dw-mono dw-ltr" dir="ltr">
                {enrollment.token}
              </code>
              <span className="dw-add-machine__timer">
                <Icon name="Clock" size={12} />
                <span
                  className="dw-ltr"
                  title={t("setup.addMachine.expiresIn", { time: countdown(msLeft) })}
                >
                  {countdown(msLeft)}
                </span>
              </span>
              <CopyButton text={enrollment.token} label={t("setup.addMachine.copy")} />
            </div>
          </>
        )}
        {waiting && (
          <output className="dw-add-machine__status">
            <Icon name="Retry" size={13} className="dw-add-machine__spin" />
            {t("setup.addMachine.waiting")}
          </output>
        )}
        {expired && (
          <InlineAlert
            tone="Warning"
            title={t("setup.addMachine.expiredTitle")}
            body={t("setup.addMachine.expiredBody", { minutes: RUNNER_ENROLLMENT_MINUTES })}
            primary={{ label: t("setup.addMachine.newCode"), onClick: create }}
          />
        )}
        {joined !== null && (
          <output className="dw-add-machine__status" data-tone="done">
            <Icon name="Check" size={13} />
            {t("setup.addMachine.connected", { name: joined.name })}
          </output>
        )}
      </div>
    </ModalShell>
  );
}

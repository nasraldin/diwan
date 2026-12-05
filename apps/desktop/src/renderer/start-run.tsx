import type { ProviderAccount, Runner } from "@diwan/contracts";
import { CapsuleButton, Dialog, TextField } from "@diwan/ui";
import { type SyntheticEvent, useEffect, useId, useState } from "react";

import { api, problemKey } from "./api.js";
import { desktop } from "./bridge.js";
import { useT } from "./i18n.js";
import { agentOfProvider } from "./present.js";
import { navigate } from "./route.js";

export interface StartRunDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  runners: readonly Runner[];
}

/**
 * Start a run on a local folder: a machine, an agent signed in there, a git folder on it, and
 * what to do. The agent works in a sandbox on its own branch; the folder is never changed.
 */
export function StartRunDialog({
  open,
  onOpenChange,
  runners,
}: Readonly<StartRunDialogProps>): React.JSX.Element {
  const { t } = useT();
  const ids = { machine: useId(), agent: useId(), prompt: useId() };
  const online = runners.filter((runner) => runner.state === "online");
  const [local, setLocal] = useState(false);
  const [accounts, setAccounts] = useState<ProviderAccount[]>([]);
  const [runnerId, setRunnerId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [folder, setFolder] = useState("");
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  // A message key, translated when shown, so it follows a live language switch.
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void desktop.connection.get().then(
      (state) => {
        if (active) setLocal(state.kind === "this_mac");
      },
      () => {
        if (active) setLocal(false);
      },
    );
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void api.listProviderAccounts().then(
      (rows) => {
        if (active) setAccounts(rows);
      },
      () => {
        if (active) setAccounts([]);
      },
    );
    return () => {
      active = false;
    };
  }, [open, runners]);
  const machine = online.find((runner) => runner.id === runnerId) ?? online[0];
  const agents = accounts.filter(
    (account) =>
      account.kind === "localCli" && account.runnerId === machine?.id && account.state === "active",
  );
  const agent = agents.find((account) => account.id === accountId) ?? agents[0];

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (machine === undefined || agent === undefined || busy) return;
    setBusy(true);
    setError(null);
    try {
      const run = await api.startRun({
        runnerId: machine.id,
        providerAccountId: agent.id,
        folder: folder.trim(),
        title: title.trim(),
        prompt: prompt.trim(),
      });
      onOpenChange(false);
      setTitle("");
      setPrompt("");
      navigate({ page: "run", runId: run.id });
    } catch (error_) {
      setError(problemKey(error_));
    } finally {
      setBusy(false);
    }
  };
  const ready =
    machine !== undefined &&
    agent !== undefined &&
    folder.trim() !== "" &&
    title.trim() !== "" &&
    prompt.trim() !== "";
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      className="dw-start-dialog"
      icon="Play"
      title={t("start.title")}
      body={t("start.body")}
      actions={
        <>
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("start.cancel")}
          </CapsuleButton>
          <CapsuleButton
            variant="Prominent"
            type="submit"
            form="start-run"
            disabled={!ready || busy}
          >
            {t("start.submit")}
          </CapsuleButton>
        </>
      }
    >
      <form id="start-run" className="dw-start-form" onSubmit={(event) => void submit(event)}>
        <div className="dw-field">
          <label className="dw-field__label" htmlFor={ids.machine}>
            {t("start.machine")}
          </label>
          <select
            id={ids.machine}
            className="dw-select"
            value={machine?.id ?? ""}
            onChange={(event) => {
              setRunnerId(event.target.value);
              setAccountId("");
            }}
          >
            {online.map((runner) => (
              <option key={runner.id} value={runner.id}>
                {runner.name}
              </option>
            ))}
          </select>
        </div>
        <div className="dw-field">
          <label className="dw-field__label" htmlFor={ids.agent}>
            {t("start.agent")}
          </label>
          <select
            id={ids.agent}
            className="dw-select"
            value={agent?.id ?? ""}
            onChange={(event) => {
              setAccountId(event.target.value);
            }}
          >
            {agents.map((account) => (
              <option key={account.id} value={account.id}>
                {agentOfProvider(account.provider).name}
              </option>
            ))}
          </select>
        </div>
        {local && (
          <CapsuleButton
            type="button"
            variant="Glass"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setError(null);
              void desktop.controlPlane
                .enableRunner()
                .then((ok) => {
                  if (!ok) setError("start.machineSetupFailed");
                })
                .catch(() => {
                  setError("start.machineSetupFailed");
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          >
            {t("start.enableMachine")}
          </CapsuleButton>
        )}
        {online.length === 0 && <p className="dw-form-error">{t("start.noMachines")}</p>}
        {online.length > 0 && agents.length === 0 && (
          <p className="dw-form-error">{t("start.noAgents")}</p>
        )}
        <div className="dw-start-form__folder">
          <TextField
            label={t("start.folder")}
            dir="ltr"
            value={folder}
            onChange={(event) => {
              setFolder(event.target.value);
            }}
          />
          <CapsuleButton
            variant="Glass"
            icon="Folder"
            onClick={() => {
              void desktop.dialog.chooseFolder().then((picked) => {
                if (picked !== null) setFolder(picked);
              });
            }}
          >
            {t("start.chooseFolder")}
          </CapsuleButton>
        </div>
        <TextField
          label={t("start.taskTitle")}
          dir="auto"
          value={title}
          maxLength={200}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
        <div className="dw-field">
          <label className="dw-field__label" htmlFor={ids.prompt}>
            {t("start.prompt")}
          </label>
          <textarea
            id={ids.prompt}
            className="dw-textarea"
            dir="auto"
            value={prompt}
            maxLength={20_000}
            onChange={(event) => {
              setPrompt(event.target.value);
            }}
          />
        </div>
        {error !== null && (
          <p className="dw-form-error" role="alert">
            {t(error)}
          </p>
        )}
      </form>
    </Dialog>
  );
}

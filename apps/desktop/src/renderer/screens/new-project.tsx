import {
  CapsuleButton,
  ChoiceCard,
  ChoiceCardGroup,
  InlineAlert,
  StepItem,
  TextField,
} from "@diwan/ui";
import { useEffect, useState } from "react";

import { api, problemKey } from "../api.js";
import { desktop } from "../bridge.js";
import { useT } from "../i18n.js";
import { agentOfProvider } from "../present.js";
import { navigate } from "../route.js";
import { AppShell } from "../shell/app-shell.js";
import { useShell } from "../shell/shell-context.js";

type StartMode = "new" | "import" | "local";

/** S15 · New Project Wizard (7-step creation workbench wired to real Workspace creation + initial Run). */
export function NewProjectWizardScreen(): React.JSX.Element {
  const { t } = useT();
  const { runners, accounts, workspaces, setActiveWorkspaceId, refresh, showToast } = useShell();

  const [step, setStep] = useState(1);
  const [mode, setMode] = useState<StartMode>("local");
  const [name, setName] = useState("");
  const [folder, setFolder] = useState("");
  const [runTitle, setRunTitle] = useState("");
  const [runPrompt, setRunPrompt] = useState("");
  const [selectedRunnerId, setSelectedRunnerId] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [launchRunNow, setLaunchRunNow] = useState(true);
  const [localMachine, setLocalMachine] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void desktop.connection.get().then(
      (c) => {
        setLocalMachine(c.kind === "this_mac");
      },
      () => {
        setLocalMachine(false);
      },
    );
  }, []);

  const onlineRunners = runners.filter((r) => r.state === "online");
  const runner = onlineRunners.find((r) => r.id === selectedRunnerId) ?? onlineRunners[0];
  const validAccounts = accounts.filter(
    (a) => a.kind === "localCli" && a.runnerId === runner?.id && a.state === "active",
  );
  const account = validAccounts.find((a) => a.id === selectedAccountId) ?? validAccounts[0];

  const chooseFolder = async () => {
    const picked = await desktop.dialog.chooseFolder();
    if (picked !== null) setFolder(picked);
  };

  const handleSubmit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const normalized = name.trim().toLowerCase();
      let workspaceId = workspaces.find((w) => w.name.toLowerCase() === normalized)?.id;
      if (workspaceId === undefined) {
        const created = await api.createWorkspace({
          name: name.trim(),
          color: "tile/indigo",
          icon: "Folder",
          defaultPresetId: "balanced",
        });
        workspaceId = created.id;
      }
      setActiveWorkspaceId(workspaceId);
      refresh();

      if (launchRunNow && folder.trim() !== "" && runner && account && runPrompt.trim() !== "") {
        const started = await api.startRun({
          runnerId: runner.id,
          providerAccountId: account.id,
          folder: folder.trim(),
          title: runTitle.trim() || name.trim(),
          prompt: runPrompt.trim(),
        });
        showToast(t("wizard.createdAndStarted"));
        navigate({ page: "run", runId: started.id });
        return;
      }

      showToast(t("wizard.workspaceCreated"));
      navigate({ page: "overview" });
    } catch (err) {
      setError(problemKey(err));
    } finally {
      setBusy(false);
    }
  };

  const stepLabels = [
    t("wizard.step.mode"),
    t("wizard.step.basics"),
    t("wizard.step.folder"),
    t("wizard.step.prompt"),
    t("wizard.step.agents"),
    t("wizard.step.review"),
  ];

  const canProceed =
    step === 1 ||
    (step === 2 && name.trim().length > 0) ||
    (step === 3 && (mode !== "local" || folder.trim().length > 0)) ||
    step >= 4;

  return (
    <AppShell
      trail={[
        { id: "workspaces", content: t("nav.workspaces") },
        { id: "new-project", content: t("wizard.title") },
      ]}
    >
      <div className="dw-wizard-shell">
        <aside className="dw-wizard-rail">
          <p className="dw-type-overline dw-text-accent">{t("wizard.title")}</p>
          <p className="dw-type-caption dw-text-secondary">
            {t("wizard.stepOf", { current: step, total: stepLabels.length })}
          </p>
          <ol className="dw-wizard-rail__steps">
            {stepLabels.map((label, idx) => {
              const num = idx + 1;
              let state: "Done" | "Current" | "Upcoming" = "Upcoming";
              if (num < step) state = "Done";
              else if (num === step) state = "Current";
              return <StepItem key={label} number={num} label={label} state={state} />;
            })}
          </ol>
        </aside>

        <section className="dw-wizard-main">
          <div className="dw-wizard-main__top">
            <span className="dw-type-overline dw-text-accent">
              {t("wizard.stepOf", { current: step, total: stepLabels.length })}
            </span>
            <CapsuleButton
              variant="Plain"
              size="MD"
              onClick={() => {
                navigate({ page: "overview" });
              }}
            >
              {t("common.cancel")}
            </CapsuleButton>
          </div>

          {error !== null && <InlineAlert tone="Error" title={t("common.error")} body={t(error)} />}

          {step === 1 && (
            <div className="dw-wizard-body">
              <h1 className="dw-type-title-l">{t("wizard.mode.heading")}</h1>
              <p className="dw-type-body-m dw-text-secondary">{t("wizard.mode.subtitle")}</p>
              <ChoiceCardGroup label={t("wizard.mode.heading")} className="dw-wizard-choices">
                <ChoiceCard
                  name="project-mode"
                  value="local"
                  icon="Folder"
                  title={t("wizard.mode.localTitle")}
                  description={t("wizard.mode.localDesc")}
                  tag={t("firstRun.tag.recommended")}
                  checked={mode === "local"}
                  shortcut="1"
                  onChange={() => {
                    setMode("local");
                  }}
                />
                <ChoiceCard
                  name="project-mode"
                  value="new"
                  icon="Plus"
                  title={t("wizard.mode.newTitle")}
                  description={t("wizard.mode.newDesc")}
                  checked={mode === "new"}
                  shortcut="2"
                  onChange={() => {
                    setMode("new");
                  }}
                />
                <ChoiceCard
                  name="project-mode"
                  value="import"
                  icon="Branch"
                  title={t("wizard.mode.importTitle")}
                  description={t("wizard.mode.importDesc")}
                  checked={mode === "import"}
                  shortcut="3"
                  onChange={() => {
                    setMode("import");
                  }}
                />
              </ChoiceCardGroup>
              {mode !== "local" && (
                <InlineAlert tone="Info" title={t("wizard.remoteUnavailable")} />
              )}
            </div>
          )}

          {step === 2 && (
            <div className="dw-wizard-body">
              <h1 className="dw-type-title-l">{t("wizard.step.basics")}</h1>
              <p className="dw-type-body-m dw-text-secondary">{t("wizard.basics.subtitle")}</p>
              <TextField
                label={t("wizard.basics.nameLabel")}
                value={name}
                onChange={(e) => {
                  setName(e.currentTarget.value);
                }}
                placeholder={t("wizard.basics.namePlaceholder")}
                required
              />
            </div>
          )}

          {step === 3 && (
            <div className="dw-wizard-body">
              <h1 className="dw-type-title-l">{t("wizard.step.folder")}</h1>
              <p className="dw-type-body-m dw-text-secondary">{t("wizard.folder.subtitle")}</p>
              <div className="dw-row-gap-8">
                <TextField
                  label={t("startRun.folder")}
                  value={folder}
                  onChange={(e) => {
                    setFolder(e.currentTarget.value);
                  }}
                  placeholder="/Users/..."
                />
                {localMachine && (
                  <CapsuleButton variant="Glass" size="MD" onClick={() => void chooseFolder()}>
                    {t("startRun.chooseFolder")}
                  </CapsuleButton>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="dw-wizard-body">
              <h1 className="dw-type-title-l">{t("wizard.step.prompt")}</h1>
              <p className="dw-type-body-m dw-text-secondary">{t("wizard.prompt.subtitle")}</p>
              <TextField
                label={t("startRun.titleLabel")}
                value={runTitle}
                onChange={(e) => {
                  setRunTitle(e.currentTarget.value);
                }}
                placeholder={t("startRun.titlePlaceholder")}
              />
              <TextField
                label={t("startRun.prompt")}
                value={runPrompt}
                onChange={(e) => {
                  setRunPrompt(e.currentTarget.value);
                }}
                placeholder={t("startRun.promptPlaceholder")}
              />
            </div>
          )}

          {step === 5 && (
            <div className="dw-wizard-body">
              <h1 className="dw-type-title-l">{t("wizard.step.agents")}</h1>
              <p className="dw-type-body-m dw-text-secondary">{t("wizard.agents.subtitle")}</p>
              {onlineRunners.length === 0 || validAccounts.length === 0 ? (
                <InlineAlert tone="Warning" title={t("wizard.noOnlineRunner")} />
              ) : (
                <div className="dw-wizard-selectors">
                  <label className="dw-select-field">
                    <span className="dw-type-body-s-strong">{t("startRun.machine")}</span>
                    <select
                      value={runner?.id ?? ""}
                      onChange={(e) => {
                        setSelectedRunnerId(e.currentTarget.value);
                      }}
                    >
                      {onlineRunners.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="dw-select-field">
                    <span className="dw-type-body-s-strong">{t("startRun.agent")}</span>
                    <select
                      value={account?.id ?? ""}
                      onChange={(e) => {
                        setSelectedAccountId(e.currentTarget.value);
                      }}
                    >
                      {validAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {agentOfProvider(a.provider).name} · {a.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="dw-checkbox-row">
                    <input
                      type="checkbox"
                      checked={launchRunNow}
                      onChange={(e) => {
                        setLaunchRunNow(e.currentTarget.checked);
                      }}
                    />
                    <span className="dw-type-body-m">{t("wizard.launchFirstRun")}</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {step === 6 && (
            <div className="dw-wizard-body">
              <h1 className="dw-type-title-l">{t("wizard.step.review")}</h1>
              <p className="dw-type-body-m dw-text-secondary">{t("wizard.review.subtitle")}</p>
              <div className="dw-wizard-summary">
                <p>
                  <strong>{t("wizard.basics.nameLabel")}:</strong> {name}
                </p>
                {folder && (
                  <p>
                    <strong>{t("startRun.folder")}:</strong>{" "}
                    <code className="dw-ltr">{folder}</code>
                  </p>
                )}
                {runner && account && launchRunNow && (
                  <p>
                    <strong>{t("startRun.agent")}:</strong> {agentOfProvider(account.provider).name}{" "}
                    ({runner.name})
                  </p>
                )}
              </div>
            </div>
          )}

          <footer className="dw-wizard-footer">
            {step > 1 ? (
              <CapsuleButton
                variant="Glass"
                size="MD"
                onClick={() => {
                  setStep(step - 1);
                }}
              >
                {t("common.back")}
              </CapsuleButton>
            ) : (
              <span />
            )}
            {step < stepLabels.length ? (
              <CapsuleButton
                variant="Prominent"
                size="MD"
                disabled={!canProceed}
                onClick={() => {
                  setStep(step + 1);
                }}
              >
                {t("common.continue")}
              </CapsuleButton>
            ) : (
              <CapsuleButton
                variant="Prominent"
                size="MD"
                disabled={busy || name.trim() === ""}
                onClick={() => void handleSubmit()}
              >
                {busy ? t("common.saving") : t("wizard.createAction")}
              </CapsuleButton>
            )}
          </footer>
        </section>
      </div>
    </AppShell>
  );
}

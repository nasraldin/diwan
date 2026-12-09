import {
  CapsuleButton,
  InlineAlert,
  ModalShell,
  ProvisioningStep,
  StepItem,
  TextField,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { type ProjectDraft, draftSlug, steps, templates } from "../new-project-draft.js";

import "../new-project.css";

type State = "running" | "failed" | "ready";
const states = ["running", "failed", "ready"] as const;
const work = [
  "repo",
  "template",
  "instructions",
  "pipeline",
  "protection",
  "labels",
  "clone",
  "webhooks",
] as const;
const durations = ["1.2 s", "3.8 s", "0.6 s", "0.9 s", "1.4 s", "0.5 s", "12 s", "0.8 s"];

export function ProvisioningPreview({
  draft,
  onBoard,
}: Readonly<{ draft?: ProjectDraft; onBoard?: () => void }> = {}): React.JSX.Element {
  const { t } = useT();
  const [state, setState] = useState<State>("running");
  const [open, setOpen] = useState(true);
  const [renaming, setRenaming] = useState(false);
  const [repo, setRepo] = useState(
    draft === undefined ? "ajrly" : draft.mode === "import" ? draft.remote : draftSlug(draft),
  );
  const [source, setSource] = useState<"new" | "import">(
    draft?.mode === "import" ? "import" : "new",
  );
  const name = draft?.name.trim();
  const project = name === undefined || name === "" ? "Ajrly" : name;
  const template =
    draft?.starter === "template"
      ? templates.find(([id]) => id === draft.template)?.[1]
      : undefined;

  function show(next: State): void {
    setState(next);
    setRenaming(false);
    setOpen(true);
  }

  return (
    <>
      <div className="dw-review-actions">
        {states.map((next) => (
          <CapsuleButton
            key={next}
            onClick={() => {
              show(next);
            }}
          >
            {t(`provisionPreview.${next}.title`)}
          </CapsuleButton>
        ))}
      </div>
      <ModalShell
        open={open}
        onOpenChange={setOpen}
        size="960"
        title={t("wizard.title")}
        className="dw-project-wizard"
        closeLabel={t("common.close")}
      >
        <aside className="dw-project-wizard__rail" aria-label={t("wizard.title")}>
          <p className="dw-type-body-m-strong">{t("wizard.title")}</p>
          <p className="dw-type-caption dw-text-secondary">{t(`provisionPreview.${state}.rail`)}</p>
          <ol>
            {steps.map((step, index) => (
              <StepItem
                key={step}
                number={index + 1}
                label={t(`wizard.step.${step}`)}
                state="Done"
              />
            ))}
          </ol>
        </aside>
        <div className="dw-project-wizard__stage">
          <div className="dw-project-wizard__scroll">
            <header className="dw-project-wizard__intro">
              <p className="dw-type-overline dw-text-accent">{t("provisionPreview.progress")}</p>
              <h2 className="dw-type-title-l">
                {state === "failed"
                  ? t("provisionPreview.failed.title")
                  : t(`projectFrames.provision.${state}`, { name: project })}
              </h2>
              <p className="dw-type-body-m dw-text-secondary">
                {t(`provisionPreview.${state}.lead`)}
              </p>
            </header>
            <div className="dw-review-list">
              {work.map((key, index) => {
                const progress =
                  state === "ready" || (state === "running" && index < 4)
                    ? "done"
                    : state === "running" && index === 4
                      ? "running"
                      : state === "failed" && index === 0
                        ? "failed"
                        : "pending";
                const label =
                  key === "repo"
                    ? t(source === "new" ? "provisionPreview.repo" : "provisionPreview.import", {
                        repo: source === "new" && draft?.owner ? `${draft.owner}/${repo}` : repo,
                      })
                    : key === "template" && template !== undefined
                      ? t("wizard.review.templatePlan", { template })
                      : key === "clone" && draft !== undefined
                        ? t("projectFrames.clone", { path: `~/Projects/Home/${draftSlug(draft)}` })
                        : t(`provisionPreview.step.${key}`);
                return (
                  <div key={key} className="dw-review-list">
                    <ProvisioningStep
                      label={label}
                      state={progress}
                      {...(progress === "done" ? { detail: durations[index] } : {})}
                    />
                    {progress === "failed" && (
                      <>
                        <InlineAlert
                          tone="Error"
                          title={t("provisionPreview.repoExists", {
                            repo: draft?.owner ? `${draft.owner}/${repo}` : repo,
                          })}
                          body={t("provisionPreview.repoExistsLead")}
                          primary={{
                            label: t("provisionPreview.rename"),
                            onClick: () => {
                              setRenaming(true);
                            },
                          }}
                          secondary={{
                            label: t("provisionPreview.useExisting"),
                            onClick: () => {
                              setSource("import");
                              show("running");
                            },
                          }}
                        />
                        {renaming && (
                          <TextField
                            label={t("wizard.code.repository")}
                            dir="ltr"
                            value={repo}
                            onChange={(event) => {
                              setRepo(event.currentTarget.value);
                            }}
                          />
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <footer className="dw-project-wizard__footer">
            {state === "running" && (
              <>
                <CapsuleButton
                  onClick={() => {
                    setOpen(false);
                  }}
                >
                  {t("provisionPreview.hide")}
                </CapsuleButton>
                <CapsuleButton
                  variant="Prominent"
                  onClick={() => {
                    show("ready");
                  }}
                >
                  {t("provisionPreview.ready.title")}
                </CapsuleButton>
              </>
            )}
            {state === "failed" && (
              <>
                <CapsuleButton
                  onClick={() => {
                    setOpen(false);
                  }}
                >
                  {t("common.cancel")}
                </CapsuleButton>
                <CapsuleButton
                  variant="Prominent"
                  disabled={repo.trim() === ""}
                  onClick={() => {
                    show("running");
                  }}
                >
                  {t("provisionPreview.retry")}
                </CapsuleButton>
              </>
            )}
            {state === "ready" && (
              <>
                <CapsuleButton
                  onClick={() => {
                    navigate({ page: "design", screen: "plan-feature" });
                  }}
                >
                  {t("provisionPreview.plan")}
                </CapsuleButton>
                <CapsuleButton
                  variant="Prominent"
                  onClick={() => {
                    if (onBoard) onBoard();
                    else navigate({ page: "design", screen: "board" });
                  }}
                >
                  {t("home.allClear.openBoard")}
                </CapsuleButton>
              </>
            )}
          </footer>
        </div>
      </ModalShell>
    </>
  );
}

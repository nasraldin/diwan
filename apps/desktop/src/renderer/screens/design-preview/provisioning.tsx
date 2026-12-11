import {
  CapsuleButton,
  InlineAlert,
  ModalShell,
  ProvisioningStep,
  type ProvisioningStepProps,
  StepItem,
  TextField,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import {
  type ProjectDraft,
  draftSlug,
  hasHostedRepository,
  steps,
  templates,
} from "../new-project-draft.js";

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

function initialRepository(draft: ProjectDraft | undefined): string {
  if (draft === undefined) return "ajrly";
  return draft.mode === "import" ? draft.remote : draftSlug(draft);
}

function stepProgress(
  state: State,
  index: number,
  runningIndex: number,
): ProvisioningStepProps["state"] {
  if (state === "ready") return "done";
  if (state === "failed") return index === 0 ? "failed" : "pending";
  if (index < runningIndex) return "done";
  return index === runningIndex ? "running" : "pending";
}

function provisioningLabel(
  step: (typeof work)[number] | "board",
  options: Readonly<{
    draft: ProjectDraft | undefined;
    localOnly: boolean;
    source: "new" | "import";
    repository: string;
    template: string | undefined;
  }>,
  t: ReturnType<typeof useT>["t"],
): string {
  const { draft, localOnly, source, repository, template } = options;
  if (step === "repo") {
    if (localOnly) return t("wizard.review.localPlan");
    if (source === "import") return t("provisionPreview.import", { repo: repository });
    const privateRepo = draft === undefined || draft.visibility === "private";
    return t(privateRepo ? "provisionPreview.repo" : "provisionPreview.createRepo", {
      repo: repository,
    });
  }
  if (step === "board") return t("wizard.review.boardPlan");
  if (step === "template" && template !== undefined)
    return t("wizard.review.templatePlan", { template });
  if (step === "clone" && draft !== undefined) {
    return t("projectFrames.clone", { path: `~/Projects/Home/${draftSlug(draft)}` });
  }
  return t(`provisionPreview.step.${step}`);
}

export function ProvisioningPreview({
  draft,
  onBoard,
  onDismiss,
}: Readonly<{
  draft?: ProjectDraft;
  onBoard?: () => void;
  onDismiss?: () => void;
}> = {}): React.JSX.Element {
  const { t } = useT();
  const [state, setState] = useState<State>("running");
  const [open, setOpen] = useState(true);
  const [renaming, setRenaming] = useState(false);
  const [repo, setRepo] = useState(() => initialRepository(draft));
  const [source, setSource] = useState<"new" | "import">(
    draft?.mode === "import" ? "import" : "new",
  );
  const name = draft?.name.trim();
  const project = name === undefined || name === "" ? "Ajrly" : name;
  const localOnly = draft !== undefined && draft.mode !== "import" && !hasHostedRepository(draft);
  const projectWork = localOnly ? (["repo", "instructions", "board"] as const) : work;
  const runningIndex = localOnly ? 1 : 4;
  const repository = source === "new" && draft?.owner ? `${draft.owner}/${repo}` : repo;
  const orderedSteps = steps.filter(
    (step) => step !== "starter" || (draft?.mode ?? "new") === "new",
  );
  const template =
    draft?.mode === "new" && draft.starter === "template"
      ? templates.find(([id]) => id === draft.template)?.[1]
      : undefined;

  function show(next: State): void {
    setState(next);
    setRenaming(false);
    setOpen(true);
  }

  function close(): void {
    setOpen(false);
    onDismiss?.();
  }

  const stateActions = (
    <div className="dw-review-actions">
      {states.map((next) => (
        <CapsuleButton
          key={next}
          aria-pressed={next === state}
          onClick={() => {
            show(next);
          }}
        >
          {t(`provisionPreview.${next}.title`)}
        </CapsuleButton>
      ))}
    </div>
  );

  return (
    <>
      {onDismiss === undefined && stateActions}
      <ModalShell
        open={open}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        size="960"
        title={t("wizard.title")}
        className="dw-project-wizard"
        closeLabel={t("common.close")}
      >
        <aside className="dw-project-wizard__rail" aria-label={t("wizard.title")}>
          <p className="dw-type-body-m-strong">{t("wizard.title")}</p>
          <p className="dw-type-caption dw-text-secondary">{t(`provisionPreview.${state}.rail`)}</p>
          <ol>
            {orderedSteps.map((step, index) => (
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
            {onDismiss && (
              <>
                <InlineAlert tone="Info" title={t("desktopWorkflow.sample")} />
                {stateActions}
              </>
            )}
            <header className="dw-project-wizard__intro">
              <p className="dw-type-overline dw-text-accent">{t("provisionPreview.progress")}</p>
              <h2 className="dw-type-title-l">
                {state === "failed"
                  ? t("provisionPreview.failed.title")
                  : t(`projectFrames.provision.${state}`, { name: project })}
              </h2>
              <p className="dw-type-body-m dw-text-secondary">
                {t(
                  localOnly ? `provisionPreview.local.${state}` : `provisionPreview.${state}.lead`,
                )}
              </p>
            </header>
            <div className="dw-review-list">
              {projectWork.map((key, index) => {
                const progress = stepProgress(state, index, runningIndex);
                const label = provisioningLabel(
                  key,
                  { draft, localOnly, source, repository, template },
                  t,
                );
                const detail = localOnly && key === "repo" ? draft.folder : durations[index];
                return (
                  <div key={key} className="dw-review-list">
                    <ProvisioningStep
                      label={label}
                      state={progress}
                      {...(progress === "done" && detail ? { detail } : {})}
                    />
                    {progress === "failed" && !localOnly && (
                      <>
                        <InlineAlert
                          tone="Error"
                          title={t("provisionPreview.repoExists", { repo: repository })}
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
                    close();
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
                    close();
                  }}
                >
                  {t("common.cancel")}
                </CapsuleButton>
                <CapsuleButton
                  variant="Prominent"
                  disabled={!localOnly && repo.trim() === ""}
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
                    close();
                    navigateWithinWorkflow("plan-feature");
                  }}
                >
                  {t("provisionPreview.plan")}
                </CapsuleButton>
                <CapsuleButton
                  variant="Prominent"
                  onClick={() => {
                    close();
                    if (onBoard) onBoard();
                    else navigateWithinWorkflow("board");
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

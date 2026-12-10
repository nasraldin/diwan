import { HttpUrl, ProjectKey } from "@diwan/contracts";
import { CapsuleButton, ChoiceCard, ChoiceCardGroup, ModalShell, StepItem } from "@diwan/ui";
import { useEffect, useRef, useState } from "react";

import { useT } from "../i18n.js";
import { useShell } from "../shell/shell-context.js";
import { ProvisioningPreview } from "./design-preview/provisioning.js";
import {
  type ProjectDraft,
  type ProjectStep,
  draftKey,
  draftSlug,
  emptyDraft,
  hasHostedRepository,
  modes,
  steps,
  templates,
} from "./new-project-draft.js";
import {
  AgentsStep,
  BasicsStep,
  CodeStep,
  ContextStep,
  ReviewStep,
  StarterStep,
} from "./new-project-steps.js";

import "./new-project.css";

function isComplete(step: ProjectStep, draft: ProjectDraft): boolean {
  switch (step) {
    case "basics":
      return draft.name.trim() !== "" && ProjectKey.safeParse(draftKey(draft)).success;
    case "code":
      if (draft.mode === "import") {
        return HttpUrl.safeParse(draft.remote.trim()).success && draft.branch.trim() !== "";
      }
      if (draft.mode === "local" && draft.folder.trim() === "") return false;
      if (!hasHostedRepository(draft)) return draft.mode === "local" || draft.branch.trim() !== "";
      return (
        draft.owner.trim() !== "" && draftSlug(draft).trim() !== "" && draft.branch.trim() !== ""
      );
    case "starter":
      return draft.starter !== "describe" || draft.idea.trim() !== "";
    case "mode":
    case "context":
    case "agents":
    case "review":
      return true;
  }
}

function wizardStepState(position: number, current: number) {
  if (position < 0) return "Skipped";
  if (position < current) return "Done";
  return position === current ? "Current" : "Upcoming";
}

interface NewProjectWizardProps {
  open: boolean;
  onClose: () => void;
  preview?: Readonly<{
    initialDraft: ProjectDraft;
    initialStep: ProjectStep;
    workspace: string;
    onCreate: (draft: ProjectDraft) => void;
  }>;
}

/** S15 · Review a project draft inside its workspace. */
export function NewProjectWizardScreen({
  open,
  onClose,
  preview,
}: Readonly<NewProjectWizardProps>): React.JSX.Element {
  const { t } = useT();
  const { activeWorkspace, runners, accounts } = useShell();
  const [draft, setDraft] = useState<ProjectDraft>(preview?.initialDraft ?? emptyDraft);
  const [step, setStep] = useState<ProjectStep>(preview?.initialStep ?? "mode");
  const [confirm, setConfirm] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const ordered = steps.filter((item) => item !== "starter" || draft.mode === "new");
  const index = ordered.indexOf(step);
  const next = ordered[index + 1];
  const previous = ordered[index - 1];
  const canContinue = isComplete(step, draft);
  const workspaceName = preview?.workspace ?? activeWorkspace?.name ?? t("workspace.defaultName");

  useEffect(() => {
    if (open) stage.current?.focus();
  }, [open, step, provisioning]);

  function update<K extends keyof ProjectDraft>(key: K, value: ProjectDraft[K]): void {
    setDraft((current) => ({ ...current, [key]: value }));
    setDirty(true);
  }

  function requestClose(): void {
    if (dirty) setConfirm(true);
    else {
      setStep("mode");
      onClose();
    }
  }

  function finishClose(keep: boolean): void {
    if (!keep) {
      setDraft(emptyDraft);
      setStep("mode");
      setDirty(false);
    }
    setConfirm(false);
    onClose();
  }

  if (open && provisioning) {
    return (
      <ProvisioningPreview
        draft={draft}
        onDismiss={() => {
          setProvisioning(false);
        }}
      />
    );
  }

  const title = t(`wizard.${step}.heading`);
  let fields: React.ReactNode;
  switch (step) {
    case "mode":
      fields = (
        <ChoiceCardGroup label={title} className="dw-project-wizard__choices">
          {modes.map(({ id, icon }, index) => (
            <ChoiceCard
              key={id}
              name="project-mode"
              value={id}
              icon={icon}
              title={t(`wizard.mode.${id}Title`)}
              description={t(`wizard.mode.${id}Desc`)}
              tag={id === "new" ? t("firstRun.tag.recommended") : undefined}
              checked={draft.mode === id}
              shortcut={String(index + 1)}
              onChange={(mode) => {
                update("mode", mode);
              }}
            />
          ))}
        </ChoiceCardGroup>
      );
      break;
    case "basics":
      fields = <BasicsStep draft={draft} update={update} />;
      break;
    case "code":
      fields = (
        <CodeStep
          draft={draft}
          update={update}
          workspaceName={workspaceName}
          example={preview !== undefined}
        />
      );
      break;
    case "starter":
      fields = <StarterStep draft={draft} update={update} />;
      break;
    case "context":
      fields = <ContextStep draft={draft} update={update} example={preview !== undefined} />;
      break;
    case "agents":
      fields = (
        <AgentsStep
          draft={draft}
          update={update}
          machines={runners}
          accounts={accounts}
          example={preview !== undefined}
        />
      );
      break;
    case "review":
      fields = <ReviewStep draft={draft} onEdit={setStep} example={preview !== undefined} />;
      break;
  }

  const subtitle =
    step === "code" ? t(`wizard.code.${draft.mode}Lead`) : t(`wizard.${step}.subtitle`);

  return (
    <>
      <ModalShell
        open={open}
        onOpenChange={(value) => {
          if (!value) requestClose();
        }}
        size="960"
        title={t("wizard.title")}
        closeLabel={t("common.close")}
        className="dw-project-wizard"
        onKeyDown={(event) => {
          if (!(event.target instanceof Node) || !stage.current?.contains(event.target)) return;
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && canContinue && next) {
            event.preventDefault();
            setStep(next);
          } else if (
            step === "mode" &&
            !event.metaKey &&
            !event.ctrlKey &&
            !event.altKey &&
            /^[1-3]$/.test(event.key)
          ) {
            const mode = modes[Number(event.key) - 1];
            if (mode !== undefined) update("mode", mode.id);
          }
        }}
      >
        <aside className="dw-project-wizard__rail" aria-label={t("wizard.title")}>
          <p className="dw-type-body-m-strong">{t("wizard.title")}</p>
          <p className="dw-type-caption dw-text-secondary">{workspaceName}</p>
          <ol>
            {steps.map((item) => {
              const position = ordered.indexOf(item);
              const visited = position >= 0 && position < index;
              const state = wizardStepState(position, index);
              let value: string | undefined;
              if (item === "mode") value = t(`wizard.mode.${draft.mode}Title`);
              if (item === "basics") value = draft.name;
              if (item === "starter" && draft.starter === "template") {
                value = templates.find(([id]) => id === draft.template)?.[1];
              }
              return (
                <StepItem
                  key={item}
                  number={position + 1}
                  label={t(`wizard.step.${item}`)}
                  state={state}
                  {...(visited && value !== undefined ? { value } : {})}
                  {...(visited
                    ? {
                        onSelect: () => {
                          setStep(item);
                        },
                      }
                    : {})}
                />
              );
            })}
          </ol>
        </aside>

        <div
          className="dw-project-wizard__stage"
          ref={stage}
          tabIndex={-1}
          aria-labelledby="project-wizard-heading"
        >
          <div className="dw-project-wizard__scroll" key={step}>
            <div className="dw-project-wizard__intro">
              <p className="dw-type-overline dw-text-accent">
                {t("wizard.stepOf", { current: index + 1, total: ordered.length })}
              </p>
              <h2 id="project-wizard-heading" className="dw-type-title-l">
                {title}
              </h2>
              <p className="dw-type-body-m dw-text-secondary">{subtitle}</p>
            </div>
            {fields}
          </div>

          <footer className="dw-project-wizard__footer">
            {previous && (
              <CapsuleButton
                onClick={() => {
                  setStep(previous);
                }}
              >
                {t("common.back")}
              </CapsuleButton>
            )}
            {next && (
              <CapsuleButton
                variant="Prominent"
                shortcut="⌘↵"
                disabled={!canContinue}
                onClick={() => {
                  setStep(next);
                }}
              >
                {t("common.continue")}
              </CapsuleButton>
            )}
            {!next && preview === undefined && (
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setProvisioning(true);
                }}
              >
                {t("dashboardPreview.provision")}
              </CapsuleButton>
            )}
            {!next && (
              <CapsuleButton
                variant="Prominent"
                disabled={preview === undefined}
                aria-describedby="project-provisioning-unavailable"
                onClick={() => preview?.onCreate(draft)}
              >
                {t("wizard.createAction")}
              </CapsuleButton>
            )}
          </footer>
        </div>
      </ModalShell>

      <ModalShell
        className="dw-project-wizard-keep"
        open={open && confirm}
        onOpenChange={(value) => {
          if (!value) setConfirm(false);
        }}
        size="358"
        title={t("wizard.keepDraft")}
        closeLabel={t("common.close")}
        secondaryAction={{
          label: t("wizard.discard"),
          onClick: () => {
            finishClose(false);
          },
        }}
        primaryAction={{
          label: t("wizard.keep"),
          onClick: () => {
            finishClose(true);
          },
        }}
      >
        <p className="dw-type-body-s dw-text-secondary">{t("wizard.keepDraftLead")}</p>
      </ModalShell>
    </>
  );
}

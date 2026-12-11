import { CapsuleButton, InlineAlert, Tag } from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { type ProjectDraft, type ProjectStep, emptyDraft } from "../new-project-draft.js";
import { NewProjectWizardScreen } from "../new-project.js";
import { PreviewHeading } from "./lifecycle.js";
import { ProvisioningPreview } from "./provisioning.js";
import { BoardPreview } from "./work.js";

interface OpenDraft {
  readonly draft: ProjectDraft;
  readonly step: ProjectStep;
}

export const reviewDraft: ProjectDraft = {
  ...emptyDraft,
  name: "Ajrly",
  key: "AJR",
  owner: "example",
  template: "next",
  stack: "TypeScript, Node 22, pnpm, PostgreSQL, Next.js",
  monthly: "150",
  machines: ["this-mac", "mac-mini"],
  profiles: { planner: "claude-opus", builder: "codex", reviewer: "claude-sonnet", qa: "gemini" },
  host: "github",
  commit: ["instructions", "pipeline", "protect", "labels"],
  commands: {
    install: "pnpm install",
    build: "pnpm build",
    test: "pnpm test",
    lint: "pnpm lint",
    run: "pnpm dev",
  },
  preset: "balanced",
  daily: "10",
  parallel: "3",
};

export function ProjectCreationPreview({
  importing = false,
  starting = false,
}: Readonly<{ importing?: boolean; starting?: boolean }> = {}): React.JSX.Element {
  const { t } = useT();
  const [wizard, setWizard] = useState<OpenDraft>(() => {
    if (importing) return { draft: { ...reviewDraft, mode: "import" }, step: "code" };
    if (starting) return { draft: { ...emptyDraft, owner: "example" }, step: "mode" };
    return { draft: reviewDraft, step: "review" };
  });
  const [revision, setRevision] = useState(0);
  const [open, setOpen] = useState(true);
  const [provision, setProvision] = useState<ProjectDraft>();
  const [board, setBoard] = useState(false);

  function start(draft: ProjectDraft, step: ProjectStep): void {
    setWizard({ draft, step });
    setRevision(revision + 1);
    setOpen(true);
    setProvision(undefined);
    setBoard(false);
  }

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("dashboardPreview.setup.overview")}>
        <Tag tone="neutral">{t("projectFrames.workspaceName")}</Tag>
      </PreviewHeading>
      <InlineAlert tone="Info" title={t("settingsPreview.sample")} />
      <div className="dw-review-actions">
        {!open && provision === undefined && (
          <CapsuleButton
            variant="Prominent"
            onClick={() => {
              setOpen(true);
            }}
          >
            {t("projectFrames.resumeDraft")}
          </CapsuleButton>
        )}
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            start(reviewDraft, "review");
          }}
        >
          {t("projectFrames.openDraft")}
        </CapsuleButton>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            start({ ...emptyDraft, owner: "example" }, "mode");
          }}
        >
          {t("wizard.title")}
        </CapsuleButton>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            start({ ...reviewDraft, mode: "import" }, "code");
          }}
        >
          {t("wizard.mode.importTitle")}
        </CapsuleButton>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            start(
              {
                ...reviewDraft,
                mode: "local",
                folder: "~/Code/ajrly",
                host: "local",
                placement: "move",
              },
              "code",
            );
          }}
        >
          {t("wizard.mode.localTitle")}
        </CapsuleButton>
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            navigateWithinWorkflow("workspace-setup");
          }}
        >
          {t("common.back")}
        </CapsuleButton>
      </div>
      {board && <BoardPreview empty />}
      {provision && !board ? (
        <ProvisioningPreview
          draft={provision}
          onBoard={() => {
            setBoard(true);
          }}
        />
      ) : (
        !board && (
          <NewProjectWizardScreen
            key={revision}
            open={open}
            onClose={() => {
              setOpen(false);
            }}
            preview={{
              initialDraft: wizard.draft,
              initialStep: wizard.step,
              workspace: t("projectFrames.workspaceName"),
              onCreate: (draft) => {
                setOpen(false);
                setProvision(draft);
              },
            }}
          />
        )
      )}
    </div>
  );
}

export function ProjectImportPreview(): React.JSX.Element {
  return <ProjectCreationPreview importing />;
}

export function ProjectStartPreview(): React.JSX.Element {
  return <ProjectCreationPreview starting />;
}

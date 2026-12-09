import {
  AgentChip,
  CapsuleButton,
  DigestCard,
  EmptyState,
  Icon,
  InlineAlert,
  RunRow,
  Tag,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { PreviewHeading } from "./lifecycle.js";

function openExample(screen: string): void {
  navigateWithinWorkflow(screen);
}

const dashboardRuns = [
  {
    id: "DW-24",
    provider: "Claude",
    title: "dashboardRunReview",
    activity: "dashboardRunReviewDetail",
    cost: "$0.38",
    met: 3,
    total: 5,
  },
  {
    id: "HL-9",
    provider: "Claude",
    title: "dashboardRunBackup",
    activity: "dashboardRunBackupDetail",
    cost: "$0.12",
    met: 2,
    total: 4,
  },
] as const;

export function WorkspaceDashboard({
  calm,
  onChangeCalm,
  onSetup,
  onNewProject,
}: Readonly<{
  calm: boolean;
  onChangeCalm: () => void;
  onSetup: () => void;
  onNewProject: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  const [paused, setPaused] = useState(false);
  const workspace = t("projectFrames.workspaceName");
  return (
    <div className="dw-review-section dw-workspace-dashboard">
      <PreviewHeading title={workspace} body={t("workspaceFrames.dashboardLead")}>
        <Tag tone="neutral">{t("preset.balanced")}</Tag>
        <Tag tone="success">{t("workspaceFrames.dashboardComplete")}</Tag>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            setPaused(!paused);
          }}
        >
          {t(paused ? "shell.resumeAll" : "workspaceFrames.pause", { name: workspace })}
        </CapsuleButton>
      </PreviewHeading>
      {paused && <InlineAlert tone="Warning" title={t("home.paused.title")} />}
      <div className="dw-review-section">
        <div className="dw-review-section">
          <section className="dw-review-fields">
            <h2 className="dw-type-title-m dw-task-title">{t("home.needsYou")}</h2>
            {calm ? (
              <EmptyState
                icon="Inbox"
                title={t("home.allClear.title")}
                body={t("home.allClear.body", { agents: 2 })}
                action={
                  <CapsuleButton
                    onClick={() => {
                      openExample("board");
                    }}
                  >
                    {t("home.allClear.openBoard")}
                  </CapsuleButton>
                }
              />
            ) : (
              <div className="dw-workspace-attention">
                <div className="dw-review-card dw-home-attention dw-home-approval">
                  <span className="dw-home-attention__icon">
                    <Icon name="Shield" size={18} />
                  </span>
                  <strong>{t("workspaceFrames.dashboardApproval")}</strong>
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      openExample("approval-deny");
                    }}
                  >
                    {t("approvalPreview.deny")}
                  </CapsuleButton>
                  <CapsuleButton
                    onClick={() => {
                      openExample("approval");
                    }}
                  >
                    {t("approvalPreview.approve")}
                  </CapsuleButton>
                </div>
                <div className="dw-review-card dw-home-attention dw-home-approval">
                  <span className="dw-home-attention__icon">
                    <Icon name="Message" size={18} />
                  </span>
                  <strong>{t("workspaceFrames.dashboardQuestion")}</strong>
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      openExample("inbox");
                    }}
                  >
                    {t("dashboardPreview.answer")}
                  </CapsuleButton>
                </div>
              </div>
            )}
          </section>
          <section className="dw-review-fields">
            <h2 className="dw-type-title-m dw-task-title">{t("home.runningNow")}</h2>
            {dashboardRuns.map((run) => (
              <RunRow
                key={run.id}
                taskKey={run.id}
                title={t(`workspaceFrames.${run.title}`)}
                activity={t(paused ? "homeFrames.pausedStep" : `workspaceFrames.${run.activity}`)}
                state={paused ? "Paused" : "Running"}
                agent={
                  <AgentChip provider={run.provider} agentName={t("planPreview.role.builder")} />
                }
                criteria={{ met: run.met, total: run.total }}
                cost={run.cost}
                onOpen={() => {
                  openExample("run");
                }}
              />
            ))}
          </section>
          <section className="dw-review-fields">
            <h2 className="dw-type-title-m dw-task-title">{t("home.sinceYouLastLooked")}</h2>
            <DigestCard
              summary={t("workspaceFrames.dashboardDigest", { cost: "\u2066$1.92\u2069" })}
            />
          </section>
        </div>
        <div className="dw-review-section">
          <section className="dw-review-fields">
            <h2 className="dw-type-title-m dw-task-title">{t("overview.projects")}</h2>
            <div className="dw-workspace-projects">
              {[
                { name: "Diwan", ready: 3, running: 1 },
                { name: "Homelab", ready: 2, running: 1 },
              ].map(({ name, ready, running }) => (
                <button
                  className="dw-review-card dw-workspace-project"
                  type="button"
                  key={name}
                  onClick={() => {
                    openExample("board");
                  }}
                >
                  <Icon name="Folder" size={18} />
                  <span>
                    <strong>{name}</strong>
                    <small>{t("workspaceFrames.dashboardProject", { ready, running })}</small>
                  </span>
                  <Icon name="Chevron Right" size={14} className="dw-rtl-flip" />
                </button>
              ))}
              <CapsuleButton
                className="dw-workspace-new-project"
                variant="Glass"
                icon="Plus"
                onClick={onNewProject}
              >
                {t("wizard.title")}
              </CapsuleButton>
            </div>
          </section>
          <section className="dw-review-fields">
            <h2 className="dw-type-title-m dw-task-title">
              {t("workspaceFrames.dashboardMachines")}
            </h2>
            <div className="dw-review-actions">
              <Tag tone="success">{t("signIn.thisMac")}</Tag>
              <Tag tone="success">Mac mini</Tag>
              <Tag tone="neutral">Claude Max</Tag>
              <Tag tone="warning">Codex</Tag>
            </div>
          </section>
        </div>
      </div>
      <div className="dw-review-actions dw-workspace-preview-controls">
        <CapsuleButton variant="Plain" onClick={onSetup}>
          {t("dashboardPreview.setup")}
        </CapsuleButton>
        <CapsuleButton variant="Plain" onClick={onChangeCalm}>
          {t(calm ? "home.needsYou" : "home.allClear.title")}
        </CapsuleButton>
      </div>
    </div>
  );
}

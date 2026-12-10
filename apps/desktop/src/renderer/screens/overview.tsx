import type { Run, Runner } from "@diwan/contracts";
import {
  AgentChip,
  CapsuleButton,
  CountBadge,
  DigestCard,
  EmptyState,
  HealthPill,
  Icon,
  InlineAlert,
  RunRow,
  SectionHeader,
  Tag,
  TaskCardCompact,
} from "@diwan/ui";
import { useState } from "react";

import { api, problemKey } from "../api.js";
import { displayText } from "../agent-text.js";
import { useT } from "../i18n.js";
import { agentOf, agentOfProvider, isLive } from "../present.js";
import { navigate } from "../route.js";
import { useShell } from "../shell/shell-context.js";
import { runCostShort } from "../usage-present.js";
import { setupChecklist } from "./overview-setup.js";
import { SetupChecklist } from "./setup-checklist.js";

const RUNNER_PILL: Record<
  Runner["state"],
  { tone: "healthy" | "degraded" | "offline"; key: string }
> = {
  online: { tone: "healthy", key: "runner.state.online" },
  draining: { tone: "degraded", key: "setup.machines.draining" },
  offline: { tone: "offline", key: "runner.state.offline" },
};

/**
 * S14 · Workspace overview: the setup checklist until every step Diwan can do now is done, then
 * the dashboard, whose "Setup complete" chip opens the checklist again. Built only from live
 * node data.
 */
export function OverviewScreen(): React.JSX.Element {
  const { t } = useT();
  const {
    runs,
    recentRuns,
    runners,
    accounts,
    inventoryLoaded,
    inventoryFailed,
    activeWorkspace,
    needsYouRuns,
    liveRunCount,
    globalPaused,
    setPauseConfirmOpen,
    setStartRunOpen,
    failed,
    refresh,
    refreshRuns,
  } = useShell();

  const [controlError, setControlError] = useState<string | null>(null);
  const [runControlBusy, setRunControlBusy] = useState(false);
  const [reviewSetup, setReviewSetup] = useState(false);
  const setup = setupChecklist(runners, accounts);
  const activeRuns = runs ?? [];
  const finishedRecent = recentRuns.filter(
    (r) => r.state === "succeeded" || r.state === "handed_off",
  );
  const totalRecentUsd = finishedRecent.reduce((sum, r) => sum + (r.usage.costUsd ?? 0), 0);

  const toggleRunPause = async (run: Run) => {
    setRunControlBusy(true);
    setControlError(null);
    try {
      if (run.state === "paused") {
        await api.resumeRun(run.id);
      } else {
        await api.pauseRun(run.id);
      }
    } catch (error) {
      setControlError(problemKey(error));
    } finally {
      await refreshRuns();
      setRunControlBusy(false);
    }
  };

  if (inventoryFailed) {
    return (
      <InlineAlert
        tone="Error"
        title={t("overview.inventoryError")}
        primary={{ label: t("controlPlane.action.retry"), onClick: refresh }}
      />
    );
  }

  if (!inventoryLoaded && !failed) {
    return (
      <p className="dw-type-body-m dw-text-tertiary" role="status">
        {t("common.loading")}
      </p>
    );
  }

  if (inventoryLoaded && (!setup.complete || reviewSetup)) {
    return (
      <>
        <SetupChecklist
          onShowDashboard={
            setup.complete
              ? () => {
                  setReviewSetup(false);
                }
              : undefined
          }
        />
      </>
    );
  }

  return (
    <div className="dw-overview">
      <header className="dw-overview__head">
        <div className="dw-overview__titles">
          <h1 className="dw-title-xl">{activeWorkspace?.name ?? t("nav.overview")}</h1>
          {activeWorkspace !== null && (
            <Tag tone="accent">{t(`prefs.autonomy.${activeWorkspace.defaultPresetId}`)}</Tag>
          )}
          {setup.complete && (
            <button
              type="button"
              className="dw-overview__setup-chip"
              onClick={() => {
                setReviewSetup(true);
              }}
            >
              {t("overview.setupComplete")}
              <Icon name="Check" size={12} />
            </button>
          )}
        </div>
        <div className="dw-row-gap-8">
          <CapsuleButton
            variant="Glass"
            size="MD"
            icon={globalPaused ? "Play" : "Pause"}
            onClick={() => {
              setPauseConfirmOpen(true);
            }}
          >
            {t(globalPaused ? "shell.resumeAll" : "shell.pauseAll")}
          </CapsuleButton>
          <CapsuleButton
            variant="Prominent"
            size="MD"
            icon="Play"
            onClick={() => {
              setStartRunOpen(true);
            }}
          >
            {t("home.startRun")}
          </CapsuleButton>
        </div>
      </header>

      {failed && runs === null && (
        <InlineAlert
          tone="Error"
          title={t("home.loadFailed")}
          primary={{ label: t("controlPlane.action.retry"), onClick: refresh }}
        />
      )}

      {needsYouRuns.length > 0 && (
        <section className="dw-overview__section">
          <div className="dw-row-gap-8">
            <SectionHeader label={t("home.needsYou")} />
            <CountBadge count={String(needsYouRuns.length)} tone="Attention" />
          </div>
          <div className="dw-overview__needs-grid">
            {needsYouRuns.map((run) => {
              const agent = agentOf(run.adapter);
              return (
                <TaskCardCompact
                  key={run.id}
                  taskKey={run.taskKey}
                  title={displayText(run.title)}
                  state={run.state === "failed" ? "failed" : "needs-you"}
                  provider={agent.provider}
                  onClick={() => {
                    navigate({ page: "run", runId: run.id });
                  }}
                />
              );
            })}
          </div>
        </section>
      )}

      {controlError !== null && <InlineAlert tone="Error" title={t(controlError)} />}

      <section className="dw-overview__section">
        <div className="dw-row-gap-8">
          <SectionHeader label={t("home.runningNow")} />
          <CountBadge count={String(liveRunCount)} tone="Neutral" />
        </div>
        {activeRuns.length === 0 ? (
          <EmptyState
            icon="Play"
            title={t("home.empty.title")}
            body={t("home.empty.body")}
            action={
              <CapsuleButton
                variant="Prominent"
                onClick={() => {
                  setStartRunOpen(true);
                }}
              >
                {t("home.startRun")}
              </CapsuleButton>
            }
          />
        ) : (
          <div className="dw-list">
            {activeRuns.map((run) => {
              const agent = agentOf(run.adapter);
              const state =
                run.state === "paused" || run.state === "rate_limited"
                  ? "Paused"
                  : run.state === "waiting"
                    ? "Waiting"
                    : run.state === "queued" || run.state === "starting"
                      ? "Queued"
                      : "Running";
              return (
                <RunRow
                  key={run.id}
                  state={state}
                  agent={<AgentChip provider={agent.provider} agentName={agent.name} />}
                  taskKey={run.taskKey}
                  title={displayText(run.title)}
                  activity={
                    run.activity !== ""
                      ? displayText(run.activity)
                      : t(state === "Paused" ? "status.paused" : "run.activity.starting")
                  }
                  criteria={run.criteriaProgress.total > 0 ? run.criteriaProgress : null}
                  cost={runCostShort(run.usage, t)}
                  onOpen={() => {
                    navigate({ page: "run", runId: run.id });
                  }}
                  control={
                    !runControlBusy && (isLive(run) || run.state === "paused")
                      ? {
                          label: t(
                            run.state === "paused" ? "run.action.resume" : "run.action.pause",
                          ),
                          onClick: () => void toggleRunPause(run),
                        }
                      : undefined
                  }
                />
              );
            })}
          </div>
        )}
      </section>

      {finishedRecent.length > 0 && (
        <section className="dw-overview__section">
          <SectionHeader label={t("home.sinceYouLastLooked")} />
          <DigestCard
            summary={t("overview.digestSummary", {
              count: finishedRecent.length,
              cost: `$${totalRecentUsd.toFixed(2)}`,
            })}
            actionLabel={t("nav.usage")}
            onAction={() => {
              navigate({ page: "usage" });
            }}
          >
            {finishedRecent.slice(0, 3).map((run) => {
              const agent = agentOf(run.adapter);
              return (
                <TaskCardCompact
                  key={run.id}
                  taskKey={run.taskKey}
                  title={displayText(run.title)}
                  state="done"
                  provider={agent.provider}
                  onClick={() => {
                    navigate({ page: "run", runId: run.id });
                  }}
                />
              );
            })}
          </DigestCard>
        </section>
      )}

      <section className="dw-overview__section">
        <SectionHeader label={t("overview.projects")} />
        <div className="dw-project-cards">
          <button
            type="button"
            className="dw-project-card dw-project-card--new"
            onClick={() => {
              navigate({ page: "new-project" });
            }}
          >
            <span className="dw-project-card__plus">
              <Icon name="Plus" size={18} />
            </span>
            <span className="dw-type-body-m-strong">{t("overview.newProject")}</span>
          </button>
        </div>
      </section>

      <section className="dw-overview__section">
        <SectionHeader label={t("overview.machinesAndAccounts")} />
        <div className="dw-health-pills">
          {runners.map((runner) => (
            <button
              key={runner.id}
              type="button"
              className="dw-overview__pill"
              onClick={() => {
                navigate({ page: "machines" });
              }}
            >
              <HealthPill
                tone={RUNNER_PILL[runner.state].tone}
                label={`${runner.name} · ${t(RUNNER_PILL[runner.state].key)}`}
              />
            </button>
          ))}
          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              className="dw-overview__pill"
              onClick={() => {
                navigate({ page: "agents" });
              }}
            >
              <HealthPill
                tone={acc.state === "active" ? "healthy" : "degraded"}
                label={`${agentOfProvider(acc.provider).name} · ${acc.label}`}
              />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

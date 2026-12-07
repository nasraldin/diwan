import type { Run } from "@diwan/contracts";
import {
  AgentChip,
  CapsuleButton,
  CountBadge,
  DigestCard,
  EmptyState,
  Icon,
  InlineAlert,
  RunRow,
  SectionHeader,
  Tag,
  TaskCardCompact,
} from "@diwan/ui";
import { useState } from "react";

import { api } from "../api.js";
import { displayText } from "../agent-text.js";
import { useT } from "../i18n.js";
import { agentOf, agentOfProvider, isLive } from "../present.js";
import { navigate } from "../route.js";
import { AppShell } from "../shell/app-shell.js";
import { useShell } from "../shell/shell-context.js";
import { runCostShort } from "../usage-present.js";

/** S14 · Workspace overview & dashboard. Built exclusively from live node data. */
export function OverviewScreen(): React.JSX.Element {
  const { t } = useT();
  const {
    runs,
    recentRuns,
    runners,
    accounts,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    needsYouRuns,
    liveRunCount,
    globalPaused,
    setPauseConfirmOpen,
    setStartRunOpen,
    failed,
    refresh,
  } = useShell();

  const [busyRunId, setBusyRunId] = useState<string | null>(null);
  const activeRuns = runs ?? [];
  const finishedRecent = recentRuns.filter(
    (r) => r.state === "succeeded" || r.state === "handed_off",
  );
  const totalRecentUsd = finishedRecent.reduce((sum, r) => sum + (r.usage.costUsd ?? 0), 0);

  const toggleRunPause = async (run: Run) => {
    setBusyRunId(run.id);
    try {
      if (run.state === "paused") {
        await api.resumeRun(run.id);
      } else {
        await api.pauseRun(run.id);
      }
      refresh();
    } finally {
      setBusyRunId(null);
    }
  };

  return (
    <AppShell
      trail={[
        { id: "ws", content: activeWorkspace?.name ?? t("nav.overview") },
        { id: "overview", content: t("nav.overview") },
      ]}
      current="overview"
    >
      <div className="dw-overview">
        <header className="dw-overview__head">
          <div className="dw-overview__titles">
            <h1 className="dw-title-xl">{activeWorkspace?.name ?? t("nav.overview")}</h1>
            <Tag tone="accent">{t("prefs.autonomy.balanced")}</Tag>
            {runners.some((r) => r.state === "online") &&
              accounts.some((a) => a.state === "active") && (
                <Tag tone="success">{t("overview.setupComplete")}</Tag>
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
                      busyRunId !== run.id && (isLive(run) || run.state === "paused")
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
          <SectionHeader label={t("nav.workspaces")} />
          <div className="dw-project-cards">
            {workspaces.map((ws) => (
              <button
                key={ws.id}
                type="button"
                className="dw-project-card"
                data-active={ws.id === activeWorkspace?.id ? "true" : undefined}
                onClick={() => {
                  setActiveWorkspaceId(ws.id);
                }}
              >
                <div className="dw-project-card__head">
                  <span className="dw-project-card__badge">
                    {ws.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="dw-project-card__titles">
                    <span className="dw-type-body-m-strong">{ws.name}</span>
                    <span className="dw-type-mono-s dw-ltr dw-text-tertiary">
                      {ws.defaultPresetId}
                    </span>
                  </div>
                </div>
                <div className="dw-project-card__stats">
                  <div>
                    <span className="dw-type-title-m dw-text-warning">{needsYouRuns.length}</span>
                    <span className="dw-type-caption dw-text-tertiary">
                      {t("board.col.needsYou")}
                    </span>
                  </div>
                  <div>
                    <span className="dw-type-title-m dw-text-accent">{liveRunCount}</span>
                    <span className="dw-type-caption dw-text-tertiary">{t("status.running")}</span>
                  </div>
                  <div>
                    <span className="dw-type-title-m dw-text-success">{finishedRecent.length}</span>
                    <span className="dw-type-caption dw-text-tertiary">{t("status.done")}</span>
                  </div>
                </div>
              </button>
            ))}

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
              <span className="dw-type-body-m-strong">{t("wizard.title")}</span>
              <span className="dw-type-caption dw-text-tertiary">{t("wizard.subtitle")}</span>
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
                className="dw-health-pill"
                onClick={() => {
                  navigate({ page: "machines" });
                }}
              >
                <span
                  className="dw-health-pill__dot"
                  data-state={runner.state === "online" ? "online" : "offline"}
                />
                <span className="dw-type-caption-strong">
                  {runner.name} · {runner.state}
                </span>
              </button>
            ))}
            {accounts.map((acc) => {
              const agent = agentOfProvider(acc.provider);
              return (
                <button
                  key={acc.id}
                  type="button"
                  className="dw-health-pill"
                  onClick={() => {
                    navigate({ page: "agents" });
                  }}
                >
                  <span
                    className="dw-health-pill__dot"
                    data-state={acc.state === "active" ? "online" : "cooling"}
                  />
                  <span className="dw-type-caption-strong">
                    {agent.name} · {acc.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

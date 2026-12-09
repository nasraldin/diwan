import type { Run, Runner, UsageSummary } from "@diwan/contracts";
import {
  AgentChip,
  Banner,
  CapsuleButton,
  CountBadge,
  DigestCard,
  EmptyState,
  Icon,
  InlineAlert,
  RunRow,
  TaskCardCompact,
} from "@diwan/ui";
import { useId, useState } from "react";

import { displayText } from "./agent-text.js";
import { api, problemKey, useConnection } from "./api.js";
import { useT } from "./i18n.js";
import { agentOf, greetingKey } from "./present.js";
import { navigate } from "./route.js";
import { useShell } from "./shell/shell-context.js";
import { StartRunDialog } from "./start-run.js";
import { runCostShort, staleNotice } from "./usage-present.js";
import { AccountCard, useUsage } from "./usage-view.js";

/** "Why?" pill with the same tooltip as a locked checklist step. */
function WhyTip({ label, reason }: Readonly<{ label: string; reason: string }>): React.JSX.Element {
  const id = useId();
  return (
    <span className="dw-checklist-item__why">
      <button type="button" className="dw-checklist-item__pill" aria-describedby={id}>
        {label}
      </button>
      <span id={id} role="tooltip" className="dw-checklist-item__tooltip">
        {reason}
      </span>
    </span>
  );
}

/**
 * S01's rail, *Usage today*: one Account Meter per provider account (the Usage view's account card:
 * state, what it used today with ≈ for estimates, what is left of a subscription, and a cooling
 * account's limit with its reset time), and a way to the Usage view. Below it, *Ready queue* stays
 * locked until work items exist (DIW-209).
 */
function UsageToday({ runners }: Readonly<{ runners: Runner[] }>): React.JSX.Element {
  const { t, intl } = useT();
  const { summary, failed, loadedAt } = useUsage();
  const stale = staleNotice({ failed, loadedAt, timeZone: summary?.timeZone ?? null }, t, intl);
  return (
    <aside className="dw-page__rail" aria-labelledby="usage-today">
      <div className="dw-section__head">
        <h2 id="usage-today" className="dw-section__title">
          {t("home.usageToday")}
        </h2>
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            navigate({ page: "usage" });
          }}
        >
          {t("home.usageToday.open")}
        </CapsuleButton>
      </div>
      {stale !== null && (
        // Kept figures are said to be old, with their time (as on S08); Diwan tries again itself.
        <output className="dw-account__caption" data-tone="warning">
          {stale}
        </output>
      )}
      <UsageTodayBody
        summary={summary}
        failed={failed}
        runners={runners}
        empty={t("home.usageToday.empty")}
        error={t("usage.error.title")}
        loading={t("usage.loading")}
      />
      <ReadyQueueLocked />
    </aside>
  );
}

function ReadyQueueLocked(): React.JSX.Element {
  const { t } = useT();
  return (
    <section className="dw-ready-queue" aria-labelledby="ready-queue" data-locked="true">
      <div className="dw-section__head">
        <h2 id="ready-queue" className="dw-section__title">
          <Icon name="Lock" size={14} />
          {t("home.readyQueue")}
        </h2>
        <WhyTip label={t("home.why")} reason={t("home.readyQueue.why")} />
      </div>
      <p className="dw-type-caption dw-text-tertiary">{t("home.readyQueue.locked")}</p>
    </section>
  );
}

function UsageTodayBody({
  summary,
  failed,
  runners,
  empty,
  error,
  loading,
}: Readonly<{
  summary: UsageSummary | null;
  failed: boolean;
  runners: Runner[];
  empty: string;
  error: string;
  loading: string;
}>): React.JSX.Element {
  if (summary === null) {
    if (failed) return <output className="dw-account__caption">{error}</output>;
    return (
      <div className="dw-list" aria-busy="true">
        <span className="dw-visually-hidden">{loading}</span>
        <div className="dw-skeleton" />
      </div>
    );
  }
  if (summary.accounts.length === 0) {
    return <p className="dw-account__caption">{empty}</p>;
  }
  return (
    <>
      {summary.accounts.map((each) => (
        <AccountCard
          key={each.account.id}
          usage={each}
          runners={runners}
          asOf={summary.asOf}
          timeZone={summary.timeZone}
        />
      ))}
    </>
  );
}

export interface HomeProps {
  ownerName: string;
  /** Active runs; null while loading. */
  runs: Run[] | null;
  failed: boolean;
  onRetry: () => void;
  runners: Runner[];
}

/**
 * S01 Home (Figma 01 · Home, `79:2`): greeting, Needs you, Running now, Since you last looked,
 * and the rail. Approvals, agent questions, the Manager digest and the Ready queue wait on their
 * own tasks — those spots stay empty or locked with the reason, with no fake actions.
 */
export function Home({
  ownerName,
  runs,
  failed,
  onRetry,
  runners,
}: Readonly<HomeProps>): React.JSX.Element {
  const { t, intl } = useT();
  const shell = useShell();
  const connection = useConnection();
  const [starting, setStarting] = useState(false);
  // A message key, translated when shown, so it follows a live language switch.
  const [problem, setProblem] = useState<string | null>(null);
  const online = runners.filter((runner) => runner.state === "online").length;
  const running = runs?.filter((run) => run.state !== "paused").length ?? 0;
  const { needsYouRuns: needsYou, attentionStatus } = shell;
  const completedRecent = shell.recentRuns.filter(
    (r) => r.state === "succeeded" || r.state === "handed_off",
  );
  const pause = async (run: Run) => {
    setProblem(null);
    try {
      await api.pauseRun(run.id);
    } catch (error) {
      setProblem(problemKey(error));
    }
  };
  return (
    <>
      <div className="dw-page">
        <div className="dw-page__main">
          <div className="dw-heading">
            <h1 className="dw-title-xl">{t(greetingKey(new Date()), { name: ownerName })}</h1>
            <p className="dw-subtitle">{t("home.summary", { running, machines: online })}</p>
          </div>
          {shell.globalPaused && (
            <Banner
              tone="Warning"
              title={t("home.paused.title")}
              body={t("home.paused.body")}
              action={{
                label: t("shell.resumeAll"),
                onClick: () => {
                  shell.setPauseConfirmOpen(true);
                },
              }}
            />
          )}
          {!connection.connected && (
            <Banner
              tone="Offline"
              title={
                connection.lastSynced === null
                  ? t("home.offline.reconnecting")
                  : t("home.offline.title", {
                      time: new Intl.DateTimeFormat(intl, {
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      }).format(connection.lastSynced),
                    })
              }
              body={t("home.offline.body")}
            />
          )}
          <section className="dw-section" aria-labelledby="needs-you">
            <div className="dw-section__head">
              <h2 id="needs-you" className="dw-section__title">
                {t("home.needsYou")}
                {needsYou.length > 0 && (
                  <CountBadge count={String(needsYou.length)} tone="Attention" />
                )}
              </h2>
              {needsYou.length === 0 && attentionStatus === "ready" && (
                <WhyTip label={t("home.why")} reason={t("home.needsYou.approvalsWhy")} />
              )}
            </div>
            {attentionStatus === "error" && (
              <InlineAlert
                tone="Error"
                title={t("home.loadFailed")}
                primary={{ label: t("controlPlane.action.retry"), onClick: shell.refresh }}
              />
            )}
            {attentionStatus === "loading" && needsYou.length === 0 && (
              <p role="status">{t("common.loading")}</p>
            )}
            {attentionStatus === "ready" && connection.connected && needsYou.length === 0 && (
              <EmptyState
                icon="Check"
                title={t("home.allClear.title")}
                body={t("home.allClear.body", { agents: Math.max(running, 0) })}
                action={
                  <CapsuleButton
                    variant="Prominent"
                    onClick={() => {
                      navigate({ page: "board" });
                    }}
                  >
                    {t("home.allClear.openBoard")}
                  </CapsuleButton>
                }
              />
            )}
            {needsYou.length > 0 && (
              <div className="dw-list">
                {needsYou.map((run) => {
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
            )}
          </section>
          <section className="dw-section" aria-labelledby="running-now">
            <div className="dw-section__head">
              <h2 id="running-now" className="dw-section__title">
                {t("home.runningNow")}
                {runs !== null && runs.length > 0 && <CountBadge count={String(runs.length)} />}
              </h2>
              {runs !== null && runs.length > 0 && (
                <CapsuleButton
                  variant="Plain"
                  onClick={() => {
                    setStarting(true);
                  }}
                >
                  {t("home.startRun")}
                </CapsuleButton>
              )}
            </div>
            {problem !== null && <InlineAlert tone="Error" title={t(problem)} />}
            <RunningNowBody
              runs={runs}
              failed={failed}
              onRetry={onRetry}
              onStart={() => {
                setStarting(true);
              }}
              onPause={(run) => {
                void pause(run);
              }}
            />
          </section>
          {completedRecent.length > 0 && (
            <section className="dw-section" aria-labelledby="since-last">
              <div className="dw-section__head">
                <h2 id="since-last" className="dw-section__title">
                  {t("home.sinceYouLastLooked")}
                </h2>
              </div>
              <DigestCard
                summary={t("home.recentFinished.summary", { count: completedRecent.length })}
                byline={t("home.recentFinished.byline")}
                actionLabel={t("nav.usage")}
                onAction={() => {
                  navigate({ page: "usage" });
                }}
              >
                {completedRecent.slice(0, 3).map((run) => {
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
        </div>
        <UsageToday runners={runners} />
      </div>
      <StartRunDialog open={starting} onOpenChange={setStarting} runners={runners} />
    </>
  );
}

function runRowState(run: Run): "Paused" | "Waiting" | "Queued" | "Running" {
  if (run.state === "paused" || run.state === "rate_limited") return "Paused";
  if (run.state === "waiting") return "Waiting";
  if (run.state === "queued" || run.state === "starting") return "Queued";
  return "Running";
}

function RunningNowBody({
  runs,
  failed,
  onRetry,
  onStart,
  onPause,
}: Readonly<{
  runs: Run[] | null;
  failed: boolean;
  onRetry: () => void;
  onStart: () => void;
  onPause: (run: Run) => void;
}>): React.JSX.Element {
  const { t } = useT();
  if (failed && runs === null) {
    return (
      <InlineAlert
        tone="Error"
        title={t("home.loadFailed")}
        primary={{ label: t("controlPlane.action.retry"), onClick: onRetry }}
      />
    );
  }
  if (runs === null) {
    return (
      <div className="dw-list" aria-busy="true">
        <div className="dw-skeleton" />
        <div className="dw-skeleton" />
      </div>
    );
  }
  if (runs.length === 0) {
    return (
      <EmptyState
        icon="Play"
        title={t("home.empty.title")}
        body={t("home.empty.body")}
        action={
          <CapsuleButton variant="Prominent" onClick={onStart}>
            {t("home.startRun")}
          </CapsuleButton>
        }
      />
    );
  }
  return (
    <div className="dw-list">
      {runs.map((run) => {
        const agent = agentOf(run.adapter);
        const state = runRowState(run);
        let activity: string;
        if (run.activity !== "") activity = displayText(run.activity);
        else activity = t(state === "Paused" ? "status.paused" : "run.activity.starting");
        return (
          <RunRow
            key={run.id}
            state={state}
            agent={<AgentChip provider={agent.provider} agentName={agent.name} />}
            taskKey={run.taskKey}
            title={displayText(run.title)}
            activity={activity}
            criteria={run.criteriaProgress.total > 0 ? run.criteriaProgress : null}
            cost={runCostShort(run.usage, t)}
            onOpen={() => {
              navigate({ page: "run", runId: run.id });
            }}
            control={
              state === "Running" || state === "Waiting"
                ? {
                    label: t("run.pauseNamed", { title: run.title }),
                    onClick: () => {
                      onPause(run);
                    },
                  }
                : undefined
            }
          />
        );
      })}
    </div>
  );
}

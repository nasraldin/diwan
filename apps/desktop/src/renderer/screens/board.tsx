import type { Run } from "@diwan/contracts";
import {
  CapsuleButton,
  CountBadge,
  EmptyState,
  InlineAlert,
  SideSheetShell,
  StatusBadge,
  Tabs,
  Tag,
  TaskCard,
  type TaskCardState,
  TimelineEvent,
} from "@diwan/ui";
import { useMemo, useState } from "react";

import { api, problemKey, useRunEvents } from "../api.js";
import { displayText } from "../agent-text.js";
import { useT } from "../i18n.js";
import { agentOf, badgeOf, isLive } from "../present.js";
import { navigate } from "../route.js";
import { useShell } from "../shell/shell-context.js";
import { timelineOf } from "../timeline.js";
import { formatCost } from "../usage-present.js";

function mapRunToCardState(run: Run): TaskCardState {
  switch (run.state) {
    case "waiting":
      return "needs-you";
    case "failed":
      return "failed";
    case "running":
    case "starting":
      return "running";
    case "paused":
    case "rate_limited":
    case "queued":
      return "queued";
    case "succeeded":
      return "done";
    case "handed_off":
      return "handoff";
    case "cancelled":
      return "blocked";
  }
}

function RunSheetBody({
  run,
  onActionDone,
}: Readonly<{
  run: Run;
  onActionDone: () => void;
}>): React.JSX.Element {
  const { t, intl } = useT();
  const events = useRunEvents(run.id);
  const timeline = timelineOf(events, t, intl);
  const badge = badgeOf(run.state);
  const cost = formatCost(run.usage);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const act = async (fn: (id: string) => Promise<Run>) => {
    setBusy(true);
    setProblem(null);
    try {
      await fn(run.id);
      onActionDone();
    } catch (error) {
      setProblem(problemKey(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dw-sheet-stack">
      <div className="dw-sheet-meta-row">
        <StatusBadge status={badge.status} label={t(badge.key)} />
        <Tag tone="neutral">{agentOf(run.adapter).name}</Tag>
        <span className="dw-type-mono-s dw-ltr dw-text-secondary">{displayText(run.branch)}</span>
        {cost && <span className="dw-type-mono-s dw-ltr">{cost}</span>}
      </div>

      {problem !== null && <InlineAlert tone="Error" title={t("common.error")} body={t(problem)} />}
      <div className="dw-row-gap-8">
        {isLive(run) && (
          <CapsuleButton
            variant="Glass"
            size="MD"
            disabled={busy}
            onClick={() => void act(api.pauseRun)}
          >
            {t("run.action.pause")}
          </CapsuleButton>
        )}
        {run.state === "paused" && (
          <CapsuleButton
            variant="Prominent"
            size="MD"
            disabled={busy}
            onClick={() => void act(api.resumeRun)}
          >
            {t("run.action.resume")}
          </CapsuleButton>
        )}
        {(isLive(run) || run.state === "paused" || run.state === "waiting") && (
          <CapsuleButton
            variant="Plain"
            size="MD"
            disabled={busy}
            onClick={() => void act(api.stopRun)}
          >
            {t("run.action.stop")}
          </CapsuleButton>
        )}
      </div>

      <ul className="dw-timeline">
        {timeline.length === 0 ? (
          <p className="dw-type-body-s dw-text-secondary">{t("run.timeline.empty")}</p>
        ) : (
          timeline.map((item, idx) => (
            <TimelineEvent
              key={item.key}
              kind={item.kind}
              title={item.title}
              detail={item.detail}
              time={item.time}
              showLine={idx < timeline.length - 1}
            />
          ))
        )}
      </ul>
    </div>
  );
}

/** S02 Board + S03 Task Detail side sheet, driven strictly from real live & recent runs. */
export function BoardScreen(): React.JSX.Element {
  const { t } = useT();
  const { runs, recentRuns, setStartRunOpen, refresh } = useShell();
  const [view, setView] = useState<"board" | "list">("board");
  const [adapterFilter, setAdapterFilter] = useState<string>("all");
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const allRuns = useMemo(() => {
    const map = new Map<string, Run>();
    for (const r of recentRuns) map.set(r.id, r);
    for (const r of runs ?? []) map.set(r.id, r);
    const list = [...map.values()];
    if (adapterFilter === "all") return list;
    return list.filter((r) => r.adapter === adapterFilter);
  }, [runs, recentRuns, adapterFilter]);

  const adapters = useMemo(
    () => [...new Set([...(runs ?? []), ...recentRuns].map((r) => r.adapter))],
    [runs, recentRuns],
  );

  const columns: readonly {
    id: string;
    label: string;
    tone: "neutral" | "running" | "warning" | "success" | "danger";
    items: Run[];
  }[] = [
    {
      id: "queued",
      label: t("board.col.ready"),
      tone: "neutral",
      items: allRuns.filter((r) => r.state === "queued" || r.state === "starting"),
    },
    {
      id: "running",
      label: t("board.col.inProgress"),
      tone: "running",
      items: allRuns.filter((r) => r.state === "running"),
    },
    {
      id: "needsYou",
      label: t("board.col.needsYou"),
      tone: "warning",
      items: allRuns.filter(
        (r) =>
          r.state === "waiting" ||
          r.state === "paused" ||
          r.state === "rate_limited" ||
          r.state === "failed",
      ),
    },
    {
      id: "done",
      label: t("board.col.done"),
      tone: "success",
      items: allRuns.filter(
        (r) => r.state === "succeeded" || r.state === "handed_off" || r.state === "cancelled",
      ),
    },
  ];

  const selectedRun = allRuns.find((r) => r.id === selectedRunId) ?? null;
  const hasRuns = allRuns.length > 0;

  return (
    <>
      <div className="dw-board-page">
        <header className="dw-board-header">
          <div className="dw-board-header__left">
            <h1 className="dw-type-title-m">{t("nav.board")}</h1>
            <Tabs<"board" | "list" | "specifications" | "security" | "operations">
              idPrefix="board-view"
              label={t("nav.board")}
              selected={view}
              onSelect={(next) => {
                if (next === "board" || next === "list") setView(next);
                else navigate({ page: "workflow", screen: next });
              }}
              items={[
                { id: "board", label: t("board.view.board") },
                { id: "list", label: t("board.view.list") },
                { id: "specifications", label: t("lifecycle.spec.title") },
                { id: "security", label: t("lifecycle.security.title") },
                { id: "operations", label: t("lifecycle.ops.title") },
              ]}
            />
            {adapters.length > 0 && (
              <div className="dw-board-filters">
                <button
                  type="button"
                  className="dw-filter-chip"
                  data-active={adapterFilter === "all" ? "true" : undefined}
                  onClick={() => {
                    setAdapterFilter("all");
                  }}
                >
                  {t("inbox.filter.all")}
                </button>
                {adapters.map((adapter) => (
                  <button
                    key={adapter}
                    type="button"
                    className="dw-filter-chip"
                    data-active={adapterFilter === adapter ? "true" : undefined}
                    onClick={() => {
                      setAdapterFilter(adapter);
                    }}
                  >
                    {agentOf(adapter).name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="dw-row-gap-8">
            <CapsuleButton
              variant="Glass"
              icon="Sparkle"
              onClick={() => {
                navigate({ page: "workflow", screen: "plan-feature" });
              }}
            >
              {t("dashboardPreview.planAction")}
            </CapsuleButton>
            <CapsuleButton
              variant="Prominent"
              size="MD"
              icon="Plus"
              onClick={() => {
                setStartRunOpen(true);
              }}
            >
              {t("home.startRun")}
            </CapsuleButton>
          </div>
        </header>

        <InlineAlert tone="Info" title={t("board.runsBackedNotice")} />

        {!hasRuns && (
          <EmptyState
            icon="Board"
            title={t("board.empty.title")}
            body={t("board.empty.body")}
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
        )}
        {hasRuns && view === "board" && (
          <div className="dw-board-columns">
            {columns.map((col) => (
              <section key={col.id} className="dw-board-column">
                <div className="dw-board-column__head">
                  <span className="dw-board-column__dot" data-tone={col.tone} />
                  <h2 className="dw-type-body-m-strong">{col.label}</h2>
                  <CountBadge count={String(col.items.length)} tone="Neutral" />
                </div>
                <div className="dw-board-column__cards">
                  {col.items.map((run) => {
                    const agent = agentOf(run.adapter);
                    const badge = badgeOf(run.state);
                    const cost = formatCost(run.usage);
                    return (
                      <TaskCard
                        key={run.id}
                        taskKey={run.taskKey}
                        title={displayText(run.title)}
                        state={mapRunToCardState(run)}
                        stateLabel={t(badge.key)}
                        agentName={agent.name}
                        agentProvider={agent.provider}
                        {...(run.criteriaProgress.total > 0
                          ? {
                              progress: run.criteriaProgress.met / run.criteriaProgress.total,
                            }
                          : {})}
                        {...(cost ? { meta: cost } : {})}
                        onClick={() => {
                          setSelectedRunId(run.id);
                        }}
                      />
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
        {hasRuns && view === "list" && (
          <div className="dw-board-list">
            {allRuns.map((run) => {
              const agent = agentOf(run.adapter);
              const badge = badgeOf(run.state);
              return (
                <TaskCard
                  key={run.id}
                  taskKey={run.taskKey}
                  title={displayText(run.title)}
                  state={mapRunToCardState(run)}
                  stateLabel={t(badge.key)}
                  agentName={agent.name}
                  agentProvider={agent.provider}
                  {...(run.folder ? { meta: run.folder } : {})}
                  onClick={() => {
                    setSelectedRunId(run.id);
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      <SideSheetShell
        open={selectedRun !== null}
        onClose={() => {
          setSelectedRunId(null);
        }}
        {...(selectedRun?.taskKey !== undefined ? { itemKey: selectedRun.taskKey } : {})}
        title={selectedRun ? displayText(selectedRun.title) : ""}
        openFullLabel={t("board.sheet.openFull")}
        closeLabel={t("common.close")}
        {...(selectedRun !== null
          ? {
              onOpenFull: () => {
                const target = selectedRun.id;
                setSelectedRunId(null);
                navigate({ page: "run", runId: target });
              },
            }
          : {})}
      >
        {selectedRun !== null && (
          <RunSheetBody key={selectedRun.id} run={selectedRun} onActionDone={refresh} />
        )}
      </SideSheetShell>
    </>
  );
}

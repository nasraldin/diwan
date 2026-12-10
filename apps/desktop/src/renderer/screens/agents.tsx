import type { RunnerEnrollment } from "@diwan/contracts";
import {
  AgentChip,
  Avatar,
  CapsuleButton,
  CountBadge,
  EmptyState,
  InlineAlert,
  RunRow,
  SectionHeader,
  SegmentedControl,
  StatusBadge,
  Tabs,
  Tag,
} from "@diwan/ui";
import { useMemo, useState } from "react";

import { api, problemKey } from "../api.js";
import { displayText } from "../agent-text.js";
import { useT } from "../i18n.js";
import { agentOf, agentOfProvider, isLive } from "../present.js";
import { navigate } from "../route.js";
import { useShell } from "../shell/shell-context.js";
import { runCostShort } from "../usage-present.js";

/** S07 · Agents, providers & runners screen. */
export function AgentsScreen(): React.JSX.Element {
  const { t } = useT();
  const { runs, recentRuns, runners, accounts, setStartRunOpen, refresh, showToast } = useShell();
  const [filter, setFilter] = useState<"all" | "active" | "recent">("all");
  const [enrollment, setEnrollment] = useState<RunnerEnrollment | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visibleRuns = useMemo(() => {
    const active = runs ?? [];
    if (filter === "active") return active;
    if (filter === "recent") return recentRuns;
    const map = new Map(recentRuns.map((r) => [r.id, r]));
    for (const r of active) map.set(r.id, r);
    return [...map.values()];
  }, [runs, recentRuns, filter]);

  const groupedByAdapter = useMemo(() => {
    const map = new Map<string, typeof visibleRuns>();
    for (const run of visibleRuns) {
      const list = map.get(run.adapter) ?? [];
      list.push(run);
      map.set(run.adapter, list);
    }
    return [...map.entries()];
  }, [visibleRuns]);

  const togglePause = async (runId: string, paused: boolean) => {
    setBusyId(runId);
    try {
      await (paused ? api.resumeRun(runId) : api.pauseRun(runId));
      refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleEnroll = async () => {
    try {
      const created = await api.createRunnerEnrollment();
      setEnrollment(created);
    } catch (err) {
      showToast(t(problemKey(err)));
    }
  };

  return (
    <div className="dw-agents-page">
      <header className="dw-agents-page__head">
        <div className="dw-row-gap-12">
          <h1 className="dw-type-title-l">{t("nav.agents")}</h1>
          <SegmentedControl
            name="agents-filter"
            value={filter}
            onChange={(val) => {
              setFilter(val);
            }}
            options={[
              { value: "all", label: t("inbox.filter.all") },
              { value: "active", label: t("agents.filter.active") },
              { value: "recent", label: t("agents.filter.recent") },
            ]}
          />
        </div>
        <div className="dw-row-gap-8">
          <CapsuleButton
            variant="Glass"
            size="MD"
            icon="Server"
            onClick={() => void handleEnroll()}
          >
            {t("machines.addMachine")}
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

      <Tabs
        idPrefix="agents-views"
        label={t("nav.agents")}
        selected="live"
        onSelect={(id) => {
          if (id !== "live") navigate({ page: "workflow", screen: id });
        }}
        items={[
          { id: "live", label: t("management.agents.live") },
          { id: "agent-profiles", label: t("management.agents.profiles") },
          { id: "agent-accounts", label: t("management.agents.accounts") },
          { id: "agent-runners", label: t("management.agents.runners") },
          { id: "automations", label: t("management.agents.automations") },
          { id: "performance", label: t("management.agents.performance") },
        ]}
      />
      {enrollment !== null && (
        <InlineAlert tone="Info" title={t("machines.enrollmentCreated")} body={enrollment.token} />
      )}

      <section className="dw-agents-page__section">
        <SectionHeader label={t("prefs.nav.providerAccounts")} />
        {accounts.length === 0 ? (
          <EmptyState
            icon="Agent"
            title={t("agents.noAccounts.title")}
            body={t("agents.noAccounts.body")}
          />
        ) : (
          <div className="dw-agents-accounts-grid">
            {accounts.map((acc) => {
              const agent = agentOfProvider(acc.provider);
              const machine = runners.find((r) => r.id === acc.runnerId);
              return (
                <article key={acc.id} className="dw-agent-account-card">
                  <div className="dw-row-gap-10">
                    <Avatar provider={agent.provider} size="MD" />
                    <div className="dw-agent-account-card__titles">
                      <span className="dw-type-body-m-strong">{agent.name}</span>
                      <span className="dw-type-caption dw-text-secondary">
                        {acc.label} {machine ? `· ${machine.name}` : ""}
                      </span>
                    </div>
                    <StatusBadge
                      status={
                        acc.state === "active"
                          ? "Active"
                          : acc.state === "cooling"
                            ? "Cooling"
                            : acc.state === "exhausted"
                              ? "Exhausted"
                              : "Failed"
                      }
                      label={acc.state}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="dw-agents-page__section">
        <SectionHeader label={t("shell.machines")} />
        {runners.length === 0 ? (
          <EmptyState
            icon="Server"
            title={t("machines.empty")}
            body={t("prefs.machines.subtitle")}
          />
        ) : (
          <div className="dw-health-pills">
            {runners.map((runner) => {
              const count = (runs ?? []).filter(
                (r) => r.runnerId === runner.id && isLive(r),
              ).length;
              return (
                <div key={runner.id} className="dw-health-pill">
                  <span
                    className="dw-health-pill__dot"
                    data-state={runner.state === "online" ? "online" : "offline"}
                  />
                  <span className="dw-type-caption-strong">
                    {runner.name} · {runner.os}
                  </span>
                  <Tag tone="neutral">{t("runner.runs", { count })}</Tag>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="dw-agents-page__section">
        {groupedByAdapter.length === 0 ? (
          <EmptyState
            icon="Agent"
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
          groupedByAdapter.map(([adapter, list]) => {
            const info = agentOf(adapter);
            const liveInGroup = list.filter(isLive).length;
            return (
              <div key={adapter} className="dw-agents-group">
                <div className="dw-row-gap-8">
                  <SectionHeader label={info.name} />
                  <CountBadge
                    count={String(liveInGroup > 0 ? liveInGroup : list.length)}
                    tone="Neutral"
                  />
                </div>
                <div className="dw-list">
                  {list.map((run) => {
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
                        agent={<AgentChip provider={info.provider} agentName={info.name} />}
                        taskKey={run.taskKey}
                        title={displayText(run.title)}
                        activity={
                          run.activity !== ""
                            ? displayText(run.activity)
                            : t(`run.state.${run.state}`, { defaultValue: run.state })
                        }
                        criteria={run.criteriaProgress.total > 0 ? run.criteriaProgress : null}
                        cost={runCostShort(run.usage, t)}
                        onOpen={() => {
                          navigate({ page: "run", runId: run.id });
                        }}
                        control={
                          busyId !== run.id && (isLive(run) || run.state === "paused")
                            ? {
                                label: t(
                                  run.state === "paused" ? "run.action.resume" : "run.action.pause",
                                ),
                                onClick: () => void togglePause(run.id, run.state === "paused"),
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

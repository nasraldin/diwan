import type { Run, RunEvent, Runner } from "@diwan/contracts";
import {
  AgentChip,
  Banner,
  CapsuleButton,
  CriteriaProgress,
  Icon,
  InlineAlert,
  KeyValueRow,
  StatusBadge,
  Tabs,
  TimelineEvent,
} from "@diwan/ui";
import { type ReactNode, useEffect, useState } from "react";

import { api, problemKey, useLoad, useRunEvents, useServerEvents } from "./api.js";
import { useT } from "./i18n.js";
import {
  agentOf,
  badgeOf,
  formatCost,
  formatElapsed,
  formatTime,
  isActive,
  isLive,
  runErrorKey,
} from "./present.js";
import { navigate } from "./route.js";
import { AppShell } from "./shell/app-shell.js";
import { TerminalView } from "./terminal-view.js";

type Tab = "timeline" | "terminal" | "files";

/**
 * The time for a run's elapsed time: ticks once a second while it is live, and is taken afresh
 * whenever that changes, so a run that was paused or opened while paused doesn't show the
 * moment the page first loaded.
 */
function useNow(live: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!live) return;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [live]);
  return now;
}

type Translate = (key: string, values?: Record<string, unknown>) => string;

/**
 * A run error in the page's language: the desktop's own text for a failure code it knows;
 * otherwise a general sentence, with the original English under Details, kept left to right as
 * its own block so its punctuation stays in place.
 */
export function RunErrorText({
  payload,
  t,
}: {
  payload: Extract<RunEvent, { type: "error" }>["payload"];
  t: Translate;
}): React.JSX.Element {
  const key = runErrorKey(payload.code);
  if (key !== null) return <span>{t(key)}</span>;
  return (
    <span className="dw-run-error">
      <span>{t("run.error.unknown")}</span>
      <details className="dw-run-error__details">
        <summary>{t("run.error.details")}</summary>
        <div className="dw-run-error__text" dir="ltr" lang="en">
          {payload.message}
        </div>
      </details>
    </span>
  );
}

/** Agent text (titles, summaries) in either language: its own direction, isolated. */
const free = (text: string) => <bdi>{text}</bdi>;

/** One timeline row per run event, in plain language (U3); usage is not a step. */
function timelineOf(
  events: readonly RunEvent[],
  t: Translate,
  intl: string,
): {
  key: number;
  kind: "Step" | "Tool" | "Test";
  title: ReactNode;
  detail?: ReactNode;
  time: string;
}[] {
  const rows = [];
  for (const event of events) {
    const time = formatTime(event.at, intl);
    const ltr = (text: string) => <bdi dir="ltr">{text}</bdi>;
    const row = (kind: "Step" | "Tool" | "Test", title: ReactNode, detail?: ReactNode) => ({
      key: event.seq,
      kind,
      title,
      time,
      ...(detail === undefined ? {} : { detail }),
    });
    switch (event.type) {
      case "started":
        rows.push(
          row(
            "Step",
            t("run.event.started"),
            ltr(`${event.payload.adapter} ${event.payload.adapterVersion}`),
          ),
        );
        break;
      case "activity":
        rows.push(row("Step", free(event.payload.summary)));
        break;
      case "tool_call":
        rows.push(row("Tool", free(event.payload.summary), ltr(event.payload.tool)));
        break;
      case "command":
        rows.push(row("Tool", t("run.event.command"), ltr(event.payload.command)));
        break;
      case "file_changed":
        rows.push(
          row("Step", t(`run.event.file.${event.payload.change}`), ltr(event.payload.path)),
        );
        break;
      case "question":
        rows.push(row("Step", t("run.event.question"), free(event.payload.text)));
        break;
      case "rate_limited":
        rows.push(row("Step", t("run.event.rateLimited")));
        break;
      case "checkpoint":
        rows.push(row("Step", t("run.event.checkpoint"), ltr(event.payload.sha.slice(0, 7))));
        break;
      case "paused":
        rows.push(row("Step", t("run.event.paused")));
        break;
      case "finished":
        rows.push(row("Step", t(`run.event.finished.${event.payload.outcome}`)));
        break;
      case "error":
        rows.push(
          row("Step", t("run.event.error"), <RunErrorText payload={event.payload} t={t} />),
        );
        break;
      case "usage":
        break;
    }
  }
  return rows;
}

/** The files the run changed, last change first per path. */
function filesOf(events: readonly RunEvent[]): { path: string; change: string }[] {
  const files = new Map<string, string>();
  for (const event of events) {
    if (event.type === "file_changed") files.set(event.payload.path, event.payload.change);
  }
  return [...files].map(([path, change]) => ({ path, change }));
}

/**
 * S04 Run (DIW-113): header with Pause and Stop, title, summary strip, Timeline · Terminal
 * (xterm.js) · Files changed, run details; the Paused and Failed states.
 */
export function RunView({
  runId,
  runners,
  activeRuns,
}: {
  runId: string;
  runners: Runner[];
  activeRuns: Run[];
}): React.JSX.Element {
  const { t, intl } = useT();
  const [loaded, reload] = useLoad(() => api.getRun(runId), [runId]);
  const [run, setRun] = useState<Run | null>(null);
  const [tab, setTab] = useState<Tab>("timeline");
  const [busy, setBusy] = useState(false);
  // A message key, translated when shown, so it follows a live language switch.
  const [problem, setProblem] = useState<string | null>(null);
  const events = useRunEvents(runId);
  useEffect(() => {
    setRun(loaded.status === "ready" ? loaded.data : null);
  }, [loaded]);
  useServerEvents((event) => {
    if (event.type === "run.updated" && event.payload.id === runId) setRun(event.payload);
  });
  const now = useNow(run !== null && isLive(run));

  const act = async (action: () => Promise<Run>, open = false) => {
    setBusy(true);
    setProblem(null);
    try {
      const next = await action();
      if (open && next.id !== runId) navigate({ page: "run", runId: next.id });
      else setRun(next);
    } catch (error) {
      setProblem(problemKey(error));
    } finally {
      setBusy(false);
    }
  };

  const trail = [
    t("nav.home"),
    run === null ? (
      ""
    ) : (
      <bdi dir="ltr" key="key">
        {run.taskKey}
      </bdi>
    ),
    t("glossary.run"),
  ];
  if (run === null) {
    return (
      <AppShell trail={trail} runners={runners} runs={activeRuns} home={false}>
        <div className="dw-page">
          <div className="dw-page__main">
            {loaded.status === "error" ? (
              <InlineAlert
                tone="Error"
                title={t(`error.${loaded.error.code}`)}
                primary={{ label: t("controlPlane.action.retry"), onClick: reload }}
              />
            ) : (
              <div className="dw-list" aria-busy="true">
                <div className="dw-skeleton" />
                <div className="dw-skeleton" />
              </div>
            )}
          </div>
        </div>
      </AppShell>
    );
  }

  const agent = agentOf(run.adapter);
  const badge = badgeOf(run.state);
  const runner = runners.find((each) => each.id === run.runnerId);
  const ended = !isActive(run);
  const paused = run.state === "paused";
  const failed = run.state === "failed";
  const started = run.startedAt === null ? null : Date.parse(run.startedAt);
  // A live run counts up; an ended one stops at its end; a paused one at its last event.
  const lastEventAt = events.at(-1)?.at;
  const until =
    run.endedAt !== null
      ? Date.parse(run.endedAt)
      : !isLive(run) && lastEventAt !== undefined
        ? Date.parse(lastEventAt)
        : now;
  const elapsed = started === null ? 0 : Math.max(0, until - started);
  const timeline = timelineOf(events, t, intl);
  const files = filesOf(events);
  // When the account's limit resets, if the provider said (the latest rate_limited event).
  const limitResetAt =
    [...events]
      .reverse()
      .find(
        (event): event is Extract<RunEvent, { type: "rate_limited" }> =>
          event.type === "rate_limited",
      )?.payload.resetAt ?? null;
  const lastError = [...events]
    .reverse()
    .find((event): event is Extract<RunEvent, { type: "error" }> => event.type === "error");
  const status = ended
    ? t("run.terminal.ended", {
        time: formatTime(run.endedAt ?? run.startedAt ?? new Date().toISOString(), intl),
      })
    : t("run.terminal.live", { adapter: run.adapter, branch: run.branch });

  return (
    <AppShell trail={trail} runners={runners} runs={activeRuns} home={false}>
      {/* S04 layout: the header, title and summary span both columns; the rail starts below. */}
      <div className="dw-run">
        <div className="dw-run__top">
          <div className="dw-run-header">
            <div className="dw-run-header__start">
              <AgentChip provider={agent.provider} agentName={agent.name} />
              <StatusBadge status={badge.status} label={t(badge.key)} />
            </div>
            <div className="dw-run-header__end">
              <bdi className="dw-mono dw-run-header__elapsed" dir="ltr">
                {formatElapsed(elapsed)}
              </bdi>
              <bdi className="dw-mono" dir="ltr">
                {formatCost(run.usage.costUsd)}
              </bdi>
              {!ended && !paused && (
                <CapsuleButton disabled={busy} onClick={() => void act(() => api.pauseRun(run.id))}>
                  {t("run.pause")}
                </CapsuleButton>
              )}
              {!ended && (
                <CapsuleButton disabled={busy} onClick={() => void act(() => api.stopRun(run.id))}>
                  {t("run.stop")}
                </CapsuleButton>
              )}
            </div>
          </div>
          <h1 className="dw-run-title">
            <bdi className="dw-run-title__key" dir="ltr">
              {run.taskKey}
            </bdi>
            <bdi>{run.title}</bdi>
          </h1>
          <div className="dw-summary-strip">
            <span className="dw-summary-strip__activity">
              <Icon className="dw-icon-muted" name="Sparkle" size={16} />
              <span>
                {paused
                  ? t(`run.paused.summary.${run.pauseReason ?? "requested"}`)
                  : run.activity !== ""
                    ? free(run.activity)
                    : t(ended ? badge.key : "run.activity.starting")}
              </span>
            </span>
            {run.criteriaProgress.total > 0 && (
              <CriteriaProgress
                met={run.criteriaProgress.met}
                total={run.criteriaProgress.total}
                label={t("run.criteria", run.criteriaProgress)}
              />
            )}
            {run.checkpointSha !== null && (
              <span className="dw-summary-strip__item">
                {t("run.checkpoint")}
                <bdi className="dw-mono" dir="ltr">
                  {run.checkpointSha.slice(0, 7)}
                </bdi>
              </span>
            )}
            {runner !== undefined && (
              <span className="dw-summary-strip__item">
                <Icon
                  className="dw-icon-muted"
                  name={runner.os === "macos" ? "Laptop" : "Server"}
                  size={16}
                />
                {runner.name}
              </span>
            )}
          </div>
        </div>
        <div className="dw-page">
          <div className="dw-page__main">
            <div className="dw-run-body">
              {problem !== null && <InlineAlert tone="Error" title={t(problem)} />}
              <Tabs<Tab>
                label={t("glossary.run")}
                idPrefix="run"
                selected={tab}
                onSelect={setTab}
                items={[
                  { id: "timeline", label: t("run.tab.timeline") },
                  { id: "terminal", label: t("run.tab.terminal") },
                  {
                    id: "files",
                    label: t("run.tab.files"),
                    ...(files.length > 0 ? { count: String(files.length) } : {}),
                  },
                ]}
              />
              <div
                className="dw-run-panel"
                role="tabpanel"
                id={`run-panel-${tab}`}
                aria-labelledby={`run-tab-${tab}`}
              >
                {/* As in the S04 Paused frame: under the tabs, on every tab. */}
                {paused && (
                  <Banner
                    tone="Warning"
                    title={t("run.paused.title")}
                    body={
                      run.pauseReason === "rate_limited" && limitResetAt !== null
                        ? t("run.paused.reason.rateLimitedUntil", {
                            time: formatTime(limitResetAt, intl),
                          })
                        : t(`run.paused.reason.${run.pauseReason ?? "requested"}`)
                    }
                    action={
                      // A machine removed from Diwan can't continue it: Stop is what is left.
                      run.pauseReason === "machine_revoked"
                        ? undefined
                        : {
                            label: t("run.resume"),
                            disabled: busy,
                            onClick: () => void act(() => api.resumeRun(run.id), true),
                          }
                    }
                  />
                )}
                {run.state === "handed_off" && (
                  <Banner tone="Warning" title={t("run.handedOff.title")} />
                )}
                {/* As in the S04 Failed frame: the error under the tabs, the log tail on Timeline. */}
                {failed && (
                  <InlineAlert
                    tone="Error"
                    title={t("run.failed.title")}
                    body={
                      lastError === undefined ? (
                        t("run.failed.body")
                      ) : (
                        <RunErrorText payload={lastError.payload} t={t} />
                      )
                    }
                    primary={{
                      label: t("run.retry"),
                      disabled: busy,
                      onClick: () => void act(() => api.resumeRun(run.id), true),
                    }}
                  />
                )}
                {failed && tab === "timeline" && (
                  <TerminalView events={events} live={false} status={status} tail={20} />
                )}
                {!failed &&
                  tab === "timeline" &&
                  (timeline.length === 0 ? (
                    <p className="dw-empty-note">{t("run.timeline.empty")}</p>
                  ) : (
                    <ol className="dw-timeline">
                      {timeline.map((row, index) => (
                        <TimelineEvent
                          key={row.key}
                          kind={row.kind}
                          title={row.title}
                          time={row.time}
                          detail={row.detail}
                          showLine={index < timeline.length - 1}
                        />
                      ))}
                    </ol>
                  ))}
                {tab === "terminal" && (
                  <TerminalView events={events} live={!ended} status={status} />
                )}
                {tab === "files" &&
                  (files.length === 0 ? (
                    <p className="dw-empty-note">{t("run.files.empty")}</p>
                  ) : (
                    <ul className="dw-files">
                      {files.map((file) => (
                        <li key={file.path}>
                          <bdi className="dw-mono" dir="ltr">
                            {file.path}
                          </bdi>
                          <span className="dw-files__change">{t(`run.file.${file.change}`)}</span>
                        </li>
                      ))}
                    </ul>
                  ))}
              </div>
            </div>
          </div>
          <aside className="dw-page__rail" aria-labelledby="run-details">
            <h2 id="run-details" className="dw-section__title">
              {t("run.details")}
            </h2>
            <dl className="dw-key-value-list">
              <KeyValueRow label={t("run.detail.agent")} value={agent.name} />
              {runner !== undefined && (
                <KeyValueRow label={t("run.detail.runner")} value={runner.name} />
              )}
              {run.folder !== null && (
                <KeyValueRow
                  label={t("run.detail.folder")}
                  // The folder's name; the full path is on hover (a long path would fill the rail).
                  value={<span title={run.folder}>{folderName(run.folder)}</span>}
                  mono
                />
              )}
              <KeyValueRow label={t("run.detail.branch")} value={run.branch} mono />
              {run.checkpointSha !== null && (
                <KeyValueRow
                  label={t("run.detail.checkpoint")}
                  value={run.checkpointSha.slice(0, 7)}
                  mono
                />
              )}
              {run.startedAt !== null && (
                <KeyValueRow
                  label={t("run.detail.started")}
                  value={formatTime(run.startedAt, intl)}
                  mono
                />
              )}
              <KeyValueRow
                label={t("run.detail.cost")}
                value={formatCost(run.usage.costUsd)}
                mono
              />
            </dl>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}

/** The last segment of a local folder path (`/Users/nasr/Ajrly` → `Ajrly`). */
function folderName(path: string): string {
  const segments = path.split(/[\\/]/).filter((segment) => segment !== "");
  return segments.at(-1) ?? path;
}

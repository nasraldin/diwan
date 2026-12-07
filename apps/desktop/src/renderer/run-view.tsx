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
import { useEffect, useState } from "react";

import { api, type Load, problemKey, useLoad, useRunEvents, useServerEvents } from "./api.js";
import { displayText } from "./agent-text.js";
import { useT } from "./i18n.js";
import { agentOf, badgeOf, formatElapsed, formatTime, isActive, isLive } from "./present.js";
import { navigate } from "./route.js";
import { AppShell } from "./shell/app-shell.js";
import { TerminalView } from "./terminal-view.js";
import { RunErrorText, free, timelineOf } from "./timeline.js";
import { useUiPrefs } from "./ui-prefs.js";
import { costBasis, formatCost, ltr, runCostShort } from "./usage-present.js";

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

/** The files the run changed, last change first per path. */
function filesOf(events: readonly RunEvent[]): { path: string; change: string }[] {
  const files = new Map<string, string>();
  for (const event of events) {
    if (event.type === "file_changed") files.set(event.payload.path, event.payload.change);
  }
  return [...files].map(([path, change]) => ({ path, change }));
}

function runElapsedMs(run: Run, events: readonly RunEvent[], now: number): number {
  const started = run.startedAt === null ? null : Date.parse(run.startedAt);
  // A live run counts up; an ended one stops at its end; a paused one at its last event.
  const lastEventAt = events.at(-1)?.at;
  let until = now;
  if (run.endedAt !== null) until = Date.parse(run.endedAt);
  else if (!isLive(run) && lastEventAt !== undefined) until = Date.parse(lastEventAt);
  return started === null ? 0 : Math.max(0, until - started);
}

function runViewDerived(
  run: Run,
  runners: readonly Runner[],
  events: readonly RunEvent[],
  now: number,
  t: ReturnType<typeof useT>["t"],
  intl: string,
) {
  const agent = agentOf(run.adapter);
  const badge = badgeOf(run.state);
  const cost = runCostShort(run.usage, t);
  const runner = runners.find((each) => each.id === run.runnerId);
  const ended = !isActive(run);
  const paused = run.state === "paused";
  const failed = run.state === "failed";
  const elapsed = runElapsedMs(run, events, now);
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
    : t("run.terminal.live", { adapter: run.adapter, branch: displayText(run.branch) });
  let activityText: React.ReactNode;
  if (paused) activityText = t(`run.paused.summary.${run.pauseReason ?? "requested"}`);
  else if (run.activity !== "") activityText = free(run.activity);
  else activityText = t(ended ? badge.key : "run.activity.starting");
  return {
    agent,
    badge,
    cost,
    runner,
    ended,
    paused,
    failed,
    elapsed,
    timeline,
    files,
    limitResetAt,
    lastError,
    status,
    activityText,
  };
}

function RunViewLoading({
  trail,
  runners,
  activeRuns,
  loaded,
  reload,
  t,
}: Readonly<{
  trail: { id: string; content: React.ReactNode }[];
  runners: Runner[];
  activeRuns: Run[];
  loaded: Load<Run>;
  reload: () => void;
  t: (key: string, values?: Record<string, unknown>) => string;
}>): React.JSX.Element {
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

/**
 * S04 Run (DIW-113): header with Pause and Stop, title, summary strip, Timeline · Terminal
 * (xterm.js) · Files changed, run details; the Paused and Failed states.
 */
export function RunView({
  runId,
  runners,
  activeRuns,
}: Readonly<{
  runId: string;
  runners: Runner[];
  activeRuns: Run[];
}>): React.JSX.Element {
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
    { id: "home", content: t("nav.home") },
    {
      id: "task",
      content: run === null ? "" : <bdi dir="ltr">{run.taskKey}</bdi>,
    },
    { id: "run", content: t("glossary.run") },
  ];
  if (run === null) {
    return (
      <RunViewLoading
        trail={trail}
        runners={runners}
        activeRuns={activeRuns}
        loaded={loaded}
        reload={reload}
        t={t}
      />
    );
  }

  const derived = runViewDerived(run, runners, events, now, t, intl);
  const {
    agent,
    badge,
    cost,
    runner,
    ended,
    paused,
    failed,
    elapsed,
    timeline,
    files,
    limitResetAt,
    lastError,
    status,
    activityText,
  } = derived;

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
            <RunHeaderEnd
              elapsed={elapsed}
              cost={cost}
              ended={ended}
              paused={paused}
              busy={busy}
              runId={run.id}
              act={act}
              t={t}
            />
          </div>
          <h1 className="dw-run-title">
            <bdi className="dw-run-title__key" dir="ltr">
              {run.taskKey}
            </bdi>
            <bdi>{displayText(run.title)}</bdi>
          </h1>
          <RunSummaryStrip run={run} runner={runner} activityText={activityText} t={t} />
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
              <RunTabPanel
                tab={tab}
                run={run}
                events={events}
                busy={busy}
                act={act}
                intl={intl}
                t={t}
                paused={paused}
                failed={failed}
                ended={ended}
                timeline={timeline}
                files={files}
                limitResetAt={limitResetAt}
                lastError={lastError}
                status={status}
              />
            </div>
          </div>
          <RunDetailsRail run={run} agentName={agent.name} runner={runner} intl={intl} t={t} />
        </div>
      </div>
    </AppShell>
  );
}

function RunSummaryStrip({
  run,
  runner,
  activityText,
  t,
}: Readonly<{
  run: Run;
  runner: Runner | undefined;
  activityText: React.ReactNode;
  t: (key: string, values?: Record<string, unknown>) => string;
}>): React.JSX.Element {
  return (
    <div className="dw-summary-strip">
      <span className="dw-summary-strip__activity">
        <Icon className="dw-icon-muted" name="Sparkle" size={16} />
        <span>{activityText}</span>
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
  );
}

function pauseBannerBody(
  run: Run,
  limitResetAt: string | null,
  intl: string,
  t: (key: string, values?: Record<string, unknown>) => string,
): string {
  if (run.pauseReason === "rate_limited" && limitResetAt !== null) {
    return t("run.paused.reason.rateLimitedUntil", { time: formatTime(limitResetAt, intl) });
  }
  return t(`run.paused.reason.${run.pauseReason ?? "requested"}`);
}

function RunTabPanel({
  tab,
  run,
  events,
  busy,
  act,
  intl,
  t,
  paused,
  failed,
  ended,
  timeline,
  files,
  limitResetAt,
  lastError,
  status,
}: Readonly<{
  tab: Tab;
  run: Run;
  events: readonly RunEvent[];
  busy: boolean;
  act: (action: () => Promise<Run>, open?: boolean) => Promise<void>;
  intl: string;
  t: (key: string, values?: Record<string, unknown>) => string;
  paused: boolean;
  failed: boolean;
  ended: boolean;
  timeline: ReturnType<typeof timelineOf>;
  files: { path: string; change: string }[];
  limitResetAt: string | null;
  lastError: Extract<RunEvent, { type: "error" }> | undefined;
  status: string;
}>): React.JSX.Element {
  const { prefs } = useUiPrefs();
  return (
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
          body={pauseBannerBody(run, limitResetAt, intl, t)}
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
      {run.state === "handed_off" && <Banner tone="Warning" title={t("run.handedOff.title")} />}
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
        <TerminalView
          events={events}
          live={false}
          status={status}
          tail={20}
          fontSize={prefs.terminalFontSize}
        />
      )}
      {!failed && tab === "timeline" && <RunTimelineList timeline={timeline} t={t} />}
      {tab === "terminal" && (
        <TerminalView
          events={events}
          live={!ended}
          status={status}
          fontSize={prefs.terminalFontSize}
        />
      )}
      {tab === "files" && <RunFilesList files={files} t={t} />}
    </div>
  );
}

function RunTimelineList({
  timeline,
  t,
}: Readonly<{
  timeline: ReturnType<typeof timelineOf>;
  t: (key: string) => string;
}>): React.JSX.Element {
  if (timeline.length === 0) {
    return <p className="dw-empty-note">{t("run.timeline.empty")}</p>;
  }
  return (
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
  );
}

function RunFilesList({
  files,
  t,
}: Readonly<{
  files: { path: string; change: string }[];
  t: (key: string) => string;
}>): React.JSX.Element {
  if (files.length === 0) {
    return <p className="dw-empty-note">{t("run.files.empty")}</p>;
  }
  return (
    <ul className="dw-files">
      {files.map((file) => (
        <li key={file.path}>
          <bdi className="dw-mono" dir="ltr">
            {displayText(file.path)}
          </bdi>
          <span className="dw-files__change">{t(`run.file.${file.change}`)}</span>
        </li>
      ))}
    </ul>
  );
}

function RunDetailsRail({
  run,
  agentName,
  runner,
  intl,
  t,
}: Readonly<{
  run: Run;
  agentName: string;
  runner: Runner | undefined;
  intl: string;
  t: (key: string) => string;
}>): React.JSX.Element {
  return (
    <aside className="dw-page__rail" aria-labelledby="run-details">
      <h2 id="run-details" className="dw-section__title">
        {t("run.details")}
      </h2>
      <dl className="dw-key-value-list">
        <KeyValueRow label={t("run.detail.agent")} value={agentName} />
        {runner !== undefined && <KeyValueRow label={t("run.detail.runner")} value={runner.name} />}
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
        <RunUsageRows usage={run.usage} />
      </dl>
    </aside>
  );
}

function RunHeaderEnd({
  elapsed,
  cost,
  ended,
  paused,
  busy,
  runId,
  act,
  t,
}: Readonly<{
  elapsed: number;
  cost: { figure: boolean; text: string };
  ended: boolean;
  paused: boolean;
  busy: boolean;
  runId: string;
  act: (action: () => Promise<Run>, open?: boolean) => Promise<void>;
  t: (key: string, values?: Record<string, unknown>) => string;
}>): React.JSX.Element {
  return (
    <div className="dw-run-header__end">
      <bdi className="dw-mono dw-run-header__elapsed" dir="ltr">
        {formatElapsed(elapsed)}
      </bdi>
      {cost.figure ? (
        <bdi className="dw-mono" dir="ltr">
          {cost.text}
        </bdi>
      ) : (
        // A span, not a bdi: it inherits the page's direction; dir=auto would take LTR from the
        // leading token count.
        <span className="dw-run-header__cost-text">{cost.text}</span>
      )}
      {!ended && !paused && (
        <CapsuleButton disabled={busy} onClick={() => void act(() => api.pauseRun(runId))}>
          {t("run.pause")}
        </CapsuleButton>
      )}
      {!ended && (
        <CapsuleButton disabled={busy} onClick={() => void act(() => api.stopRun(runId))}>
          {t("run.stop")}
        </CapsuleButton>
      )}
    </div>
  );
}

/** The last segment of a local folder path (`/Users/nasr/Ajrly` → `Ajrly`). */
function folderName(path: string): string {
  const segments = path.split(/[\\/]/).filter((segment) => segment !== "");
  return segments.at(-1) ?? path;
}

/**
 * The run's usage in its details (DIW-114): tokens by kind, and the cost with how sure it is —
 * exact, ≈ an estimate, no price, or nothing reported yet (never “$0.00” for an unknown cost).
 */
function RunUsageRows({ usage }: Readonly<{ usage: Run["usage"] }>): React.JSX.Element {
  const { t, intl } = useT();
  const basis = costBasis(usage);
  const count = new Intl.NumberFormat(intl);
  const cost = formatCost(usage);
  let costValue: string;
  if (basis === "none" || basis === "unpriced" || cost === null) {
    costValue = t(`run.cost.${basis === "none" ? "none" : "unpriced"}`);
  } else {
    costValue = t(`run.cost.${basis}`, { cost: ltr(cost) });
  }
  return (
    <>
      {basis !== "none" && (
        <KeyValueRow
          label={t("run.detail.tokens")}
          value={t("run.tokens.split", {
            input: count.format(usage.inputTokens),
            output: count.format(usage.outputTokens),
            cache: count.format(usage.cacheTokens),
          })}
        />
      )}
      <KeyValueRow label={t("run.detail.cost")} value={costValue} />
    </>
  );
}

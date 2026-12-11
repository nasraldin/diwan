import {
  AcceptanceCriterion,
  AgentChip,
  CapsuleButton,
  ComposerWithControls,
  ContextBar,
  ControlPill,
  Dialog,
  InlineAlert,
  KeyValueRow,
  ModalShell,
  Progress,
  QuestionCard,
  SectionHeader,
  SettingsGroup,
  SettingsRow,
  StatusBadge,
  Tabs,
  Tag,
  Terminal,
  TextField,
  TimelineEvent,
  Toggle,
} from "@diwan/ui";
import { useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";
import { RefundDiff } from "./task-detail.js";

const runScenarios = ["running", "question", "paused", "failed", "handoff", "done"] as const;
const runPresentations = ["durations", "composer", "arabic"] as const;
type RunScenario = (typeof runScenarios)[number];
const runStatus = {
  running: "Running",
  question: "Needs you",
  paused: "Paused",
  failed: "Failed",
  handoff: "Paused",
  done: "Done",
} as const satisfies Record<RunScenario, string>;
const runProgressLabels = {
  running: "workPreview.writingTests",
  question: "workPreview.writingTests",
  paused: "runScenes.pausedAfter",
  failed: "runScenes.failedSummary",
  handoff: "runScenes.limitReached",
  done: "workPreview.writingTests",
} as const satisfies Record<RunScenario, string>;
type RunTab = (typeof runTabs)[number]["id"];

const logs = [
  "$ pnpm test --filter booking",
  "✓ refund_full_spec (42 ms)",
  "✓ cancellation_window_spec (18 ms)",
  "✗ refund_partial_spec",
  "  Expected 40.00, received 66.67",
  "Tests: 1 failed, 42 passed",
].join("\n");

const runEvents = [
  {
    kind: "Step",
    title: "workPreview.start",
    time: "14:02",
    detail: "runScenes.handoffStarted",
    seconds: 0,
  },
  {
    kind: "Tool",
    title: "runScenes.readAndSearch",
    time: "14:03",
    detail: "runScenes.readEvidence",
    seconds: 1,
  },
  {
    kind: "Step",
    title: "runScenes.edited",
    time: "14:06",
    detail: "runScenes.lineChange",
    seconds: 2,
  },
  {
    kind: "Test",
    title: "runScenes.testsFailed",
    time: "14:09",
    detail: "runScenes.expectedAmount",
    seconds: 64,
  },
  {
    kind: "Step",
    title: "runScenes.fixed",
    time: "14:11",
    detail: "runScenes.usesCheckIn",
    seconds: 8,
  },
  {
    kind: "Step",
    title: "workPreview.writingTests",
    time: "14:13",
    detail: "lifecycle.discussion.now",
    seconds: 42,
  },
] as const;

const calendarCriteria = ["dateRange", "blocked", "zone", "speed"] as const;
const runTabs = [
  { id: "timeline", label: "workPreview.timeline" },
  { id: "terminal", label: "prefs.nav.terminal" },
  { id: "files", label: "runScenes.files" },
  { id: "details", label: "workPreview.details" },
] as const;

function RunPreviewTimeline({
  durations,
  events,
  filter,
  onFilterChange,
  handoff,
}: Readonly<{
  durations: boolean;
  events: readonly (typeof runEvents)[number][];
  filter: "all" | "steps";
  onFilterChange: (filter: "all" | "steps") => void;
  handoff: boolean;
}>): React.JSX.Element {
  const { t } = useT();
  let visibleEvents = events;
  if (durations) {
    const filtered = filter === "steps" ? events.filter((event) => event.seconds > 0) : events;
    visibleEvents = filtered.toReversed();
  }

  return (
    <div className="dw-review-fields">
      {durations && (
        <>
          <fieldset className="dw-review-actions dw-run-preview__filters">
            <legend className="dw-visually-hidden">{t("runFrames.timelineFilter")}</legend>
            {(["all", "steps"] as const).map((id) => (
              <CapsuleButton
                key={id}
                aria-pressed={filter === id}
                variant={filter === id ? "Prominent" : "Glass"}
                onClick={() => {
                  onFilterChange(id);
                }}
              >
                {t(id === "all" ? "runFrames.event.all" : "runScenes.stepsOnly")}
              </CapsuleButton>
            ))}
          </fieldset>
          <SectionHeader label={t("runScenes.runningEvents")} />
          <ul className="dw-preview-rows dw-run-preview__timeline">
            <TimelineEvent
              kind="Test"
              title={<bdi dir="ltr">pnpm test refund</bdi>}
              time="0:42"
              detail={t("runScenes.startedTest")}
            />
            <TimelineEvent
              kind="Tool"
              title={<bdi dir="ltr">Search: softDelete</bdi>}
              time="0:03"
              detail={<bdi dir="ltr">apps/api</bdi>}
              showLine={false}
            />
          </ul>
          <SectionHeader label={t("runScenes.finishedEvents")} />
        </>
      )}
      <ul className="dw-preview-rows dw-run-preview__timeline">
        {visibleEvents.map((event, index) => (
          <TimelineEvent
            key={event.time}
            kind={event.kind}
            title={t(event.title)}
            time={event.time}
            detail={
              durations && event.seconds > 0 ? (
                <>
                  {t(event.detail)} · {t("runFrames.stepDuration", { seconds: event.seconds })}
                </>
              ) : (
                t(event.detail)
              )
            }
            showLine={index < visibleEvents.length - 1 || handoff}
          />
        ))}
        {handoff && (
          <TimelineEvent
            kind="Step"
            title={t("runFrames.handoff", { provider: "Codex" })}
            time="14:02"
            detail={t("runFrames.handoffBody", { provider: "Claude" })}
            showLine={false}
          />
        )}
      </ul>
    </div>
  );
}

function RunPreviewTerminal({
  arabic,
  branch,
  input,
  lines,
  locked,
  provider,
  takeover,
  onTakeover,
  onAppend,
  onInputChange,
}: Readonly<{
  arabic: boolean;
  branch: string;
  input: string;
  lines: readonly string[];
  locked: boolean;
  provider: string;
  takeover: boolean;
  onTakeover: () => void;
  onAppend: () => void;
  onInputChange: (value: string) => void;
}>): React.JSX.Element {
  const { t, locale } = useT();
  const terminalStatus = locked ? "workPreview.terminalReadOnly" : "runScenes.terminalStatus";
  return (
    <div className="dw-run-preview__terminal">
      <Terminal
        state={!locked ? "Live" : "Read-only"}
        status={t(takeover ? "workPreview.takeoverPreview" : terminalStatus, {
          provider,
          branch,
        })}
      >
        <pre>
          {arabic ? (
            <>
              <span>{"$ ls مشاريع/\n"}</span>
              <bdi dir="rtl">{"الفواتير.md    خطة-الإصدار.pdf"}</bdi>
              {"    README.md\n$ git log --oneline -2\na3f9c21 "}
              <bdi dir="rtl">{"إضافة قواعد الاسترداد الجزئي"}</bdi>
              {"\n9be84d7 fix: refund rounding\n"}
            </>
          ) : (
            logs
          )}
          {!arabic && locale === "ar" && (
            <>
              {"\n"}
              <bdi dir="rtl">{t("runFrames.arabicTranscript")}</bdi>
            </>
          )}
          {lines.length > 0 && `\n${lines.join("\n")}`}
        </pre>
      </Terminal>
      {!locked && (
        <CapsuleButton className="dw-run-preview__takeover" variant="Glass" onClick={onTakeover}>
          {t(takeover ? "runScenes.handBack" : "workPreview.takeover")}
        </CapsuleButton>
      )}
      {takeover && (
        <form
          className="dw-review-actions"
          onSubmit={(event) => {
            event.preventDefault();
            onAppend();
          }}
        >
          <TextField
            label={t("terminalPreview.input")}
            dir="ltr"
            value={input}
            onChange={(event) => {
              onInputChange(event.currentTarget.value);
            }}
          />
          <CapsuleButton type="submit">{t("terminalPreview.append")}</CapsuleButton>
        </form>
      )}
    </div>
  );
}

function RunPreviewComposer({
  rich,
  mic,
  message,
  noteAttached,
  provider,
  task,
  onMic,
  onChange,
  onAttach,
  onProviderChange,
  onDetails,
  onSubmit,
}: Readonly<{
  rich: boolean;
  mic: boolean;
  message: string;
  noteAttached: boolean;
  provider: string;
  task: string;
  onMic: () => void;
  onChange: (value: string) => void;
  onAttach: () => void;
  onProviderChange: () => void;
  onDetails: () => void;
  onSubmit: (value: string) => void;
}>): React.JSX.Element {
  const { t } = useT();
  return (
    <ComposerWithControls
      className={
        rich
          ? "dw-run-preview__composer dw-run-preview__composer--rich"
          : "dw-run-preview__composer"
      }
      onMic={onMic}
      micLabel={t("assistantPreview.voice")}
      voiceState={mic ? "listening" : "idle"}
      value={message}
      onChange={onChange}
      label={t("workPreview.message")}
      placeholder={t("workPreview.message")}
      sendLabel={t("assistant.send")}
      attachLabel={t("assistantPreview.attach")}
      onAttach={onAttach}
      controls={
        rich ? (
          <>
            <ControlPill label={provider} onClick={onProviderChange} />
            <ControlPill label="97%" onClick={onDetails} />
          </>
        ) : undefined
      }
      contextRow={
        (noteAttached || rich) && (
          <div className="dw-review-actions">
            {noteAttached && (
              <Tag tone="neutral" mono>
                refund-rules.md
              </Tag>
            )}
            {rich && (
              <>
                <Tag tone="neutral" mono>{`Ajrly · ${task}`}</Tag>
                <Tag>{t("installation.thisMachine")}</Tag>
                <Tag>{t("systemControls.preset.balanced")}</Tag>
              </>
            )}
          </div>
        )
      }
      onSubmit={onSubmit}
    />
  );
}

const summaryFields = [
  { key: "includeTimeline", label: "workPreview.timeline" },
  { key: "includeFiles", label: "workPreview.files" },
  { key: "includeCost", label: "runFrames.cost" },
  { key: "redaction", label: "runFrames.redact" },
] as const;

interface RunSummaryOptions {
  privacy: boolean;
  includeTimeline: boolean;
  includeFiles: boolean;
  includeCost: boolean;
  redaction: boolean;
  transcript: boolean;
}

function RunSummaryDialog({
  open,
  onClose,
  onSave,
}: Readonly<{
  open: boolean;
  onClose: () => void;
  onSave: (options: RunSummaryOptions) => void;
}>): React.JSX.Element {
  const { t } = useT();
  const [options, setOptions] = useState<RunSummaryOptions>({
    privacy: false,
    includeTimeline: true,
    includeFiles: true,
    includeCost: true,
    redaction: true,
    transcript: false,
  });
  const { privacy, redaction, transcript } = options;
  const privateLabel = t("workPreview.private");
  const transcriptLabel = t("runFrames.includeTranscript");
  return (
    <ModalShell
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={t("workPreview.exportTitle")}
      subtitle={t("designPreview.sample")}
      closeLabel={t("common.close")}
      secondaryAction={{ label: t("common.cancel"), onClick: onClose }}
      primaryAction={{
        label: t("languagesPreview.export"),
        disabled: privacy && !redaction,
        onClick: () => {
          onSave(options);
          onClose();
        },
      }}
    >
      <div className="dw-review-fields">
        <SettingsGroup>
          <SettingsRow
            label={privateLabel}
            control={
              <Toggle
                label={privateLabel}
                checked={privacy}
                onChange={(next) => {
                  setOptions((current) => ({
                    ...current,
                    privacy: next,
                    transcript: !next && current.transcript,
                  }));
                }}
              />
            }
          />
          {summaryFields.map(({ key, label }) => (
            <SettingsRow
              key={key}
              label={t(label)}
              control={
                <Toggle
                  label={t(label)}
                  checked={options[key]}
                  onChange={(checked) => {
                    setOptions((current) => ({ ...current, [key]: checked }));
                  }}
                />
              }
            />
          ))}
          <SettingsRow
            label={transcriptLabel}
            control={
              <Toggle
                label={transcriptLabel}
                checked={transcript}
                onChange={(checked) => {
                  setOptions((current) => ({ ...current, transcript: checked }));
                }}
                disabled={privacy}
              />
            }
          />
        </SettingsGroup>
        {privacy && (
          <InlineAlert
            tone="Warning"
            title={t("runFrames.privateExport")}
            body={t("runFrames.privateExportBody")}
          />
        )}
      </div>
    </ModalShell>
  );
}

function runDetails(taskKind: "refund" | "calendar") {
  if (taskKind === "calendar") {
    return {
      task: "AJR-149",
      titleKey: "referencePreview.calendarApi",
      branch: "agent/ajr-149",
      amount: "$0.31",
      elapsed: "31:04",
      nextCheckpoint: "13:31",
      progress: { met: 1, total: 4 },
      events: runEvents.slice(0, 4),
    };
  }
  return {
    task: "AJR-147",
    titleKey: "referencePreview.refundRules",
    branch: "agent/ajr-147",
    amount: "$0.42",
    elapsed: "12:41",
    nextCheckpoint: "14:02",
    progress: { met: 3, total: 5 },
    events: runEvents,
  };
}

export function RunPreview({
  initialTab = "timeline",
  embedded = false,
}: Readonly<{ initialTab?: RunTab; embedded?: boolean }> = {}): React.JSX.Element {
  const { t } = useT();
  const [state, setState] = useState<RunScenario>("running");
  const [taskKind, setTaskKind] = useState<"refund" | "calendar">("refund");
  const [tab, setTab] = useState<RunTab>(initialTab);
  const [message, setMessage] = useState("");
  const [messageReceipt, setMessageReceipt] = useState("");
  const [answer, setAnswer] = useState("");
  const [questionDraft, setQuestionDraft] = useState("");
  const [filter, setFilter] = useState<"all" | "steps">("all");
  const [presentation, setPresentation] = useState<
    "standard" | "durations" | "composer" | "arabic"
  >("standard");
  const [provider, setProvider] = useState<"Claude" | "Codex">("Claude");
  const [mic, setMic] = useState(false);
  const [compacted, setCompacted] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [dialog, setDialog] = useState<"stop" | "export" | "takeover" | null>(null);
  const [takeover, setTakeover] = useState(false);
  const [terminalInput, setTerminalInput] = useState("");
  const [terminalLines, setTerminalLines] = useState<string[]>([]);
  const [noteAttached, setNoteAttached] = useState(false);
  const [exported, setExported] = useState<"done" | "error">();
  const handoff = state === "handoff";
  const failed = state === "failed";
  const status = runStatus[state];
  const locked = state === "done" || failed || handoff;
  const { task, titleKey, branch, amount, elapsed, nextCheckpoint, progress, events } =
    runDetails(taskKind);
  const title = t(titleKey);
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(null);
  };

  function chooseRun(value: string): void {
    const next = [...runScenarios, ...runPresentations].find((item) => item === value);
    if (next === undefined) return;
    const nextTask = next === "handoff" ? "calendar" : "refund";
    if (nextTask !== taskKind) {
      setTerminalInput("");
      setTerminalLines([]);
    }
    setTaskKind(nextTask);
    if (next === "durations" || next === "composer" || next === "arabic") {
      setState("running");
      setPresentation(next);
      setTab(next === "arabic" ? "terminal" : "timeline");
      if (next === "durations") setFilter("steps");
      return;
    }
    setState(next);
    setPresentation("standard");
    setTab(next === "failed" ? "terminal" : initialTab);
    setAnswer("");
    setQuestionDraft("");
    setProvider("Claude");
    setTakeover(false);
  }

  function toggleTakeover(): void {
    if (takeover) {
      setTakeover(false);
      setState("running");
    } else {
      setDialog("takeover");
    }
  }

  function appendTerminalLine(): void {
    const command = terminalInput.trim();
    if (command) setTerminalLines((lines) => [...lines, `$ ${command}`]);
    setTerminalInput("");
  }

  function saveSummary(options: RunSummaryOptions): void {
    const { includeTimeline, includeFiles, includeCost, privacy, redaction, transcript } = options;
    const transcriptLines = redaction ? [logs] : [logs, ...terminalLines];
    setExported(undefined);
    const summary = [
      task,
      title,
      ...(includeTimeline ? events.map(({ time, title }) => `${time} ${t(title)}`) : []),
      ...(includeFiles ? ["src/booking/refund.ts", "src/booking/cancel.ts"] : []),
      ...(includeCost ? [amount] : []),
      ...(!privacy && transcript ? transcriptLines : []),
    ].join("\n");
    void desktop.dialog.saveText(`${task}-summary.txt`, summary).then(
      (saved) => {
        if (saved) setExported("done");
      },
      () => {
        setExported("error");
      },
    );
  }

  return (
    <div className="dw-review-section dw-run-preview" data-embedded={embedded || undefined}>
      <div className="dw-run-preview__meta">
        <div className="dw-review-actions">
          <AgentChip
            provider={provider}
            agentName={t("agentScenes.role.builder")}
            role={t("agentScenes.implementer")}
          />
          <StatusBadge
            status={status}
            label={t(handoff ? "workPreview.run.paused" : `workPreview.run.${state}`)}
          />
          <bdi>{provider}</bdi>
        </div>
        <div className="dw-review-actions">
          <bdi dir="ltr">
            {elapsed} · {amount}
          </bdi>
          {!locked && state !== "paused" && (
            <CapsuleButton
              onClick={() => {
                setState("paused");
              }}
            >
              {t("run.action.pause")}
            </CapsuleButton>
          )}
          {!locked && (
            <CapsuleButton
              onClick={() => {
                setDialog("stop");
              }}
            >
              {t("run.action.stop")}
            </CapsuleButton>
          )}
          <CapsuleButton
            icon="Download"
            onClick={() => {
              setDialog("export");
            }}
          >
            {t("languagesPreview.export")}
          </CapsuleButton>
        </div>
      </div>
      <PreviewHeading title={`${task} ${title}`}>
        {!embedded && (
          <label className="dw-select-field">
            <span className="dw-visually-hidden">{t("languagesPreview.scenario")}</span>
            <select
              value={presentation === "standard" ? state : presentation}
              onChange={(event) => {
                chooseRun(event.currentTarget.value);
              }}
            >
              {runScenarios.map((item) => (
                <option key={item} value={item}>
                  {t(`workPreview.run.${item}`)}
                </option>
              ))}
              {(["durations", "composer", "arabic"] as const).map((id) => (
                <option value={id} key={id}>
                  {t(`runScenes.presentation.${id}`)}
                </option>
              ))}
            </select>
          </label>
        )}
      </PreviewHeading>
      <div className="dw-review-card dw-review-actions dw-run-preview__progress">
        <strong>{t(runProgressLabels[state], handoff ? { provider: "Claude" } : undefined)}</strong>
        <Progress value={progress.met / progress.total} />
        <bdi dir="ltr">
          {progress.met}/{progress.total}
        </bdi>
        <span>
          {t("workPreview.checkpoint")} <bdi dir="ltr">a3f9c21</bdi>
        </span>
        <span>{t("installation.thisMachine")}</span>
      </div>
      {compacted && (
        <InlineAlert
          tone="Info"
          title={t("runFrames.compacted")}
          body={t("runFrames.compactedBody")}
        />
      )}
      {(state === "question" || answer !== "") && (
        <QuestionCard
          state={answer === "" ? "waiting" : "answered"}
          question={t("taskFrames.question")}
          context={t("runFrames.questionFrom", { task: "AJR-147" })}
          answer={answer}
          draftAnswer={questionDraft}
          onDraftChange={setQuestionDraft}
          placeholder={t("taskFrames.answerPlaceholder")}
          submitLabel={t("taskFrames.sendAnswer")}
          answeredLabel={t("runFrames.answered")}
          onSubmitAnswer={(value) => {
            setAnswer(value);
            setQuestionDraft("");
            setState("running");
          }}
        />
      )}
      {messageReceipt !== "" && (
        <InlineAlert
          tone="Info"
          title={t("runFrames.messageSent")}
          body={<bdi>{messageReceipt}</bdi>}
        />
      )}
      {exported !== undefined && (
        <InlineAlert
          tone={exported === "done" ? "Info" : "Error"}
          title={t(exported === "done" ? "runFrames.saved" : "libraryFrames.saveError")}
        />
      )}
      <div className="dw-run-preview-grid">
        <div className="dw-review-section dw-run-preview__main">
          <Tabs
            idPrefix={embedded ? "preview-run-docked" : "preview-run"}
            label={t("workPreview.runTitle")}
            selected={tab}
            onSelect={setTab}
            items={runTabs.map(({ id, label }) => ({
              id,
              label: t(label),
              ...(id === "files" ? { count: "4" } : {}),
            }))}
          />
          {state === "paused" && !takeover && (
            <InlineAlert
              tone="Warning"
              title={t("runScenes.pausedTitle")}
              body={t("runScenes.pausedBody")}
              primary={{
                label: t("run.action.resume"),
                onClick: () => {
                  setState("running");
                },
              }}
            />
          )}
          {failed && (
            <InlineAlert
              tone="Error"
              title={t("workPreview.failedLead")}
              body={t("runScenes.failedBody")}
              primary={{
                label: t("controlPlane.action.retry"),
                onClick: () => {
                  chooseRun("running");
                },
              }}
            />
          )}
          {handoff && (
            <InlineAlert
              tone="Handoff"
              title={t("runScenes.limitReached", { provider: "Claude" })}
              body={t("runScenes.newRunHelp", { provider: "Codex", checkpoint: "a3f9c21" })}
              primary={{
                label: t("runScenes.newRun"),
                onClick: () => {
                  setProvider("Codex");
                  setState("running");
                },
              }}
              secondary={{
                label: t("runFrames.openCheckpoint"),
                onClick: () => {
                  setTab("details");
                },
              }}
            />
          )}
          {tab === "timeline" && (
            <RunPreviewTimeline
              durations={presentation === "durations"}
              events={events}
              filter={filter}
              onFilterChange={setFilter}
              handoff={handoff}
            />
          )}
          {tab === "terminal" && (
            <RunPreviewTerminal
              arabic={presentation === "arabic"}
              branch={branch}
              input={terminalInput}
              lines={terminalLines}
              locked={locked}
              provider={provider}
              takeover={takeover}
              onTakeover={toggleTakeover}
              onAppend={appendTerminalLine}
              onInputChange={setTerminalInput}
            />
          )}
          {tab === "files" && <RefundDiff runThread />}
          {tab === "details" && (
            <div className="dw-review-section">
              <PreviewRows
                title={t("workPreview.environment")}
                rows={[
                  { title: t("runFrames.machine"), description: t("installation.thisMachine") },
                  {
                    title: t("runFrames.workingFolder"),
                    description: <bdi>~/Diwan/worktrees/{task.toLowerCase()}</bdi>,
                  },
                  { title: t("wizard.code.branch"), description: <bdi>{branch}</bdi> },
                  { title: t("workPreview.checkpoint"), description: <bdi>a3f9c21</bdi> },
                  { title: t("workPreview.provider"), description: <bdi>{provider}</bdi> },
                ]}
              />
              <div className="dw-review-card dw-review-section dw-task-review">
                <SectionHeader label={t("workPreview.context")} />
                <ContextBar
                  summary={t(compacted ? "runFrames.contextAfter" : "runFrames.contextBefore")}
                  percent={compacted ? 32 : 84}
                  tone={compacted ? "normal" : "warning"}
                  note={t(compacted ? "runFrames.contextAfterNote" : "runFrames.contextNearLimit")}
                />
                <div className="dw-review-actions">
                  <CapsuleButton
                    disabled={compacted}
                    onClick={() => {
                      setCompacted(true);
                    }}
                  >
                    {t("runFrames.compact")}
                  </CapsuleButton>
                  <CapsuleButton
                    aria-expanded={loaded}
                    onClick={() => {
                      setLoaded(!loaded);
                    }}
                  >
                    {t("workPreview.loaded")}
                  </CapsuleButton>
                </div>
                {loaded && (
                  <SettingsGroup>
                    <KeyValueRow label="AGENTS.md" value={<bdi>2.1K</bdi>} />
                    <KeyValueRow label="docs/refunds.md" value={<bdi>3.5K</bdi>} />
                    <KeyValueRow label="refund-checks" value={<bdi>1.4K</bdi>} />
                  </SettingsGroup>
                )}
              </div>
            </div>
          )}
          {!locked && state !== "question" && !embedded && (
            <RunPreviewComposer
              rich={presentation === "composer"}
              mic={mic}
              message={message}
              noteAttached={noteAttached}
              provider={provider}
              task={task}
              onMic={() => {
                setMic(!mic);
              }}
              onChange={setMessage}
              onAttach={() => {
                setNoteAttached(!noteAttached);
              }}
              onProviderChange={() => {
                setProvider(provider === "Claude" ? "Codex" : "Claude");
              }}
              onDetails={() => {
                setTab("details");
              }}
              onSubmit={(value) => {
                setMessageReceipt(value);
                setMessage("");
                setNoteAttached(false);
              }}
            />
          )}
        </div>
        <aside className="dw-review-list">
          <SectionHeader label={t("planPreview.criteria")} />
          <div className="dw-review-card dw-review-list">
            {Array.from({ length: progress.total }, (_, index) => index + 1).map((number) => (
              <AcceptanceCriterion
                key={number}
                label={t(
                  taskKind === "calendar"
                    ? `runScenes.calendarCriterion.${calendarCriteria[number - 1] ?? "dateRange"}`
                    : `lifecycle.spec.requirement${String(number)}`,
                )}
                state={number <= progress.met ? "met" : "pending"}
              />
            ))}
          </div>
          <SectionHeader label={t("workPreview.details")} />
          <SettingsGroup>
            <KeyValueRow label={t("workPreview.provider")} value={provider} />
            <KeyValueRow label={t("runFrames.machine")} value={t("installation.thisMachine")} />
            <KeyValueRow label={t("wizard.code.branch")} value={<bdi dir="ltr">{branch}</bdi>} />
            <KeyValueRow label={t("workPreview.checkpoint")} value={<bdi dir="ltr">a3f9c21</bdi>} />
            <KeyValueRow
              label={t("runScenes.started")}
              value={<bdi dir="ltr">{nextCheckpoint}</bdi>}
            />
            <KeyValueRow label={t("runFrames.cost")} value={<bdi dir="ltr">{amount}</bdi>} />
          </SettingsGroup>
        </aside>
      </div>
      <Dialog
        open={dialog === "takeover"}
        icon="Terminal"
        title={t("runScenes.takeoverTitle")}
        body={t("workPreview.takeoverLead")}
        onOpenChange={closeDialog}
        actions={
          <>
            <CapsuleButton
              variant="Plain"
              onClick={() => {
                setDialog(null);
              }}
            >
              {t("common.cancel")}
            </CapsuleButton>
            <CapsuleButton
              variant="Prominent"
              onClick={() => {
                setTakeover(true);
                setState("paused");
                setDialog(null);
              }}
            >
              {t("workPreview.takeover")}
            </CapsuleButton>
          </>
        }
      />
      <RunSummaryDialog
        open={dialog === "export"}
        onClose={() => {
          setDialog(null);
        }}
        onSave={saveSummary}
      />
      <ModalShell
        open={dialog === "stop"}
        onOpenChange={closeDialog}
        title={t("run.action.stop")}
        subtitle={t("designPreview.sample")}
        closeLabel={t("common.close")}
        secondaryAction={{
          label: t("common.cancel"),
          onClick: () => {
            setDialog(null);
          },
        }}
        primaryAction={{
          label: t("lifecycle.spec.confirm"),
          onClick: () => {
            setState("done");
            setDialog(null);
          },
        }}
      >
        {null}
      </ModalShell>
    </div>
  );
}

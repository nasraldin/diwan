import {
  AcceptanceCriterion,
  CapsuleButton,
  ColumnHeader,
  ColumnRail,
  Composer,
  DiffFileRow,
  DiffLine,
  EmptyState,
  InlineAlert,
  KeyValueRow,
  ModalShell,
  SectionHeader,
  SettingsGroup,
  SideSheetShell,
  StatusBadge,
  Tabs,
  Tag,
  TaskCard,
  type TaskCardState,
  Terminal,
  TextField,
  TimelineEvent,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

const columns = ["backlog", "ready", "working", "review", "qa", "waiting", "done"] as const;
type Column = (typeof columns)[number];

const taskStates: Record<Column, TaskCardState> = {
  backlog: "not-ready",
  ready: "queued",
  working: "running",
  review: "in-review",
  qa: "running",
  waiting: "needs-you",
  done: "done",
};

interface PreviewTask {
  id: string;
  titleKey: string;
  column: Column;
  ready: boolean;
}

const sampleTasks: PreviewTask[] = [
  { id: "AJR-157", titleKey: "workPreview.calendar", column: "backlog", ready: false },
  { id: "AJR-151", titleKey: "workPreview.receipt", column: "ready", ready: true },
  { id: "AJR-152", titleKey: "workPreview.report", column: "ready", ready: true },
  { id: "AJR-147", titleKey: "lifecycle.discussion.subject", column: "working", ready: true },
  { id: "AJR-139", titleKey: "workPreview.pagination", column: "review", ready: true },
  { id: "AJR-144", titleKey: "workPreview.checkout", column: "qa", ready: true },
  { id: "AJR-142", titleKey: "workPreview.cancel", column: "waiting", ready: true },
  { id: "AJR-133", titleKey: "workPreview.rateLimiter", column: "done", ready: true },
];

export function BoardPreview(): React.JSX.Element {
  const { t } = useT();
  const [tasks, setTasks] = useState(sampleTasks);
  const [collapsed, setCollapsed] = useState<Column[]>(["backlog", "done"]);
  const [view, setView] = useState<"board" | "list">("board");
  const [scenario, setScenario] = useState("normal");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<PreviewTask | null>(null);
  const [newTask, setNewTask] = useState(false);
  const [title, setTitle] = useState("");
  const [added, setAdded] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState<string | null>(null);
  const [restriction, setRestriction] = useState<string | null>(null);
  const getTitle = (task: PreviewTask) => added[task.id] ?? t(task.titleKey);
  const visible =
    scenario === "empty"
      ? []
      : tasks.filter((task) =>
          `${task.id} ${getTitle(task)}`.toLowerCase().includes(search.toLowerCase()),
        );

  function move(id: string, column: Column): void {
    const task = tasks.find((item) => item.id === id);
    if (task === undefined || task.column === column) return;
    if (
      (column === "ready" && !task.ready) ||
      column === "review" ||
      column === "qa" ||
      column === "done"
    ) {
      setRestriction(column === "ready" ? "workPreview.notReady" : "workPreview.dragBlocked");
      return;
    }
    setRestriction(null);
    setTasks((current) => current.map((item) => (item.id === id ? { ...item, column } : item)));
    setSelected(null);
  }

  const card = (task: PreviewTask) => (
    <div
      key={task.id}
      draggable={scenario !== "paused"}
      onDragStart={() => {
        setDragging(task.id);
      }}
      onDragEnd={() => {
        setDragging(null);
      }}
      className="dw-preview-task"
    >
      <TaskCard
        taskKey={task.id}
        title={getTitle(task)}
        state={taskStates[task.column]}
        stateLabel={t(`workPreview.column.${task.column}`)}
        onClick={() => {
          setSelected(task);
        }}
        agentName={task.column === "qa" ? t("wizard.agents.qa") : t("planPreview.role.builder")}
        {...(task.column === "working" ? { progress: 60 } : {})}
      />
      <CapsuleButton
        variant="Plain"
        onClick={() => {
          setSelected(task);
        }}
      >
        {t("common.open")}
      </CapsuleButton>
    </div>
  );

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("nav.board")} body={t("workPreview.boardLead")}>
        <CapsuleButton
          onClick={() => {
            navigate({ page: "design", screen: "plan" });
          }}
        >
          {t("provisionPreview.plan")}
        </CapsuleButton>
        <CapsuleButton
          icon="Plus"
          variant="Prominent"
          onClick={() => {
            setNewTask(true);
          }}
        >
          {t("workPreview.add")}
        </CapsuleButton>
      </PreviewHeading>
      <div className="dw-preview-board-actions">
        <Tabs
          idPrefix="preview-board"
          label={t("nav.board")}
          selected={view}
          onSelect={setView}
          items={[
            { id: "board", label: t("nav.board") },
            { id: "list", label: t("workPreview.list") },
          ]}
        />
        <TextField
          label={t("workPreview.search")}
          value={search}
          type="search"
          onChange={(event) => {
            setSearch(event.currentTarget.value);
          }}
        />
        <label className="dw-select-field">
          <span>{t("languagesPreview.scenario")}</span>
          <select
            value={scenario}
            onChange={(event) => {
              setScenario(event.currentTarget.value);
            }}
          >
            {["normal", "empty", "loading", "paused"].map((item) => (
              <option key={item} value={item}>
                {t(`workPreview.${item}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {scenario === "paused" && <InlineAlert tone="Warning" title={t("workPreview.paused")} />}
      {restriction !== null && <InlineAlert tone="Warning" title={t(restriction)} />}
      {scenario === "loading" ? (
        <div className="dw-skeleton" role="status" aria-label={t("common.loading")} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="Board"
          title={t(search ? "workPreview.noMatches" : "workPreview.empty")}
          body={t("workPreview.emptyLead")}
        />
      ) : view === "list" ? (
        <div role="tabpanel" id="preview-board-panel-list" aria-labelledby="preview-board-tab-list">
          <PreviewRows
            title={t("workPreview.tasks")}
            rows={visible.map((task) => ({
              id: task.id,
              title: getTitle(task),
              description: <bdi>{task.id}</bdi>,
              end: (
                <CapsuleButton
                  onClick={() => {
                    setSelected(task);
                  }}
                >
                  {t("common.open")}
                </CapsuleButton>
              ),
            }))}
          />
        </div>
      ) : (
        <div
          role="tabpanel"
          id="preview-board-panel-board"
          aria-labelledby="preview-board-tab-board"
          className="dw-preview-board"
        >
          {columns.map((column) => {
            const items = visible.filter((task) => task.column === column);
            return (
              <div
                key={column}
                className="dw-preview-column"
                data-collapsed={collapsed.includes(column) || undefined}
                onDragOver={(event) => {
                  if (dragging !== null) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragging !== null) move(dragging, column);
                  setDragging(null);
                }}
              >
                {collapsed.includes(column) ? (
                  <ColumnRail
                    title={t(`workPreview.column.${column}`)}
                    count={items.length}
                    onExpand={() => {
                      setCollapsed((current) => current.filter((item) => item !== column));
                    }}
                  />
                ) : (
                  <>
                    <ColumnHeader
                      title={t(`workPreview.column.${column}`)}
                      count={items.length}
                      state={column === "waiting" ? "awaiting-you" : "normal"}
                      onCollapse={() => {
                        setCollapsed((current) => [...current, column]);
                      }}
                      collapseLabel={t("shell.sidebar.collapse")}
                    />
                    {items.map(card)}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      <ModalShell
        open={newTask}
        onOpenChange={setNewTask}
        title={t("workPreview.add")}
        closeLabel={t("common.close")}
        secondaryAction={{
          label: t("common.cancel"),
          onClick: () => {
            setNewTask(false);
          },
        }}
        primaryAction={{
          label: t("workPreview.add"),
          disabled: title.trim() === "",
          onClick: () => {
            const id = `AJR-${String(200 + Object.keys(added).length)}`;
            setAdded((current) => ({ ...current, [id]: title.trim() }));
            setTasks((current) => [
              ...current,
              { id, titleKey: "", column: "backlog", ready: false },
            ]);
            setCollapsed((current) => current.filter((column) => column !== "backlog"));
            setTitle("");
            setNewTask(false);
          },
        }}
      >
        <TextField
          label={t("planPreview.taskTitle")}
          value={title}
          onChange={(event) => {
            setTitle(event.currentTarget.value);
          }}
        />
      </ModalShell>
      {selected !== null && (
        <SideSheetShell
          open
          itemKey={selected.id}
          title={getTitle(selected)}
          closeLabel={t("common.close")}
          onClose={() => {
            setSelected(null);
          }}
        >
          <div className="dw-review-section">
            <Tag tone={selected.column === "waiting" ? "warning" : "neutral"}>
              {t(`workPreview.column.${selected.column}`)}
            </Tag>
            {selected.column === "waiting" && (
              <InlineAlert
                tone="Warning"
                title={t("approvalPreview.subject")}
                primary={{
                  label: t("approvalPreview.review"),
                  onClick: () => {
                    navigate({ page: "design", screen: "approval" });
                  },
                }}
              />
            )}
            {!selected.ready && <InlineAlert tone="Warning" title={t("workPreview.notReady")} />}
            <label className="dw-select-field">
              <span>{t("workPreview.move")}</span>
              <select
                value={selected.column}
                onChange={(event) => {
                  const next = columns.find((column) => column === event.currentTarget.value);
                  if (next !== undefined) move(selected.id, next);
                }}
              >
                {columns.map((column) => (
                  <option key={column} value={column}>
                    {t(`workPreview.column.${column}`)}
                  </option>
                ))}
              </select>
            </label>
            <CapsuleButton
              onClick={() => {
                navigate({ page: "design", screen: "task" });
              }}
            >
              {t("workPreview.taskDetails")}
            </CapsuleButton>
          </div>
        </SideSheetShell>
      )}
    </div>
  );
}

const runScenarios = ["running", "question", "paused", "failed", "handoff", "done"] as const;
type RunScenario = (typeof runScenarios)[number];
type RunTab = "timeline" | "terminal" | "files" | "details";

const logs = [
  "$ git status -sb",
  "## main...origin/main [ahead 1]",
  "$ pnpm test",
  "Tests 42 passed, 1 failed",
].join("\n");
const files = [
  "src/booking/refund.ts",
  "src/booking/cancel.ts",
  "test/refund_partial_spec.ts",
  "docs/refunds.md",
];

export function RunPreview(): React.JSX.Element {
  const { t } = useT();
  const [state, setState] = useState<RunScenario>("running");
  const [tab, setTab] = useState<RunTab>("timeline");
  const [message, setMessage] = useState("");
  const [answer, setAnswer] = useState("");
  const [filename, setFilename] = useState(files[0]);
  const [dialog, setDialog] = useState<"stop" | "export" | "takeover" | null>(null);
  const [takeover, setTakeover] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [exported, setExported] = useState(false);
  const status =
    state === "paused"
      ? "Paused"
      : state === "failed"
        ? "Failed"
        : state === "question"
          ? "Needs you"
          : state === "done"
            ? "Done"
            : "Running";
  const locked = state === "done" || state === "failed";

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("lifecycle.discussion.subject")} body="AJR-147">
        <StatusBadge status={status} label={t(`workPreview.run.${state}`)} />
        <CapsuleButton
          disabled={locked}
          onClick={() => {
            setState(state === "paused" ? "running" : "paused");
          }}
        >
          {t(state === "paused" ? "run.action.resume" : "run.action.pause")}
        </CapsuleButton>
        <CapsuleButton
          disabled={locked}
          onClick={() => {
            setDialog("stop");
          }}
        >
          {t("run.action.stop")}
        </CapsuleButton>
        <CapsuleButton
          onClick={() => {
            setDialog("export");
          }}
        >
          {t("languagesPreview.export")}
        </CapsuleButton>
      </PreviewHeading>
      <div className="dw-preview-board-actions">
        <Tabs
          idPrefix="preview-run"
          label={t("workPreview.runTitle")}
          selected={tab}
          onSelect={setTab}
          items={
            [
              { id: "timeline", label: t("workPreview.timeline") },
              { id: "terminal", label: t("prefs.nav.terminal") },
              { id: "files", label: t("workPreview.files") },
              { id: "details", label: t("workPreview.details") },
            ] as const
          }
        />
        <label className="dw-select-field">
          <span>{t("languagesPreview.scenario")}</span>
          <select
            value={state}
            onChange={(event) => {
              const next = runScenarios.find((item) => item === event.currentTarget.value);
              if (next !== undefined) {
                setState(next);
                setAnswer("");
              }
            }}
          >
            {runScenarios.map((item) => (
              <option key={item} value={item}>
                {t(`workPreview.run.${item}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {state === "failed" && (
        <InlineAlert
          tone="Error"
          title={t("workPreview.failedLead")}
          primary={{
            label: t("controlPlane.action.retry"),
            onClick: () => {
              setState("running");
            },
          }}
        />
      )}
      {state === "handoff" && <InlineAlert tone="Handoff" title={t("workPreview.handoff")} />}
      {state === "question" && <InlineAlert tone="Warning" title={t("workPreview.question")} />}
      {answer !== "" && <InlineAlert tone="Info" title={answer} />}
      {exported && <InlineAlert tone="Info" title={t("workPreview.exportReady")} />}
      <div
        className="dw-run-preview-grid"
        role="tabpanel"
        id={`preview-run-panel-${tab}`}
        aria-labelledby={`preview-run-tab-${tab}`}
      >
        <div className="dw-review-section">
          {tab === "timeline" && (
            <ul className="dw-preview-rows dw-review-card">
              <TimelineEvent kind="Step" title={t("workPreview.start")} time="14:02" />
              <TimelineEvent kind="Tool" title={t("workPreview.readFiles")} time="14:03" />
              <TimelineEvent kind="Test" title={t("workPreview.checks")} time="14:09" />
              <TimelineEvent
                kind="Step"
                title={t("workPreview.writingTests")}
                time="14:13"
                showLine={false}
              />
            </ul>
          )}
          {tab === "terminal" && (
            <>
              <Terminal
                state="Read-only"
                status={t(
                  takeover ? "workPreview.takeoverPreview" : "workPreview.terminalReadOnly",
                )}
              >
                <pre>{logs}</pre>
              </Terminal>
              <CapsuleButton
                onClick={() => {
                  setDialog("takeover");
                }}
              >
                {t("workPreview.takeover")}
              </CapsuleButton>
            </>
          )}
          {tab === "files" && (
            <div className="dw-review-card dw-review-list">
              {files.map((path, index) => (
                <DiffFileRow
                  key={path}
                  path={path}
                  additions={index + 1}
                  deletions={1}
                  selected={filename === path}
                  onSelect={() => {
                    setFilename(path);
                  }}
                />
              ))}
              <DiffLine kind="context" newLine={1} content={filename ?? ""} />
              <DiffLine
                kind="add"
                newLine={128}
                content="return prorata(booking, booking.checkIn);"
              />
              <CapsuleButton
                onClick={() => {
                  navigate({ page: "design", screen: "discussion" });
                }}
              >
                {t("lifecycle.discussion.openDiff")}
              </CapsuleButton>
            </div>
          )}
          {tab === "details" && (
            <PreviewRows
              title={t("workPreview.details")}
              rows={[
                { title: t("workPreview.environment"), description: t("installation.thisMachine") },
                { title: t("wizard.code.branch"), description: <bdi>agent/ajr-147</bdi> },
                { title: t("workPreview.context"), description: <bdi>61 000 / 84 200</bdi> },
                { title: t("workPreview.loaded"), description: <bdi>AGENTS.md</bdi> },
              ]}
            />
          )}
          {!locked && (
            <Composer
              value={message}
              onChange={setMessage}
              label={t("workPreview.message")}
              placeholder={t("workPreview.message")}
              sendLabel={t("assistant.send")}
              onSubmit={(value) => {
                setAnswer(value);
                if (state === "question") setState("running");
                setMessage("");
              }}
            />
          )}
        </div>
        <aside className="dw-review-list">
          <SectionHeader label={t("planPreview.criteria")} />
          <div className="dw-review-card dw-review-list">
            {[1, 2, 3, 4, 5].map((number) => (
              <AcceptanceCriterion
                key={number}
                label={t(`lifecycle.spec.requirement${String(number)}`)}
                state={number < 4 ? "met" : "pending"}
              />
            ))}
          </div>
          <SectionHeader label={t("workPreview.details")} />
          <SettingsGroup>
            <KeyValueRow label={t("workPreview.provider")} value="Claude" />
            <KeyValueRow label={t("wizard.code.branch")} value="agent/ajr-147" />
            <KeyValueRow label={t("workPreview.checkpoint")} value="a3f9c21" />
          </SettingsGroup>
        </aside>
      </div>
      <ModalShell
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        title={t(
          dialog === "takeover"
            ? "workPreview.takeover"
            : dialog === "export"
              ? "workPreview.exportTitle"
              : "run.action.stop",
        )}
        subtitle={t(dialog === "takeover" ? "workPreview.takeoverLead" : "designPreview.sample")}
        closeLabel={t("common.close")}
        secondaryAction={{
          label: t("common.cancel"),
          onClick: () => {
            setDialog(null);
          },
        }}
        primaryAction={{
          label: t(dialog === "export" ? "languagesPreview.export" : "lifecycle.spec.confirm"),
          onClick: () => {
            if (dialog === "stop") setState("done");
            if (dialog === "takeover") setTakeover(true);
            if (dialog === "export") setExported(true);
            setDialog(null);
          },
        }}
      >
        {dialog === "export" && (
          <div className="dw-review-actions">
            <span>{t("workPreview.private")}</span>
            <CapsuleButton
              onClick={() => {
                setPrivacy(!privacy);
              }}
              aria-pressed={privacy}
            >
              {t(privacy ? "prefs.security.enabled" : "prefs.security.off")}
            </CapsuleButton>
          </div>
        )}
      </ModalShell>
    </div>
  );
}

import {
  AcceptanceCriterion,
  AgentChip,
  Checkbox,
  CapsuleButton,
  ColumnHeader,
  ColumnRail,
  ComposerWithControls,
  ControlPill,
  ContextBar,
  DispatcherStrip,
  EmptyState,
  InlineAlert,
  KeyValueRow,
  ModalShell,
  QuestionCard,
  SectionHeader,
  SettingsGroup,
  SideSheetShell,
  Skeleton,
  StatusBadge,
  Tabs,
  Tag,
  TaskCard,
  type TaskCardState,
  Terminal,
  TextField,
  TimelineEvent,
  Toggle,
} from "@diwan/ui";
import { useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";
import { RefundDiff, TaskDetailSheet } from "./task-detail.js";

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
  title?: string;
  labels?: readonly string[];
  priority?: "high" | "normal" | "low";
  cost?: string;
  activity?: string;
  progress?: number;
  size?: "S" | "M" | "L";
  updated?: string;
}

const sampleTasks: PreviewTask[] = [
  {
    id: "AJR-154",
    titleKey: "boardFrames.payouts",
    column: "backlog",
    ready: false,
    labels: ["payments", "export"],
    priority: "low",
    size: "M",
  },
  {
    id: "AJR-155",
    titleKey: "boardFrames.reminders",
    column: "backlog",
    ready: false,
    labels: ["notifications"],
    size: "M",
  },
  {
    id: "AJR-156",
    titleKey: "boardFrames.audit",
    column: "backlog",
    ready: false,
    labels: ["security", "backend"],
    size: "M",
  },
  {
    id: "AJR-151",
    titleKey: "workPreview.receipt",
    column: "ready",
    ready: true,
    labels: ["frontend", "email"],
    size: "S",
    updated: "12:10",
  },
  {
    id: "AJR-152",
    titleKey: "workPreview.report",
    column: "ready",
    ready: true,
    labels: ["backend"],
    priority: "low",
    size: "S",
    updated: "11:45",
  },
  {
    id: "AJR-153",
    titleKey: "homeFrames.webhooks",
    column: "ready",
    ready: true,
    labels: ["backend", "api"],
    size: "M",
    activity: "boardFrames.dependency",
    updated: "11:20",
  },
  {
    id: "AJR-147",
    titleKey: "lifecycle.discussion.subject",
    column: "working",
    ready: true,
    labels: ["backend", "payments"],
    priority: "high",
    size: "M",
    progress: 0.6,
    activity: "workPreview.writingTests",
    cost: "$0.42",
    updated: "14:13",
  },
  {
    id: "AJR-149",
    titleKey: "boardFrames.calendar",
    column: "working",
    ready: true,
    labels: ["api"],
    size: "M",
    progress: 0.25,
    activity: "boardFrames.calendarHandoff",
    cost: "$0.31",
    updated: "14:02",
  },
  {
    id: "AJR-139",
    titleKey: "workPreview.pagination",
    column: "review",
    ready: true,
    labels: ["frontend"],
    size: "S",
    cost: "$0.96",
    updated: "13:40",
  },
  {
    id: "AJR-144",
    titleKey: "workPreview.checkout",
    column: "qa",
    ready: true,
    labels: ["frontend", "payments"],
    priority: "high",
    size: "M",
    progress: 0.8,
    activity: "boardFrames.collecting",
    cost: "$0.58",
    updated: "13:58",
  },
  {
    id: "AJR-142",
    titleKey: "workPreview.cancel",
    column: "waiting",
    ready: true,
    labels: ["backend", "migration"],
    priority: "high",
    size: "M",
    cost: "$1.18",
    updated: "14:33",
  },
  {
    id: "AJR-133",
    titleKey: "workPreview.rateLimiter",
    column: "done",
    ready: true,
    labels: ["api"],
    priority: "high",
    size: "S",
    cost: "$0.74",
  },
];
const capacity: Partial<Record<Column, number>> = { ready: 10, working: 3, review: 4, qa: 4 };

function boardAgent(task: PreviewTask): "qa" | "planner" | "reviewer" | "builder" {
  if (task.column === "qa") return "qa";
  if (task.column === "backlog") return "planner";
  if (task.column === "review") return "reviewer";
  return "builder";
}

function dropRestriction(task: PreviewTask, column: Column): string | undefined {
  if (task.column === column) return undefined;
  if (column === "ready" && !task.ready) return "workPreview.notReady";
  if (column === "review" || column === "qa" || column === "done") return "workPreview.dragBlocked";
  return undefined;
}

export function BoardPreview({
  empty = false,
  showTask = false,
  addItem = false,
  initialView = "board",
  plannedTasks,
}: Readonly<{
  empty?: boolean;
  showTask?: boolean;
  addItem?: boolean;
  initialView?: "board" | "list";
  plannedTasks?: PreviewTask[];
}> = {}): React.JSX.Element {
  const { t } = useT();
  const [tasks, setTasks] = useState(plannedTasks ?? (empty ? [] : sampleTasks));
  const [collapsed, setCollapsed] = useState<Column[]>(["backlog", "done"]);
  const [view, setView] = useState(initialView);
  const [scenario, setScenario] = useState(empty ? "empty" : "normal");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<PreviewTask | null>(
    showTask ? (sampleTasks.find((task) => task.id === "AJR-142") ?? null) : null,
  );
  const [newTask, setNewTask] = useState(addItem);
  const [target, setTarget] = useState<Column>();
  const [labelFilter, setLabelFilter] = useState("");
  const [agentFilter, setAgentFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [marked, setMarked] = useState<string[]>(empty || plannedTasks ? [] : ["AJR-142"]);
  const [oldest, setOldest] = useState(false);
  const [dispatcher, setDispatcher] = useState(false);
  const [title, setTitle] = useState("");
  const [added, setAdded] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState<string | null>(null);
  const [restriction, setRestriction] = useState<string | null>(null);
  const getTitle = (task: PreviewTask) => added[task.id] ?? task.title ?? t(task.titleKey);
  const isPaused = scenario === "paused";
  const loading = scenario === "loading";
  const filtered = Boolean(search || labelFilter || agentFilter || priorityFilter);
  const visible =
    scenario === "empty"
      ? []
      : tasks.filter(
          (task) =>
            `${task.id} ${getTitle(task)}`.toLowerCase().includes(search.toLowerCase()) &&
            (labelFilter === "" || task.labels?.includes(labelFilter)) &&
            (agentFilter === "" || boardAgent(task) === agentFilter) &&
            (priorityFilter === "" || (task.priority ?? "normal") === priorityFilter),
        );
  const ordered = [...visible].sort((a, b) => {
    const result = (b.updated ?? "").localeCompare(a.updated ?? "");
    return oldest ? -result : result;
  });
  const draggingTask = tasks.find(({ id }) => dragging === id);
  const status = (task: PreviewTask) =>
    isPaused && (task.column === "working" || task.column === "qa")
      ? t("workPreview.run.paused")
      : t(`boardFrames.status.${taskStates[task.column].replaceAll("-", "_")}`);
  const clear = () => {
    setSearch("");
    setLabelFilter("");
    setAgentFilter("");
    setPriorityFilter("");
  };
  const nextTask = tasks.find(({ column }) => column === "ready");

  function move(id: string, column: Column): void {
    const task = tasks.find((item) => item.id === id);
    if (task === undefined || task.column === column || isPaused) return;
    const blocked = dropRestriction(task, column);
    if (blocked !== undefined) {
      setRestriction(blocked);
      return;
    }
    setRestriction(null);
    setTasks((current) => current.map((item) => (item.id === id ? { ...item, column } : item)));
    setSelected(null);
  }

  const card = (task: PreviewTask) => {
    const active = task.column === "working" || task.column === "qa";
    const approval = task.column === "waiting" && task.id === "AJR-142";
    let note: string | undefined;
    if (approval) note = t("approvalPreview.subject");
    else if (!task.ready) note = t("workPreview.notReady");
    else if (isPaused && active) note = t("homeFrames.pausedStep");
    else if (task.activity === "boardFrames.dependency")
      note = t(task.activity, { key: "AJR-139" });
    else if (task.activity !== undefined) note = t(task.activity);

    return (
      <div
        key={task.id}
        draggable={!isPaused}
        onDragStart={() => {
          setDragging(task.id);
        }}
        onDragEnd={() => {
          setDragging(null);
          setTarget(undefined);
        }}
        className="dw-preview-task"
        data-dragging={dragging === task.id || undefined}
        data-task={task.id}
        data-alert={
          approval || !task.ready || task.activity === "boardFrames.dependency" || undefined
        }
      >
        <TaskCard
          taskKey={task.id}
          title={getTitle(task)}
          state={isPaused && active ? "queued" : taskStates[task.column]}
          stateLabel={status(task)}
          onClick={() => {
            setSelected(task);
          }}
          agentName={t(`management.role.${boardAgent(task)}`)}
          agentProvider={["AJR-149", "AJR-151", "AJR-133"].includes(task.id) ? "Codex" : "Claude"}
          meta={task.cost ?? "$0.00"}
          {...(task.labels === undefined
            ? {}
            : { tags: task.labels.map((item) => t(`boardFrames.label.${item}`)) })}
          {...(task.progress === undefined ? {} : { progress: task.progress })}
          {...(note === undefined ? {} : { question: note })}
          {...(approval
            ? {
                onAnswer: () => {
                  navigate({ page: "design", screen: "approval" });
                },
                answerLabel: t("approvalPreview.review"),
              }
            : {})}
        />
        <CapsuleButton
          className={
            approval ? "dw-board-card-open" : "dw-board-card-open dw-board-card-open--hidden"
          }
          variant="Plain"
          onClick={() => {
            setSelected(task);
          }}
        >
          {t("common.open")}
        </CapsuleButton>
      </div>
    );
  };

  return (
    <div className="dw-review-section">
      <div className="dw-preview-board-actions">
        <h2 className="dw-type-title-m dw-task-title">
          <bdi>Ajrly</bdi>
        </h2>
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
        {(["specifications", "security", "operations"] as const).map((screen) => {
          const key = {
            specifications: "lifecycle.spec.title",
            security: "lifecycle.security.title",
            operations: "lifecycle.ops.title",
          }[screen];
          return (
            <CapsuleButton
              key={screen}
              variant="Plain"
              onClick={() => {
                navigate({ page: "design", screen });
              }}
            >
              {t(key)}
            </CapsuleButton>
          );
        })}
        <div className="dw-board-preview-buttons">
          <CapsuleButton
            onClick={() => {
              navigate({ page: "design", screen: "plan-feature" });
            }}
          >
            {t("dashboardPreview.planAction")}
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
        </div>
      </div>
      <div className="dw-preview-board-actions">
        <label className="dw-select-field">
          <span>{t("boardFrames.label")}</span>
          <select
            value={labelFilter}
            onChange={(event) => {
              setLabelFilter(event.currentTarget.value);
            }}
          >
            <option value="">{t("boardFrames.anyLabel")}</option>
            {["frontend", "backend", "api", "payments", "email", "security"].map((id) => (
              <option key={id} value={id}>
                {t(`boardFrames.label.${id}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="dw-select-field">
          <span>{t("taskFrames.agent")}</span>
          <select
            value={agentFilter}
            onChange={(event) => {
              setAgentFilter(event.currentTarget.value);
            }}
          >
            <option value="">{t("boardFrames.anyAgent")}</option>
            {["builder", "qa", "reviewer", "planner", "security"].map((id) => (
              <option key={id} value={id}>
                {t(id === "security" ? "lifecycle.security.title" : `management.role.${id}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="dw-select-field">
          <span>{t("planPreview.priority")}</span>
          <select
            value={priorityFilter}
            onChange={(event) => {
              setPriorityFilter(event.currentTarget.value);
            }}
          >
            <option value="">{t("boardFrames.anyPriority")}</option>
            {["high", "normal", "low"].map((id) => (
              <option key={id} value={id}>
                {t(`planPreview.priority.${id}`)}
              </option>
            ))}
          </select>
        </label>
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
      {isPaused && (
        <InlineAlert
          tone="Warning"
          title={t("boardFrames.paused")}
          body={t("boardFrames.pausedBody")}
          primary={{
            label: t("boardFrames.resume"),
            onClick: () => {
              setScenario("normal");
            },
          }}
        />
      )}
      {restriction !== null && <InlineAlert tone="Warning" title={t(restriction)} />}
      <div className="dw-board-preview-body">
        {view === "list" && !loading ? (
          <div
            role="tabpanel"
            id="preview-board-panel-list"
            aria-labelledby="preview-board-tab-list"
            className="dw-review-card dw-preview-table dw-board-preview-list"
          >
            <table aria-label={t("workPreview.tasks")}>
              <thead>
                <tr>
                  <th scope="col">{t("boardFrames.select")}</th>
                  {[
                    "wizard.basics.key",
                    "planPreview.taskTitle",
                    "installation.state",
                    "taskFrames.agent",
                    "planPreview.priority",
                    "planPreview.size",
                    "management.usage.cost",
                  ].map((key) => (
                    <th scope="col" key={key}>
                      {t(key)}
                    </th>
                  ))}
                  <th scope="col" aria-sort={oldest ? "ascending" : "descending"}>
                    <button
                      type="button"
                      onClick={() => {
                        setOldest(!oldest);
                      }}
                    >
                      {t("boardFrames.updated")}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ordered.map((task) => (
                  <tr key={task.id} data-checked={marked.includes(task.id) || undefined}>
                    <td>
                      <Checkbox
                        label={
                          <span className="dw-board-check-label">
                            {t("boardFrames.selectTask", { key: task.id })}
                          </span>
                        }
                        checked={marked.includes(task.id)}
                        onChange={(checked) => {
                          setMarked(
                            checked ? [...marked, task.id] : marked.filter((id) => id !== task.id),
                          );
                        }}
                      />
                    </td>
                    <td>
                      <bdi>{task.id}</bdi>
                    </td>
                    <th scope="row">
                      <button
                        type="button"
                        className="dw-app-preview-row-link"
                        onClick={() => {
                          setSelected(task);
                        }}
                      >
                        {getTitle(task)}
                      </button>
                    </th>
                    <td>
                      <Tag tone={task.column === "waiting" ? "warning" : "neutral"}>
                        {status(task)}
                      </Tag>
                    </td>
                    <td>
                      <AgentChip
                        provider="Claude"
                        agentName={t(`management.role.${boardAgent(task)}`)}
                      />
                    </td>
                    <td>{t(`planPreview.priority.${task.priority ?? "normal"}`)}</td>
                    <td>
                      <bdi>{task.size ?? "—"}</bdi>
                    </td>
                    <td>
                      <bdi>{task.cost ?? "$0.00"}</bdi>
                    </td>
                    <td>{task.updated ?? t("taskFrames.yesterday")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div
            role="tabpanel"
            id="preview-board-panel-board"
            aria-labelledby="preview-board-tab-board"
            className="dw-preview-board"
            aria-busy={loading || undefined}
          >
            {columns.map((column) => {
              const items = visible.filter((task) => task.column === column);
              const blocked =
                target === column && draggingTask !== undefined
                  ? dropRestriction(draggingTask, column)
                  : undefined;
              return (
                <div
                  key={column}
                  className="dw-preview-column"
                  data-collapsed={collapsed.includes(column) || undefined}
                  data-drop-blocked={blocked !== undefined || undefined}
                  onDragOver={(event) => {
                    if (dragging !== null) {
                      event.preventDefault();
                      setTarget(column);
                    }
                  }}
                  onDragLeave={(event) => {
                    if (
                      !(event.relatedTarget instanceof Node) ||
                      !event.currentTarget.contains(event.relatedTarget)
                    )
                      setTarget(undefined);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragging !== null) move(dragging, column);
                    setDragging(null);
                    setTarget(undefined);
                  }}
                >
                  {collapsed.includes(column) ? (
                    <ColumnRail
                      title={t(`workPreview.column.${column}`)}
                      count={items.length}
                      onExpand={() => {
                        setCollapsed((current) =>
                          current
                            .filter((item) => item !== column)
                            .concat(
                              column === "backlog" && !current.includes("waiting")
                                ? ["waiting"]
                                : [],
                            ),
                        );
                      }}
                    />
                  ) : (
                    <>
                      <ColumnHeader
                        title={t(`workPreview.column.${column}`)}
                        count={items.length}
                        {...(capacity[column] === undefined || scenario === "empty"
                          ? {}
                          : { capacity: capacity[column] })}
                        state={column === "waiting" ? "awaiting-you" : "normal"}
                        onCollapse={() => {
                          setCollapsed((current) => [
                            ...current.filter((item) => column !== "backlog" || item !== "waiting"),
                            column,
                          ]);
                        }}
                        collapseLabel={t("shell.sidebar.collapse")}
                      />
                      {blocked !== undefined && (
                        <p className="dw-preview-drop-warning" role="status">
                          {t(blocked)}
                        </p>
                      )}
                      {loading
                        ? items.map(({ id }) => (
                            <div key={id} className="dw-review-card dw-board-preview-skeleton">
                              <Skeleton shape="card" />
                            </div>
                          ))
                        : items.map(card)}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {!loading && visible.length === 0 && filtered && scenario !== "empty" && (
          <EmptyState
            className="dw-board-preview-message"
            icon="Search"
            title={t("workPreview.noMatches")}
            body={t("boardFrames.clearLead")}
            action={<CapsuleButton onClick={clear}>{t("libraryFrames.clear")}</CapsuleButton>}
          />
        )}
        {scenario === "empty" && (
          <EmptyState
            className="dw-board-preview-message"
            icon="Board"
            title={t("projectFrames.firstFeature")}
            body={t("projectFrames.firstFeatureBody")}
            action={
              <CapsuleButton
                onClick={() => {
                  navigate({ page: "design", screen: "plan-feature" });
                }}
              >
                {t("dashboardPreview.planAction")}
              </CapsuleButton>
            }
          />
        )}
      </div>
      {scenario !== "empty" && nextTask !== undefined && (
        <DispatcherStrip
          summary={t("boardFrames.next", { key: nextTask.id })}
          details={t("boardFrames.dispatcher")}
          expanded={dispatcher}
          toggleLabel={t("boardFrames.dispatcher")}
          onToggle={() => {
            setDispatcher(!dispatcher);
          }}
        />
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
            setScenario("normal");
            clear();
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
      {selected?.id === "AJR-142" && (
        <TaskDetailSheet
          standalone={showTask}
          onClose={() => {
            setSelected(null);
          }}
        />
      )}
      {selected !== null && selected.id !== "AJR-142" && (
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
export function RunPreview(): React.JSX.Element {
  const { t, locale } = useT();
  const [state, setState] = useState<RunScenario>("running");
  const [tab, setTab] = useState<RunTab>("timeline");
  const [message, setMessage] = useState("");
  const [messageReceipt, setMessageReceipt] = useState("");
  const [answer, setAnswer] = useState("");
  const [questionDraft, setQuestionDraft] = useState("");
  const [filter, setFilter] = useState<"all" | "tool" | "test">("all");
  const [compacted, setCompacted] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [redaction, setRedaction] = useState(true);
  const [transcript, setTranscript] = useState(false);
  const [dialog, setDialog] = useState<"stop" | "export" | "takeover" | null>(null);
  const [takeover, setTakeover] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [includeTimeline, setIncludeTimeline] = useState(true);
  const [includeFiles, setIncludeFiles] = useState(true);
  const [includeCost, setIncludeCost] = useState(true);
  const [noteAttached, setNoteAttached] = useState(false);
  const [exported, setExported] = useState<"done" | "error">();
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
  const events = [
    { kind: "Step", title: "workPreview.start", time: "14:02", seconds: 18 },
    { kind: "Tool", title: "workPreview.readFiles", time: "14:03", seconds: 52 },
    { kind: "Test", title: "workPreview.checks", time: "14:09", seconds: 146 },
    { kind: "Step", title: "workPreview.writingTests", time: "14:13", seconds: 75 },
  ] as const;
  const shownEvents = events.filter(
    (event) => filter === "all" || event.kind.toLowerCase() === filter,
  );

  function saveSummary(): void {
    const summary = [
      "AJR-147",
      t("lifecycle.discussion.subject"),
      ...(includeTimeline ? events.map(({ time, title }) => `${time} ${t(title)}`) : []),
      ...(includeFiles ? ["src/booking/refund.ts", "src/booking/cancel.ts"] : []),
      ...(includeCost ? ["USD 0.42"] : []),
      ...(!privacy && transcript ? [logs] : []),
    ].join("\n");
    void desktop.dialog.saveText("AJR-147-summary.txt", summary).then(
      (saved) => {
        if (saved) setExported("done");
      },
      () => {
        setExported("error");
      },
    );
  }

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
                setQuestionDraft("");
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
      {state === "handoff" && (
        <InlineAlert
          tone="Handoff"
          title={t("runFrames.handoff", { provider: "Codex" })}
          body={t("runFrames.handoffBody", { provider: "Claude" })}
          primary={{
            label: t("runFrames.openCheckpoint"),
            onClick: () => {
              setTab("details");
            },
          }}
        />
      )}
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
      <div
        className="dw-run-preview-grid"
        role="tabpanel"
        id={`preview-run-panel-${tab}`}
        aria-labelledby={`preview-run-tab-${tab}`}
      >
        <div className="dw-review-section">
          {tab === "timeline" && (
            <div className="dw-review-fields">
              <div
                className="dw-review-actions"
                role="group"
                aria-label={t("runFrames.timelineFilter")}
              >
                {(["all", "tool", "test"] as const).map((id) => (
                  <CapsuleButton
                    key={id}
                    aria-pressed={filter === id}
                    variant={filter === id ? "Prominent" : "Glass"}
                    onClick={() => {
                      setFilter(id);
                    }}
                  >
                    {t(`runFrames.event.${id}`)}
                  </CapsuleButton>
                ))}
              </div>
              <ul className="dw-preview-rows dw-review-card">
                {shownEvents.map((event, index) => (
                  <TimelineEvent
                    key={event.time}
                    kind={event.kind}
                    title={t(event.title)}
                    time={event.time}
                    detail={t("runFrames.stepDuration", { seconds: event.seconds })}
                    showLine={index < shownEvents.length - 1}
                  />
                ))}
              </ul>
            </div>
          )}
          {tab === "terminal" && (
            <>
              <Terminal
                state="Read-only"
                status={t(
                  takeover ? "workPreview.takeoverPreview" : "workPreview.terminalReadOnly",
                )}
              >
                <pre>
                  {logs}
                  {locale === "ar" && (
                    <>
                      {String.fromCharCode(10)}
                      <bdi dir="rtl">{t("runFrames.arabicTranscript")}</bdi>
                    </>
                  )}
                </pre>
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
          {tab === "files" && <RefundDiff runThread />}
          {tab === "details" && (
            <div className="dw-review-section">
              <PreviewRows
                title={t("workPreview.environment")}
                rows={[
                  { title: t("runFrames.machine"), description: t("installation.thisMachine") },
                  {
                    title: t("runFrames.workingFolder"),
                    description: <bdi>~/Diwan/worktrees/ajr-147</bdi>,
                  },
                  { title: t("wizard.code.branch"), description: <bdi>agent/ajr-147</bdi> },
                  { title: t("workPreview.checkpoint"), description: <bdi>a3f9c21</bdi> },
                  { title: t("workPreview.provider"), description: <bdi>Claude</bdi> },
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
          {!locked && state !== "question" && (
            <ComposerWithControls
              value={message}
              onChange={setMessage}
              label={t("workPreview.message")}
              placeholder={t("workPreview.message")}
              sendLabel={t("assistant.send")}
              attachLabel={t("assistantPreview.attach")}
              onAttach={() => {
                setNoteAttached(!noteAttached);
              }}
              controls={
                <ControlPill
                  label={t("workPreview.context")}
                  onClick={() => {
                    setTab("details");
                  }}
                />
              }
              {...(noteAttached
                ? {
                    contextRow: (
                      <Tag tone="neutral" mono>
                        refund-rules.md
                      </Tag>
                    ),
                  }
                : {})}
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
          disabled: dialog === "export" && privacy && !redaction,
          onClick: () => {
            if (dialog === "stop") setState("done");
            if (dialog === "takeover") setTakeover(true);
            if (dialog === "export") {
              setExported(undefined);
              saveSummary();
            }
            setDialog(null);
          },
        }}
      >
        {dialog === "export" && (
          <div className="dw-review-fields">
            <Toggle
              label={t("workPreview.private")}
              checked={privacy}
              onChange={(next) => {
                setPrivacy(next);
                if (next) setTranscript(false);
              }}
            />
            <Toggle
              label={t("workPreview.timeline")}
              checked={includeTimeline}
              onChange={setIncludeTimeline}
            />
            <Toggle
              label={t("workPreview.files")}
              checked={includeFiles}
              onChange={setIncludeFiles}
            />
            <Toggle label={t("runFrames.cost")} checked={includeCost} onChange={setIncludeCost} />
            <Toggle label={t("runFrames.redact")} checked={redaction} onChange={setRedaction} />
            <Toggle
              label={t("runFrames.includeTranscript")}
              checked={transcript}
              onChange={setTranscript}
              disabled={privacy}
            />
            {privacy && (
              <InlineAlert
                tone="Warning"
                title={t("runFrames.privateExport")}
                body={t("runFrames.privateExportBody")}
              />
            )}
          </div>
        )}
      </ModalShell>
    </div>
  );
}

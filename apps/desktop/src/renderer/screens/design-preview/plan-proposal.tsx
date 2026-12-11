import {
  AgentChip,
  CapsuleButton,
  Checkbox,
  EmptyState,
  GlassIconButton,
  GraphNode,
  InlineAlert,
  ModalShell,
  ProposedTaskRow,
  SectionHeader,
  Skeleton,
  Tag,
  TextArea,
  TextField,
} from "@diwan/ui";
import { useId, useState } from "react";

import { type Translator, useT } from "../../i18n.js";
import { navigate, navigateWithinWorkflow, parseRoute } from "../../route.js";
import { useShell } from "../../shell/shell-context.js";
import { HomePreview } from "./dashboard.js";
import { BoardPreview } from "./work.js";

const taskKeys = ["P-1", "P-2", "P-3", "P-4", "P-5", "P-6"] as const;
type TaskKey = (typeof taskKeys)[number];
type PlanState = "review" | "drafting" | "accepted" | "discarded" | "board" | "dispatched" | "home";

interface ProposedTask {
  key: TaskKey;
  title: string;
  role: "builder" | "docs";
  size: "S" | "M" | "L";
  priority: "high" | "normal" | "low";
  after: TaskKey[];
  criteria: string;
  paths: string;
  labels: string;
  accepted: boolean;
}

const positions = {
  "P-1": { column: 1, row: 0 },
  "P-2": { column: 0, row: 1 },
  "P-3": { column: 2, row: 1 },
  "P-4": { column: 2, row: 2 },
  "P-5": { column: 0, row: 2 },
  "P-6": { column: 2, row: 3 },
} satisfies Record<TaskKey, { column: number; row: number }>;

const dependencies: Record<TaskKey, TaskKey[]> = {
  "P-1": [],
  "P-2": [],
  "P-3": ["P-1"],
  "P-4": ["P-2", "P-3"],
  "P-5": ["P-2"],
  "P-6": ["P-4"],
};

const initialPaths: Partial<Record<TaskKey, string>> = {
  "P-3": "src/billing/refund.ts, src/billing/rates.ts",
  "P-5": "infra/**",
};

function initialCriteria(key: TaskKey, t: Translator["t"]): string {
  if (key === "P-6") return "";
  if (key === "P-3") {
    return [1, 2, 3].map((i) => t(`planPreview.refundCriterion${String(i)}`)).join("\n");
  }
  return t("planPreview.fixtureCriterion");
}

function initialTasks(t: Translator["t"]): ProposedTask[] {
  return taskKeys.map((key, index) => ({
    key,
    title: t(`planPreview.task${String(index + 1)}`),
    role: key === "P-6" ? "docs" : "builder",
    size: index === 0 || index > 3 ? "S" : "M",
    priority: "normal",
    after: dependencies[key],
    criteria: initialCriteria(key, t),
    paths: initialPaths[key] ?? "",
    labels: key === "P-3" ? "backend, payments" : "",
    accepted: false,
  }));
}

function PlanGraph({
  tasks,
  selected,
  onSelect,
  drafting,
}: Readonly<{
  tasks: ProposedTask[];
  selected: TaskKey | null;
  onSelect: (key: TaskKey) => void;
  drafting: boolean;
}>): React.JSX.Element {
  const { t } = useT();
  const arrow = useId();
  const present = new Set(tasks.map((task) => task.key));

  return (
    <section className="dw-review-card dw-review-section">
      <SectionHeader label={t("planPreview.dependencies")} />
      <div className="dw-plan-graph">
        {drafting ? (
          taskKeys.slice(0, 4).map((key) => (
            <div className="dw-plan-graph__node" key={key} data-task={key}>
              <Skeleton shape="graph-node" />
            </div>
          ))
        ) : (
          <>
            <svg
              className="dw-plan-graph__edges"
              viewBox="0 0 300 464"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <marker id={arrow} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                  <path d="M1 1 L5 3 L1 5" fill="none" stroke="currentColor" />
                </marker>
              </defs>
              {tasks.flatMap((task) =>
                task.after
                  .filter((key) => present.has(key))
                  .map((key) => {
                    const from = positions[key];
                    const to = positions[task.key];
                    const x1 = from.column * 80 + 70;
                    const x2 = to.column * 80 + 70;
                    const y1 = from.row * 116 + 91;
                    const y2 = to.row * 116 - 5;
                    const mid = (y1 + y2) / 2;
                    return (
                      <path
                        key={`${key}-${task.key}`}
                        d={`M${String(x1)} ${String(y1)} C${String(x1)} ${String(mid)} ${String(x2)} ${String(mid)} ${String(x2)} ${String(y2)}`}
                        stroke="currentColor"
                        strokeWidth="1"
                        fill="none"
                        markerEnd={`url(#${arrow})`}
                      />
                    );
                  }),
              )}
            </svg>
            {tasks.map((task) => {
              const role = t(`planPreview.role.${task.role}`);
              return (
                <div className="dw-plan-graph__node" key={task.key} data-task={task.key}>
                  <GraphNode
                    taskKey={task.key}
                    title={task.title}
                    state={task.accepted ? "done" : "queued"}
                    stateLabel={`${role} · ${task.size}`}
                    selected={selected === task.key}
                    onClick={() => {
                      onSelect(task.key);
                    }}
                  />
                </div>
              );
            })}
          </>
        )}
      </div>
    </section>
  );
}

function PlanTaskEditor({
  task,
  tasks,
  onChange,
}: Readonly<{
  task: ProposedTask;
  tasks: ProposedTask[];
  onChange: (update: Partial<ProposedTask>) => void;
}>): React.JSX.Element {
  const { t } = useT();
  const earlier = tasks.filter(
    (candidate) =>
      candidate.key < task.key && positions[candidate.key].row < positions[task.key].row,
  );

  return (
    <div className="dw-review-fields dw-review-details">
      <TextField
        label={t("planPreview.taskTitle")}
        value={task.title}
        onChange={(event) => {
          onChange({ title: event.currentTarget.value });
        }}
      />
      <div className="dw-review-field-pair">
        <label className="dw-select-field">
          <span className="dw-type-body-s-strong">{t("planPreview.size")}</span>
          <select
            value={task.size}
            onChange={(event) => {
              const size = (["S", "M", "L"] as const).find(
                (value) => value === event.currentTarget.value,
              );
              if (size !== undefined) onChange({ size });
            }}
          >
            <option value="S">S</option>
            <option value="M">M</option>
            <option value="L">L</option>
          </select>
        </label>
        <label className="dw-select-field">
          <span className="dw-type-body-s-strong">{t("planPreview.priority")}</span>
          <select
            value={task.priority}
            onChange={(event) => {
              const priority = (["low", "normal", "high"] as const).find(
                (value) => value === event.currentTarget.value,
              );
              if (priority !== undefined) onChange({ priority });
            }}
          >
            {(["low", "normal", "high"] as const).map((priority) => (
              <option key={priority} value={priority}>
                {t(`planPreview.priority.${priority}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <TextArea
        label={t("planPreview.criteria")}
        rows={3}
        value={task.criteria}
        onChange={(event) => {
          onChange({ criteria: event.currentTarget.value });
        }}
      />
      <div className="dw-review-field-pair">
        <TextField
          label={t("planPreview.labels")}
          dir="ltr"
          value={task.labels}
          onChange={(event) => {
            onChange({ labels: event.currentTarget.value });
          }}
        />
        <TextField
          label={t("planPreview.paths")}
          dir="ltr"
          value={task.paths}
          onChange={(event) => {
            onChange({ paths: event.currentTarget.value });
          }}
        />
      </div>
      {earlier.length > 0 && (
        <fieldset className="dw-plan-dependencies">
          <legend className="dw-type-body-s-strong">{t("planPreview.dependencies")}</legend>
          {earlier.map(({ key }) => (
            <Checkbox
              key={key}
              label={<bdi>{key}</bdi>}
              checked={task.after.includes(key)}
              onChange={(checked) => {
                onChange({
                  after: checked ? [...task.after, key] : task.after.filter((id) => id !== key),
                });
              }}
            />
          ))}
        </fieldset>
      )}
    </div>
  );
}

export function PlanFeaturePreview(): React.JSX.Element {
  const { t } = useT();
  const [description, setDescription] = useState(() => t("planFeature.sample"));
  const [submitted, setSubmitted] = useState(false);

  if (submitted) return <PlanProposalPreview initiallyDrafting request={description.trim()} />;

  function close(): void {
    if (parseRoute(window.location.hash).page === "workflow") navigate({ page: "board" });
    else navigateWithinWorkflow("home");
  }

  return (
    <ModalShell
      open
      onOpenChange={close}
      title={t("dashboardPreview.planAction")}
      subtitle={t("planFeature.project")}
      size="568"
      closeLabel={t("common.close")}
    >
      <form
        className="dw-review-fields"
        onSubmit={(event) => {
          event.preventDefault();
          if (description.trim()) setSubmitted(true);
        }}
      >
        {parseRoute(window.location.hash).page === "workflow" && (
          <InlineAlert tone="Info" title={t("desktopWorkflow.sample")} />
        )}
        <TextArea
          label={t("planFeature.feature")}
          required
          rows={5}
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
          }}
        />
        <p className="dw-text-secondary">{t("planFeature.estimate")}</p>
        <div className="dw-review-actions">
          <CapsuleButton type="button" variant="Glass" onClick={close}>
            {t("common.cancel")}
          </CapsuleButton>
          <CapsuleButton type="submit" disabled={!description.trim()}>
            {t("planFeature.submit")}
          </CapsuleButton>
        </div>
      </form>
    </ModalShell>
  );
}

export function PlanProposalPreview({
  initiallyDrafting = false,
  request,
}: Readonly<{ initiallyDrafting?: boolean; request?: string }>): React.JSX.Element {
  const { t, intl } = useT();
  const { setSidePanel } = useShell();
  const [state, setState] = useState<PlanState>(initiallyDrafting ? "drafting" : "review");
  const [tasks, setTasks] = useState(() => initialTasks(t));
  const [selected, setSelected] = useState<TaskKey | null>(null);
  const [dialog, setDialog] = useState<"discard" | "replan" | null>(null);
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState<"copied" | "copyFailed" | null>(null);
  const cost = new Intl.NumberFormat(intl, { style: "currency", currency: "USD" }).format(0.31);
  const ready = tasks.filter((task) => task.criteria.trim() !== "").length;

  function reviewAgain(): void {
    setTasks(initialTasks(t));
    setState("review");
    setSelected(null);
    setFeedback(null);
    setNotes("");
  }

  function editTask(key: TaskKey, update: Partial<ProposedTask>): void {
    setTasks((current) =>
      current.map((task) => (task.key === key ? { ...task, ...update } : task)),
    );
  }

  function acceptPlan(): void {
    setTasks((current) => current.map((task) => ({ ...task, accepted: true })));
    setSelected(null);
    setState("accepted");
  }

  function removeTask(key: TaskKey): void {
    setTasks((current) =>
      current
        .filter((task) => task.key !== key)
        .map((task) => ({ ...task, after: task.after.filter((parent) => parent !== key) })),
    );
    if (selected === key) setSelected(null);
  }

  async function copyPlan(): Promise<void> {
    const text = tasks.map((task) => `- ${task.key} ${task.title}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setFeedback("copied");
    } catch {
      setFeedback("copyFailed");
    }
  }

  if (state === "discarded") {
    return (
      <EmptyState
        icon="Board"
        title={t("planPreview.discarded")}
        body={t("planPreview.discardedLead")}
        action={<CapsuleButton onClick={reviewAgain}>{t("designPreview.reset")}</CapsuleButton>}
      />
    );
  }

  const readyToDispatch = tasks
    .filter((task) => task.after.length === 0 && task.criteria.trim() !== "")
    .slice(0, 2);
  if (state === "board" || state === "dispatched" || state === "home") {
    const boardTasks = tasks.map((task, index) => {
      const ready = task.criteria.trim() !== "";
      const id = `AJR-${String(151 + index)}`;
      const working = state !== "board" && readyToDispatch.includes(task);
      const initialColumn = ready ? ("ready" as const) : ("backlog" as const);
      return {
        id,
        titleKey: "",
        title: task.title,
        column: working ? ("working" as const) : initialColumn,
        ready,
      };
    });

    return (
      <div className="dw-review-section">
        <div className="dw-review-actions">
          {state === "board" && (
            <CapsuleButton
              variant="Prominent"
              disabled={readyToDispatch.length === 0}
              onClick={() => {
                setState("dispatched");
              }}
            >
              {t("planFrames.dispatch")}
            </CapsuleButton>
          )}
          {state === "dispatched" && (
            <CapsuleButton
              variant="Prominent"
              onClick={() => {
                setState("home");
              }}
            >
              {t("nav.home")}
            </CapsuleButton>
          )}
          <CapsuleButton variant="Glass" onClick={reviewAgain}>
            {t("designPreview.reset")}
          </CapsuleButton>
        </div>
        {state === "dispatched" && (
          <InlineAlert
            tone="Info"
            title={t("planFrames.runStarted", { count: readyToDispatch.length })}
          />
        )}
        {state === "home" ? (
          <HomePreview
            initial="clear"
            started={boardTasks.filter(({ column }) => column === "working")}
          />
        ) : (
          <BoardPreview key={state} plannedTasks={boardTasks} />
        )}
      </div>
    );
  }

  return (
    <div className="dw-review-section">
      <header className="dw-review-heading">
        <div className="dw-heading">
          <h1 className="dw-type-title-l">{t("planPreview.heading")}</h1>
          <div className="dw-review-actions dw-type-caption dw-text-secondary">
            <AgentChip provider="Claude" agentName={t("management.role.planner")} role="Claude" />
            {state === "drafting"
              ? t("planPreview.drafting")
              : t("planFrames.estimate", { count: tasks.length, cost })}
          </div>
        </div>
        {state !== "accepted" && (
          <div className="dw-review-actions">
            <details className="dw-plan-menu">
              <summary className="dw-type-body-s" aria-label={t("planPreview.more")}>
                …
              </summary>
              <div className="dw-review-card dw-review-list">
                <CapsuleButton
                  variant="Plain"
                  onClick={() => {
                    setDialog("replan");
                  }}
                >
                  {t("planPreview.replan")}
                </CapsuleButton>
                <CapsuleButton variant="Plain" onClick={() => void copyPlan()}>
                  {t("planPreview.copy")}
                </CapsuleButton>
                <CapsuleButton
                  variant="Plain"
                  onClick={() => {
                    setSidePanel("assistant");
                  }}
                >
                  {t("planPreview.ask")}
                </CapsuleButton>
              </div>
            </details>
            <CapsuleButton
              disabled={state === "drafting"}
              onClick={() => {
                setDialog("discard");
              }}
            >
              {t("planPreview.discard")}
            </CapsuleButton>
            <CapsuleButton
              variant="Prominent"
              disabled={
                state === "drafting" ||
                tasks.length === 0 ||
                tasks.some((task) => task.title.trim() === "")
              }
              onClick={acceptPlan}
            >
              {t("planPreview.accept")}
            </CapsuleButton>
          </div>
        )}
      </header>
      {request && (
        <section className="dw-review-card dw-review-fields">
          <strong>{t("desktopWorkflow.planRequest")}</strong>
          <p className="dw-text-secondary">
            <bdi dir="auto">{request}</bdi>
          </p>
        </section>
      )}
      {feedback !== null && (
        <InlineAlert
          tone={feedback === "copied" ? "Info" : "Error"}
          title={t(`planPreview.${feedback}`)}
        />
      )}
      <div className="dw-plan-layout">
        <PlanGraph
          tasks={tasks}
          selected={selected}
          onSelect={setSelected}
          drafting={state === "drafting"}
        />
        <section className="dw-review-list">
          <SectionHeader label={t("planPreview.tasks")} />
          {state === "review" && tasks.some((task) => task.key === "P-5") && (
            <InlineAlert
              tone="Warning"
              title={t("planPreview.securityWarning")}
              body={t("planPreview.securityLead")}
            />
          )}
          {state === "review" &&
            tasks.some((task) => task.key === "P-3") &&
            tasks.some((task) => task.key === "P-4") && (
              <InlineAlert
                tone="Warning"
                title={t("planPreview.overlapWarning")}
                body={t("planPreview.overlapLead")}
              />
            )}
          {state === "drafting" && (
            <>
              <InlineAlert
                tone="Info"
                title={t("planPreview.drafting")}
                body={t("planPreview.draftingLead")}
              />
              {taskKeys.slice(0, 5).map((key) => (
                <div className="dw-review-card dw-plan-placeholder" key={key}>
                  <Skeleton shape="row" />
                </div>
              ))}
              <CapsuleButton
                onClick={() => {
                  setState("review");
                }}
              >
                {t("planPreview.showDraft")}
              </CapsuleButton>
            </>
          )}
          {state === "accepted" && (
            <InlineAlert
              tone="Info"
              title={t("planPreview.accepted", { ready, backlog: tasks.length - ready })}
              {...(ready < tasks.length ? { body: t("planFrames.backlogReason") } : {})}
              primary={{
                label: t("home.allClear.openBoard"),
                onClick: () => {
                  setState("board");
                },
              }}
            />
          )}
          {state !== "drafting" &&
            tasks.map((task) => (
              <article key={task.key} className="dw-plan-task dw-review-list">
                <div
                  className="dw-plan-task__row"
                  data-selected={selected === task.key || undefined}
                >
                  <button
                    type="button"
                    className="dw-plan-task__open"
                    disabled={state === "accepted"}
                    aria-expanded={selected === task.key}
                    onClick={() => {
                      setSelected(selected === task.key ? null : task.key);
                    }}
                  >
                    <ProposedTaskRow taskKey={task.key} title={task.title} />
                  </button>
                  <div className="dw-plan-task__pills">
                    <Tag tone="neutral">{t(`planPreview.role.${task.role}`)}</Tag>
                    <Tag tone="neutral">{task.size}</Tag>
                    <Tag tone="neutral">
                      {task.after.length === 0
                        ? t("planPreview.independent")
                        : t("planPreview.after", { tasks: task.after.join(", ") })}
                    </Tag>
                  </div>
                  {state === "accepted" ? (
                    <Tag tone={task.criteria.trim() === "" ? "neutral" : "success"}>
                      {t(task.criteria.trim() === "" ? "planPreview.backlog" : "planPreview.ready")}
                    </Tag>
                  ) : (
                    <div className="dw-review-actions">
                      <GlassIconButton
                        icon="Check"
                        label={t("planPreview.acceptTask")}
                        aria-pressed={task.accepted}
                        onClick={() => {
                          editTask(task.key, { accepted: !task.accepted });
                        }}
                      />
                      <GlassIconButton
                        icon="Close"
                        label={t("planPreview.removeTask")}
                        onClick={() => {
                          removeTask(task.key);
                        }}
                      />
                    </div>
                  )}
                </div>
                {state === "review" && selected === task.key && (
                  <PlanTaskEditor
                    task={task}
                    tasks={tasks}
                    onChange={(update) => {
                      editTask(task.key, update);
                    }}
                  />
                )}
              </article>
            ))}
        </section>
      </div>
      <ModalShell
        open={dialog === "discard"}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        title={t("planPreview.discardTitle")}
        subtitle={t("planFrames.discardBody", { count: tasks.length, cost })}
        closeLabel={t("common.close")}
        size="520"
        className="dw-app-preview-pause"
        secondaryAction={{
          label: t("planFrames.keepReviewing"),
          onClick: () => {
            setDialog(null);
          },
        }}
        primaryAction={{
          label: t("planPreview.discard"),
          tone: "danger",
          onClick: () => {
            setDialog(null);
            setState("discarded");
          },
        }}
      >
        {null}
      </ModalShell>
      <ModalShell
        open={dialog === "replan"}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        title={t("planPreview.replan")}
        subtitle={t("planPreview.replanLead")}
        closeLabel={t("common.close")}
        size="568"
        secondaryAction={{
          label: t("common.cancel"),
          onClick: () => {
            setDialog(null);
          },
        }}
        primaryAction={{
          label: t("planPreview.startReplan"),
          disabled: notes.trim() === "",
          onClick: () => {
            setDialog(null);
            setState("drafting");
          },
        }}
      >
        <div className="dw-review-fields">
          <TextArea
            label={t("planPreview.notes")}
            helper={t("planFrames.replanEstimate", {
              provider: "Claude",
              cost: new Intl.NumberFormat(intl, { style: "currency", currency: "USD" }).format(0.3),
            })}
            value={notes}
            rows={4}
            onChange={(event) => {
              setNotes(event.currentTarget.value);
            }}
          />
        </div>
      </ModalShell>
    </div>
  );
}

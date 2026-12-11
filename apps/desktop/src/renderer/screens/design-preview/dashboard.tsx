import {
  AgentChip,
  CapsuleButton,
  DeliveryRow,
  DigestCard,
  EmptyState,
  GlassIconButton,
  Icon,
  InlineAlert,
  ModalShell,
  Progress,
  RunRow,
  NotificationItem,
  SidePanelShell,
  SideSheetShell,
  Tabs,
  Tag,
  TextField,
} from "@diwan/ui";
import { type KeyboardEvent, type KeyboardEventHandler, useRef, useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { useShell } from "../../shell/shell-context.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

const inboxTabs = ["needsYou", "updates", "info"] as const;
type InboxTab = (typeof inboxTabs)[number];
const inboxStates = ["ready", "quiet", "offline", "empty"] as const;
const homeStates = ["ready", "clear", "paused", "offline"] as const;
type InboxState = (typeof inboxStates)[number];
type HomeState = (typeof homeStates)[number];

export function QuestionPreview({
  inline = false,
  onAnswered,
  onActionKeyDown,
}: Readonly<{
  inline?: boolean;
  onAnswered?: () => void;
  onActionKeyDown?: KeyboardEventHandler<HTMLButtonElement>;
}> = {}): React.JSX.Element {
  const { t } = useT();
  const [editing, setEditing] = useState(inline);
  const [draft, setDraft] = useState("");
  const [answer, setAnswer] = useState("");
  const answerAction =
    answer === "" && !editing
      ? {
          actionLabel: t("dashboardPreview.answer"),
          onAction: () => {
            setEditing(true);
          },
        }
      : {};
  return (
    <div
      className={inline ? "dw-review-card dw-home-preview-question" : "dw-review-section"}
      data-answered={answer !== "" || undefined}
    >
      {inline ? (
        <div className="dw-review-list">
          <span className="dw-type-caption dw-text-secondary">
            {t("planPreview.role.builder")} · <bdi>AJR-142</bdi>
          </span>
          <strong>{t("dashboardPreview.question")}</strong>
        </div>
      ) : (
        <NotificationItem
          severity="needs-you"
          title={t("dashboardPreview.questionTitle")}
          body={t("dashboardPreview.question")}
          timestamp="AJR-142"
          read={answer !== ""}
          onActionKeyDown={onActionKeyDown}
          {...answerAction}
        />
      )}
      {editing && (
        <form
          className={inline ? "dw-review-fields" : "dw-review-card dw-review-fields"}
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft.trim()) return;
            setAnswer(draft.trim());
            setEditing(false);
            onAnswered?.();
          }}
        >
          <TextField
            label={t("dashboardPreview.yourAnswer")}
            autoFocus={!inline}
            placeholder={t("taskFrames.answerPlaceholder")}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
          />
          <div className="dw-review-actions">
            <CapsuleButton
              variant="Prominent"
              type="submit"
              disabled={!draft.trim()}
              onKeyDown={onActionKeyDown}
            >
              {t("dashboardPreview.sendAnswer")}
            </CapsuleButton>
            {!inline && (
              <CapsuleButton
                variant="Glass"
                onKeyDown={onActionKeyDown}
                onClick={() => {
                  setEditing(false);
                }}
              >
                {t("common.cancel")}
              </CapsuleButton>
            )}
          </div>
        </form>
      )}
      {answer && (
        <InlineAlert
          tone="Info"
          title={t("dashboardPreview.answerSaved")}
          body={<span dir="auto">{answer}</span>}
        />
      )}
    </div>
  );
}

const homeRuns = [
  {
    id: "AJR-147",
    title: "lifecycle.discussion.subject",
    activity: "workPreview.writingTests",
    met: 3,
    cost: "$0.42",
  },
  {
    id: "AJR-139",
    title: "workPreview.pagination",
    activity: "homeFrames.fixingComments",
    met: 4,
    cost: "$0.18",
  },
  {
    id: "DW-24",
    title: "homeFrames.telegram",
    activity: "workPreview.readFiles",
    met: 1,
    cost: "$0.06",
  },
] as const;

export function HomePreview({
  initial = "ready",
  started,
  reviewResolved = false,
  onReview,
  onDeny,
  backdrop = false,
  compact = false,
}: Readonly<{
  initial?: HomeState;
  started?: readonly { id: string; title: string }[];
  reviewResolved?: boolean;
  onReview?: () => void;
  onDeny?: () => void;
  backdrop?: boolean;
  compact?: boolean;
}> = {}): React.JSX.Element {
  const { t } = useT();
  const { ownerName, showToast } = useShell();
  const [state, setState] = useState<HomeState>(initial);
  const [confirm, setConfirm] = useState(false);
  const [retro, setRetro] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [muted, setMuted] = useState<readonly string[]>([]);
  const paused = state === "paused";
  const clear = state === "clear";
  const displayedRuns = compact ? homeRuns.slice(0, 2) : homeRuns;
  const runCount = homeRuns.length + (started?.length ?? 0);
  const needsCount = clear ? 0 : Number(!reviewResolved) + Number(!answered) + Number(!compact);
  const openRun = () => {
    navigateWithinWorkflow("run");
  };
  const deny =
    onDeny ??
    (() => {
      navigateWithinWorkflow("approval-deny");
    });
  const review =
    onReview ??
    (() => {
      navigateWithinWorkflow("approval");
    });

  return (
    <div className="dw-review-section dw-home-preview" data-compact={compact || undefined}>
      <div className="dw-home-preview-layout">
        <div className="dw-review-section dw-home-preview-main">
          <PreviewHeading
            title={t("home.greeting.afternoon", { name: ownerName })}
            body={
              paused
                ? t("homeFrames.allPaused")
                : t("home.summary", { running: runCount, machines: 2 })
            }
          >
            {!backdrop && (
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  if (paused) setState("ready");
                  else setConfirm(true);
                }}
              >
                {t(paused ? "shell.resumeAll" : "shell.pauseAll")}
              </CapsuleButton>
            )}
          </PreviewHeading>
          {state === "offline" && (
            <InlineAlert
              tone="Info"
              title={t("home.offline.title", { time: "14:02" })}
              body={t("home.offline.body")}
            />
          )}
          {paused && (
            <InlineAlert
              tone="Warning"
              title={t("home.paused.title")}
              body={t("homeFrames.pausedBody")}
            />
          )}
          <section className="dw-review-fields">
            <div className="dw-review-actions dw-preview-split">
              <div className="dw-review-actions">
                <h2 className="dw-type-title-m dw-task-title">{t("home.needsYou")}</h2>
                {needsCount > 0 && !compact && (
                  <Tag tone="warning" mono>
                    {String(needsCount)}
                  </Tag>
                )}
              </div>
              {!compact && !clear && (
                <CapsuleButton
                  variant="Plain"
                  onClick={() => {
                    showToast(t("homeFrames.noLowRisk"));
                  }}
                >
                  {t("homeFrames.approveLowRisk")}
                </CapsuleButton>
              )}
            </div>
            {clear ? (
              <EmptyState
                icon="Inbox"
                title={t("home.allClear.title")}
                body={t("home.allClear.body", { agents: runCount })}
                action={
                  <CapsuleButton
                    variant="Prominent"
                    onClick={() => {
                      navigateWithinWorkflow("board");
                    }}
                  >
                    {t("home.allClear.openBoard")}
                  </CapsuleButton>
                }
              />
            ) : (
              <>
                {!reviewResolved && (
                  <div className="dw-review-card dw-home-attention dw-home-approval">
                    <span className="dw-home-attention__icon">
                      <Icon name="Shield" size={18} />
                    </span>
                    <div className="dw-home-attention__text">
                      <strong>{t("dashboardPreview.merge")}</strong>
                      <span className="dw-type-caption dw-text-secondary">
                        {t("homeFrames.mergeContext")} · <bdi>AJR-142</bdi>
                      </span>
                    </div>
                    <CapsuleButton variant="Glass" onClick={deny}>
                      {t("approvalPreview.deny")}
                    </CapsuleButton>
                    <CapsuleButton variant="Prominent" onClick={review}>
                      {t("approvalPreview.approve")}
                    </CapsuleButton>
                  </div>
                )}
                {compact ? (
                  <button
                    type="button"
                    className="dw-review-card dw-home-attention dw-home-approval dw-home-compact-task"
                    onClick={() => {
                      navigateWithinWorkflow("task");
                    }}
                  >
                    <span className="dw-home-attention__dot" aria-hidden="true" />
                    <bdi className="dw-type-caption dw-text-secondary">AJR-142</bdi>
                    <strong>{t("workPreview.cancel")}</strong>
                  </button>
                ) : (
                  <QuestionPreview
                    inline
                    onAnswered={() => {
                      setAnswered(true);
                    }}
                  />
                )}
                {!compact && (
                  <button
                    type="button"
                    className="dw-review-card dw-home-attention dw-home-failed"
                    onClick={openRun}
                  >
                    <span className="dw-home-attention__dot" aria-hidden="true" />
                    <bdi className="dw-type-caption dw-text-secondary">AJR-151</bdi>
                    <strong>{t("homeFrames.failedReceipt")}</strong>
                  </button>
                )}
              </>
            )}
          </section>
          <section className="dw-review-fields">
            <div className="dw-review-actions">
              <h2 className="dw-type-title-m dw-task-title">{t("home.runningNow")}</h2>
              <Tag tone="neutral" mono>
                {String(runCount)}
              </Tag>
            </div>
            {displayedRuns.map((run) => {
              const runPaused = paused || muted.includes(run.id);
              return (
                <RunRow
                  key={run.id}
                  agent={
                    <AgentChip
                      provider="Claude"
                      agentName={t("planPreview.role.builder")}
                      role={t("homeFrames.implementer")}
                    />
                  }
                  taskKey={run.id}
                  title={t(run.title)}
                  activity={t(runPaused ? "homeFrames.pausedStep" : run.activity)}
                  state={runPaused ? "Paused" : "Running"}
                  criteria={{ met: run.met, total: 5 }}
                  cost={run.cost}
                  onOpen={openRun}
                  control={{
                    label: t(runPaused ? "run.action.resume" : "run.action.pause"),
                    disabled: paused,
                    onClick: () => {
                      setMuted(
                        runPaused ? muted.filter((id) => id !== run.id) : [...muted, run.id],
                      );
                    },
                  }}
                />
              );
            })}
            {(started ?? []).map(({ id, title }) => (
              <RunRow
                key={id}
                agent={<AgentChip provider="Claude" agentName={t("planPreview.role.builder")} />}
                taskKey={id}
                title={title}
                activity={t("workPreview.start")}
                state={paused ? "Paused" : "Running"}
                criteria={null}
                cost=""
                onOpen={openRun}
              />
            ))}
          </section>
          {!clear && !compact && (
            <div className="dw-review-fields">
              <h2 className="dw-type-title-m dw-task-title">{t("home.sinceYouLastLooked")}</h2>
              <DigestCard
                summary={t("dashboardPreview.digest")}
                byline={t("dashboardPreview.byline")}
                actionLabel={t("dashboardPreview.retro")}
                onAction={() => {
                  setRetro(true);
                }}
              />
            </div>
          )}
        </div>
        {!compact && (
          <aside className="dw-review-section dw-home-preview-aside">
            <section className="dw-review-fields">
              <h2 className="dw-type-title-m dw-task-title">{t("home.usageToday")}</h2>
              <button
                className="dw-review-card dw-home-provider"
                type="button"
                onClick={() => {
                  navigateWithinWorkflow("usage");
                }}
              >
                <AgentChip
                  provider="Claude"
                  agentName="Claude Max"
                  role={t("installation.active")}
                />
                <Progress value={0.42} />
                <span className="dw-type-caption dw-text-secondary">
                  {t("homeFrames.activeUsage")}
                </span>
              </button>
              <button
                className="dw-review-card dw-home-provider"
                type="button"
                onClick={() => {
                  navigateWithinWorkflow("usage");
                }}
              >
                <AgentChip provider="Codex" agentName="Codex" role={t("homeFrames.cooldown")} />
                <Progress value={1} tone="Warning" />
                <span className="dw-type-caption dw-text-secondary">
                  {t("homeFrames.limitReset")}
                </span>
              </button>
            </section>
            {!clear && (
              <PreviewRows
                title={t("home.readyQueue")}
                rows={[
                  {
                    id: "AJR-151",
                    title: t("workPreview.receipt"),
                    description: <bdi>AJR-151</bdi>,
                  },
                  {
                    id: "AJR-152",
                    title: t("workPreview.report"),
                    description: <bdi>AJR-152</bdi>,
                  },
                  {
                    id: "AJR-153",
                    title: t("homeFrames.webhooks"),
                    description: <bdi>AJR-153</bdi>,
                  },
                ]}
              />
            )}
          </aside>
        )}
      </div>
      {!backdrop && (
        <label className="dw-select-field dw-home-preview-controls">
          <span>{t("languagesPreview.scenario")}</span>
          <select
            value={state}
            onChange={(event) => {
              const next = homeStates.find((id) => id === event.currentTarget.value);
              if (next !== undefined) setState(next);
            }}
          >
            {homeStates.map((id) => (
              <option key={id} value={id}>
                {t(`dashboardPreview.state.${id}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      <ModalShell
        open={confirm}
        onOpenChange={setConfirm}
        size="358"
        title={t("homeFrames.pauseTitle")}
        closeLabel={t("common.close")}
        secondaryAction={{
          label: t("common.cancel"),
          onClick: () => {
            setConfirm(false);
          },
        }}
        primaryAction={{
          label: t("shell.pauseAll"),
          onClick: () => {
            setConfirm(false);
            setState("paused");
          },
        }}
      >
        <p>{t("homeFrames.pauseBody")}</p>
      </ModalShell>
      {retro && (
        <SideSheetShell
          open
          title={t("dashboardPreview.retro")}
          closeLabel={t("common.close")}
          onClose={() => {
            setRetro(false);
          }}
        >
          <p>{t("dashboardPreview.retroBody")}</p>
        </SideSheetShell>
      )}
    </div>
  );
}

export function InboxPreview(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<InboxTab>("needsYou");
  const [state, setState] = useState<InboxState>("ready");
  const [thread, setThread] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const [rail, setRail] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const panel = useRef<HTMLElement>(null);

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key === "Escape" && delivery) {
      event.stopPropagation();
      setDelivery(false);
      return;
    }
    const key = event.key.toLowerCase();
    if (!["arrowdown", "arrowup", "j", "k"].includes(key)) return;
    const buttons = [
      ...(panel.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []),
    ];
    const current = buttons.indexOf(event.currentTarget);
    if (current === -1) return;
    const step = key === "arrowdown" || key === "j" ? 1 : -1;
    const index = (current + step + buttons.length) % buttons.length;
    event.preventDefault();
    buttons[index]?.focus();
  }

  const scene = (
    <div className="dw-review-section dw-inbox-preview-body">
      <div className="dw-review-actions">
        <label>
          {t("languagesPreview.scenario")}{" "}
          <select
            value={state}
            onChange={(event) => {
              setState(event.target.value as InboxState);
            }}
          >
            {inboxStates.map((id) => (
              <option key={id} value={id}>
                {t(`dashboardPreview.state.${id}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Tabs
        items={inboxTabs.map((id) => ({ id, label: t(`inbox.filter.${id}`) }))}
        selected={tab}
        onSelect={(next) => {
          setTab(next);
          setDelivery(false);
        }}
        idPrefix="inbox-preview"
        label={t("inbox.title")}
      />
      {state === "quiet" && (
        <InlineAlert
          tone="Info"
          title={t("settingsPreview.field.quiet")}
          body={t("dashboardPreview.quiet")}
        />
      )}
      {state === "offline" && <InlineAlert tone="Warning" title={t("home.offline.reconnecting")} />}
      <section
        id={`inbox-preview-panel-${tab}`}
        aria-labelledby={`inbox-preview-tab-${tab}`}
        role="tabpanel"
        className="dw-review-section"
        ref={panel}
      >
        {state === "empty" ? (
          <EmptyState
            icon="Bell"
            title={t(`inbox.empty.${tab}.title`)}
            body={t(`inbox.empty.${tab}.body`)}
          />
        ) : (
          <>
            {tab === "needsYou" && (
              <>
                <NotificationItem
                  severity="critical"
                  title={t("dashboardPreview.merge")}
                  body={t("dashboardPreview.mergeProof")}
                  timestamp="AJR-142"
                  actionLabel={t("common.open")}
                  onActionKeyDown={moveFocus}
                  onAction={() => {
                    navigateWithinWorkflow("approval");
                  }}
                />
                {state !== "offline" && <QuestionPreview onActionKeyDown={moveFocus} />}
              </>
            )}
            {tab === "updates" && (
              <>
                <NotificationItem
                  severity="update"
                  title={t("dashboardPreview.mergeReady")}
                  body={t("workPreview.pagination")}
                  timestamp="AJR-139"
                  actionLabel={t("dashboardPreview.delivery")}
                  onActionKeyDown={moveFocus}
                  onAction={() => {
                    setDelivery(!delivery);
                  }}
                />
                {delivery && (
                  <section
                    className="dw-review-card dw-review-fields dw-task-review"
                    aria-label={t("dashboardPreview.delivery")}
                  >
                    <div className="dw-review-actions dw-preview-split">
                      <strong>{t("dashboardPreview.delivery")}</strong>
                      <GlassIconButton
                        icon="Close"
                        label={t("common.close")}
                        onKeyDown={moveFocus}
                        onClick={() => {
                          setDelivery(false);
                        }}
                      />
                    </div>
                    <DeliveryRow
                      channel={t("settingsPreview.channel.inApp")}
                      timestamp="14:02"
                      statusLabel={t("inboxFrames.delivered")}
                      statusTone="success"
                    />
                    <DeliveryRow
                      channel={t("settingsPreview.channel.push")}
                      timestamp="14:02"
                      statusLabel={t("inboxFrames.delivered")}
                      statusTone="success"
                    />
                    <DeliveryRow
                      channel={t("settingsPreview.channel.telegram")}
                      timestamp="14:03"
                      statusLabel={t("inboxFrames.delivered")}
                      statusTone="success"
                    />
                    <DeliveryRow
                      channel={t("settingsPreview.channel.email")}
                      timestamp="14:02"
                      statusLabel={t("dashboardPreview.held")}
                      statusTone="warning"
                    />
                  </section>
                )}
                <CapsuleButton
                  variant="Glass"
                  onKeyDown={moveFocus}
                  onClick={() => {
                    setThread(!thread);
                  }}
                >
                  {t("inbox.thread.more", { count: 3, task: "AJR-139" })}
                </CapsuleButton>
                {thread && (
                  <PreviewRows
                    title={t("inbox.filter.updates")}
                    rows={[
                      { title: t("dashboardPreview.checks") },
                      { title: t("workPreview.pagination") },
                      { title: t("dashboardPreview.review") },
                    ]}
                  />
                )}
              </>
            )}
            {tab === "info" && (
              <NotificationItem
                severity="info"
                title={t("dashboardPreview.guidance")}
                body={t("dashboardPreview.quiet")}
                timestamp="14:02"
              />
            )}
          </>
        )}
      </section>
    </div>
  );

  return (
    <div className="dw-review-section">
      <div className={rail ? undefined : "dw-inbox-preview-backdrop"}>
        <HomePreview backdrop />
      </div>
      <div
        className="dw-assistant-example-dock dw-inbox-preview-dock"
        data-expanded={expanded || undefined}
        data-rail={rail || undefined}
      >
        {rail ? (
          <div className="dw-review-card dw-review-list dw-task-review">
            <GlassIconButton
              icon="Inbox"
              label={t("inboxFrames.open")}
              onClick={() => {
                setRail(false);
              }}
            />
            <GlassIconButton
              icon="Sparkle"
              label={t("assistant.title")}
              onClick={() => {
                navigateWithinWorkflow("assistant");
              }}
            />
          </div>
        ) : (
          <SidePanelShell
            activeTab="inbox"
            inboxLabel={t("inbox.title")}
            assistantLabel={t("assistant.title")}
            inboxCount={state === "empty" ? 0 : 2}
            onSelectTab={(next) => {
              if (next === "assistant") navigateWithinWorkflow("assistant");
            }}
            expanded={expanded}
            expandLabel={t(expanded ? "terminalPreview.dock" : "terminalPreview.expand")}
            onExpand={() => {
              setExpanded(!expanded);
            }}
            closeLabel={t("inboxFrames.collapse")}
            onClose={() => {
              setRail(true);
            }}
            keyboardHints={[
              { keys: ["J", "K"], label: t("palette.hintNavigate") },
              { keys: ["↵"], label: t("palette.hintSelect") },
            ]}
          >
            {scene}
          </SidePanelShell>
        )}
      </div>
    </div>
  );
}

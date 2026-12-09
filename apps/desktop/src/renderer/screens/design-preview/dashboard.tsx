import {
  AgentChip,
  CapsuleButton,
  ChatBubble,
  ChecklistItem,
  ChoiceCard,
  ChoiceCardGroup,
  Composer,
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
  SettingsGroup,
  SettingsRow,
  SetupProgress,
  SidePanelShell,
  SuggestionChip,
  Toggle,
  SideSheetShell,
  Tabs,
  Tag,
  TextField,
} from "@diwan/ui";
import { type KeyboardEvent, useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { useShell } from "../../shell/shell-context.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

const inboxTabs = ["needsYou", "updates", "info"] as const;
type InboxTab = (typeof inboxTabs)[number];
const inboxStates = ["ready", "quiet", "offline", "empty"] as const;
const homeStates = ["ready", "clear", "paused", "offline"] as const;
type InboxState = (typeof inboxStates)[number];
type HomeState = (typeof homeStates)[number];

function QuestionPreview({
  inline = false,
  onAnswered,
}: Readonly<{ inline?: boolean; onAnswered?: () => void }> = {}): React.JSX.Element {
  const { t } = useT();
  const [editing, setEditing] = useState(inline);
  const [draft, setDraft] = useState("");
  const [answer, setAnswer] = useState("");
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
          {...(answer === "" && !editing
            ? {
                actionLabel: t("dashboardPreview.answer"),
                onAction: () => {
                  setEditing(true);
                },
              }
            : {})}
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
            <CapsuleButton variant="Prominent" type="submit" disabled={!draft.trim()}>
              {t("dashboardPreview.sendAnswer")}
            </CapsuleButton>
            {!inline && (
              <CapsuleButton
                variant="Glass"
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
}: Readonly<{
  initial?: HomeState;
  started?: readonly { id: string; title: string }[];
  reviewResolved?: boolean;
  onReview?: () => void;
  onDeny?: () => void;
  backdrop?: boolean;
}> = {}): React.JSX.Element {
  const { t } = useT();
  const { ownerName } = useShell();
  const [state, setState] = useState<HomeState>(initial);
  const [confirm, setConfirm] = useState(false);
  const [retro, setRetro] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [muted, setMuted] = useState<readonly string[]>([]);
  const paused = state === "paused";
  const clear = state === "clear";
  const runCount = homeRuns.length + (started?.length ?? 0);
  const needsCount = clear ? 0 : Number(!reviewResolved) + Number(!answered) + 1;
  const openRun = () => {
    navigate({ page: "design", screen: "run" });
  };
  const deny =
    onDeny ??
    (() => {
      navigate({ page: "design", screen: "approval-deny" });
    });
  const review =
    onReview ??
    (() => {
      navigate({ page: "design", screen: "approval" });
    });

  return (
    <div className="dw-review-section dw-home-preview">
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
            <div className="dw-review-actions">
              <h2 className="dw-type-title-m dw-task-title">{t("home.needsYou")}</h2>
              {needsCount > 0 && (
                <Tag tone="warning" mono>
                  {String(needsCount)}
                </Tag>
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
                      navigate({ page: "design", screen: "board" });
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
                <QuestionPreview
                  inline
                  onAnswered={() => {
                    setAnswered(true);
                  }}
                />
                <button
                  type="button"
                  className="dw-review-card dw-home-attention dw-home-failed"
                  onClick={openRun}
                >
                  <span className="dw-home-attention__dot" aria-hidden="true" />
                  <bdi className="dw-type-caption dw-text-secondary">AJR-151</bdi>
                  <strong>{t("homeFrames.failedReceipt")}</strong>
                </button>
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
            {homeRuns.map((run) => {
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
          {!clear && (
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
        <aside className="dw-review-section dw-home-preview-aside">
          <section className="dw-review-fields">
            <h2 className="dw-type-title-m dw-task-title">{t("home.usageToday")}</h2>
            <button
              className="dw-review-card dw-home-provider"
              type="button"
              onClick={() => {
                navigate({ page: "design", screen: "usage" });
              }}
            >
              <AgentChip provider="Claude" agentName="Claude Max" role={t("installation.active")} />
              <Progress value={0.42} />
              <span className="dw-type-caption dw-text-secondary">
                {t("homeFrames.activeUsage")}
              </span>
            </button>
            <button
              className="dw-review-card dw-home-provider"
              type="button"
              onClick={() => {
                navigate({ page: "design", screen: "usage" });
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
                { id: "AJR-151", title: t("workPreview.receipt"), description: <bdi>AJR-151</bdi> },
                { id: "AJR-152", title: t("workPreview.report"), description: <bdi>AJR-152</bdi> },
                { id: "AJR-153", title: t("homeFrames.webhooks"), description: <bdi>AJR-153</bdi> },
              ]}
            />
          )}
        </aside>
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

  function moveFocus(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape" && delivery) {
      event.stopPropagation();
      setDelivery(false);
      return;
    }
    const key = event.key.toLowerCase();
    if (!["arrowdown", "arrowup", "j", "k"].includes(key)) return;
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLSelectElement
    )
      return;
    const buttons = [
      ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
        "section[role=tabpanel] button:not(:disabled)",
      ),
    ];
    if (buttons.length === 0) return;
    const current = buttons.findIndex((button) => button === event.target);
    const index =
      current === -1
        ? 0
        : (current + (key === "arrowdown" || key === "j" ? 1 : -1) + buttons.length) %
          buttons.length;
    event.preventDefault();
    buttons[index]?.focus();
  }

  const scene = (
    <div className="dw-review-section dw-inbox-preview-body" onKeyDown={moveFocus}>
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
                  onAction={() => {
                    navigate({ page: "design", screen: "approval" });
                  }}
                />
                {state !== "offline" && <QuestionPreview />}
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
                navigate({ page: "design", screen: "assistant" });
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
              if (next === "assistant") navigate({ page: "design", screen: "assistant" });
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

const setupSteps = ["devices", "machines", "accounts", "host", "project", "companion"] as const;
const setupProviders = ["github", "gitlab", "local"] as const;
type SetupStep = (typeof setupSteps)[number];
type SetupProvider = (typeof setupProviders)[number];

export function WorkspaceSetupPreview(): React.JSX.Element {
  const { t } = useT();
  const [step, setStep] = useState<SetupStep>("host");
  const [complete, setComplete] = useState<readonly SetupStep[]>([
    "devices",
    "machines",
    "accounts",
  ]);
  const [provider, setProvider] = useState<SetupProvider>("github");
  const [failure, setFailure] = useState(false);
  const [branch, setBranch] = useState("main");
  const [owner, setOwner] = useState("example");
  const [folder, setFolder] = useState("~/Projects");
  const [scan, setScan] = useState(false);
  const [visibility, setVisibility] = useState("private");
  const [token, setToken] = useState(false);
  const [machine, setMachine] = useState<"online" | "offline" | "expired">("online");
  const [adding, setAdding] = useState(false);
  const [assigned, setAssigned] = useState(true);
  const [credential, setCredential] = useState<"subscription" | "key">("subscription");
  const [providerReady, setProviderReady] = useState(false);
  const [assistant, setAssistant] = useState(false);
  const [chat, setChat] = useState("");
  const [assistantInput, setAssistantInput] = useState("");
  const [drafted, setDrafted] = useState(false);
  const [dashboard, setDashboard] = useState(false);

  function goNext(item: SetupStep): void {
    if (!complete.includes(item)) setComplete([...complete, item]);
    const next = setupSteps[setupSteps.indexOf(item) + 1];
    if (next !== undefined) setStep(next);
    else setDashboard(true);
  }

  function ask(text: string): void {
    setChat(text);
    setDrafted(true);
  }

  const newProject = () => {
    navigate({ page: "design", screen: "project-creation" });
  };
  const workspace = t("projectFrames.workspaceName");
  if (dashboard)
    return (
      <div className="dw-review-section">
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            setDashboard(false);
          }}
        >
          {t("dashboardPreview.setup")}
        </CapsuleButton>
        <HomePreview initial="clear" />
      </div>
    );

  const panels: Record<SetupStep, React.ReactNode> = {
    devices: (
      <div className="dw-review-section">
        <TextField
          label={t("wizard.code.folder")}
          value={folder}
          dir="ltr"
          onChange={(event) => {
            setFolder(event.target.value);
          }}
        />
        {scan ? (
          <InlineAlert tone="Info" title={t("dashboardPreview.setup.devicesSummary")} />
        ) : (
          <PreviewRows
            title={t("dashboardPreview.setup.devices")}
            rows={[
              { title: "Claude Code", description: t("setup.tool.signedIn") },
              { title: "Codex", description: t("setup.tool.signedIn") },
              { title: "Git", description: t("setup.tool.ready") },
            ]}
          />
        )}
        <div className="dw-review-actions">
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              setScan(!scan);
            }}
          >
            {t("workspaceFrames.scan")}
          </CapsuleButton>
          <CapsuleButton
            onClick={() => {
              goNext("devices");
            }}
          >
            {t("common.continue")}
          </CapsuleButton>
        </div>
      </div>
    ),
    machines: (
      <div className="dw-review-section">
        <SettingsGroup>
          <SettingsRow
            label={t("signIn.thisMac")}
            icon="Laptop"
            description={t(machine === "online" ? "runner.state.online" : "runner.state.offline")}
            control={
              <Toggle
                label={t("workspaceFrames.assign")}
                checked={assigned}
                onChange={setAssigned}
              />
            }
          />
        </SettingsGroup>
        <label>
          {t("languagesPreview.scenario")}{" "}
          <select
            value={machine}
            onChange={(event) => {
              setMachine(event.target.value as typeof machine);
            }}
          >
            <option value="online">{t("runner.state.online")}</option>
            <option value="offline">{t("runner.state.offline")}</option>
            <option value="expired">{t("workspaceFrames.expired")}</option>
          </select>
        </label>
        {machine === "offline" && (
          <InlineAlert
            tone="Warning"
            title={t("runner.state.offline")}
            body={t("setup.machines.offlineBody")}
          />
        )}
        {adding && (
          <div className="dw-review-card dw-review-section">
            <bdi className="dw-type-mono-s" dir="ltr">
              appnode runner enroll DIWAN-EXAMPLE
            </bdi>
            {machine === "expired" && (
              <InlineAlert
                tone="Warning"
                title={t("workspaceFrames.expired")}
                primary={{
                  label: t("workspaceFrames.renew"),
                  onClick: () => {
                    setMachine("online");
                  },
                }}
              />
            )}
          </div>
        )}
        <div className="dw-review-actions">
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              setAdding(!adding);
            }}
          >
            {t("setup.machines.add")}
          </CapsuleButton>
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              setAssistant(true);
            }}
          >
            {t("workspaceFrames.assistantReady")}
          </CapsuleButton>
          <CapsuleButton
            onClick={() => {
              goNext("machines");
            }}
          >
            {t("common.continue")}
          </CapsuleButton>
        </div>
      </div>
    ),
    accounts: (
      <div className="dw-review-section">
        <div className="dw-review-actions">
          <CapsuleButton
            variant={credential === "subscription" ? "Prominent" : "Glass"}
            onClick={() => {
              setCredential("subscription");
              setProviderReady(false);
            }}
          >
            {t("usage.billing.subscriptions")}
          </CapsuleButton>
          <CapsuleButton
            variant={credential === "key" ? "Prominent" : "Glass"}
            onClick={() => {
              setCredential("key");
              setProviderReady(false);
            }}
          >
            {t("setup.accounts.addKey")}
          </CapsuleButton>
        </div>
        <SettingsGroup>
          <SettingsRow
            label={t("management.provider")}
            icon="Agent"
            control={
              <select aria-label={t("management.provider")}>
                <option>Claude</option>
                <option>Codex</option>
              </select>
            }
          />
          <SettingsRow
            label={t("installation.machine")}
            icon="Laptop"
            description={t("signIn.thisMac")}
          />
        </SettingsGroup>
        {credential === "key" && (
          <TextField
            label={t("setup.accounts.addKey")}
            type="password"
            dir="ltr"
            readOnly
            value="DIWAN-EXAMPLE"
          />
        )}
        {providerReady && <InlineAlert tone="Info" title={t("management.accountConnected")} />}
        <div className="dw-review-actions">
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              setProviderReady(true);
            }}
          >
            {t("workspaceFrames.test")}
          </CapsuleButton>
          <CapsuleButton
            onClick={() => {
              goNext("accounts");
            }}
          >
            {t("common.save")}
          </CapsuleButton>
        </div>
      </div>
    ),
    host: (
      <div className="dw-review-section">
        <p>{t("dashboardPreview.hostLead")}</p>
        <ChoiceCardGroup>
          {setupProviders.map((id) => (
            <ChoiceCard
              key={id}
              name="host-provider-example"
              value={id}
              checked={provider === id}
              icon={id === "local" ? "Folder" : "Globe"}
              title={t(`dashboardPreview.provider.${id}`)}
              description={t(`workspaceFrames.host.${id}`)}
              onChange={() => {
                setProvider(id);
                setFailure(false);
              }}
            />
          ))}
        </ChoiceCardGroup>
        {failure && (
          <InlineAlert
            tone="Warning"
            title={t("dashboardPreview.hostError")}
            body={t("dashboardPreview.hostErrorBody")}
          />
        )}
        {provider !== "local" && (
          <div className="dw-review-fields">
            <TextField
              label={t("wizard.code.owner")}
              value={owner}
              onChange={(event) => {
                setOwner(event.target.value);
              }}
              dir="ltr"
            />
            <TextField
              label={t("dashboardPreview.defaultBranch")}
              value={branch}
              onChange={(event) => {
                setBranch(event.target.value);
              }}
              dir="ltr"
            />
            <label>
              {t("wizard.code.visibility")}{" "}
              <select
                value={visibility}
                onChange={(event) => {
                  setVisibility(event.target.value);
                }}
              >
                <option value="private">{t("wizard.visibility.private")}</option>
                <option value="public">{t("wizard.visibility.public")}</option>
              </select>
            </label>
            {token && (
              <TextField
                label={t("workspaceFrames.hostToken")}
                dir="ltr"
                type="password"
                value="DIWAN-EXAMPLE"
                readOnly
              />
            )}
          </div>
        )}
        <div className="dw-review-actions">
          <CapsuleButton
            onClick={() => {
              setFailure(false);
              goNext("host");
            }}
          >
            {t(failure ? "management.retry" : "common.continue")}
          </CapsuleButton>
          {provider !== "local" && (
            <>
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setToken(!token);
                }}
              >
                {t("workspaceFrames.hostToken")}
              </CapsuleButton>
              {!failure && (
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setFailure(true);
                  }}
                >
                  {t("dashboardPreview.hostFailure")}
                </CapsuleButton>
              )}
            </>
          )}
        </div>
      </div>
    ),
    project: (
      <div className="dw-review-actions">
        <CapsuleButton onClick={newProject}>{t("wizard.createAction")}</CapsuleButton>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            navigate({ page: "design", screen: "project-import" });
          }}
        >
          {t("wizard.mode.importTitle")}
        </CapsuleButton>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            setAssistant(true);
            ask(t("workspaceFrames.assistantPrompt", { template: "Next.js" }));
          }}
        >
          {t("assistant.ask")}
        </CapsuleButton>
      </div>
    ),
    companion: (
      <CapsuleButton
        variant="Glass"
        onClick={() => {
          goNext("companion");
        }}
      >
        {t("setup.showDashboard")}
      </CapsuleButton>
    ),
  };

  return (
    <section className="dw-review-section">
      <PreviewHeading title={t("dashboardPreview.setup")}>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            setDashboard(true);
          }}
        >
          {t("setup.showDashboard")}
        </CapsuleButton>
      </PreviewHeading>
      <SetupProgress
        title={t("setup.title", { workspace })}
        completed={complete.length}
        total={setupSteps.length}
        meta={t("setup.progress", {
          completed: complete.length,
          total: setupSteps.length,
          minutes: setupSteps.length - complete.length,
        })}
      />
      {setupSteps.map((item, index) => {
        const locked = item === "project" && !complete.includes("host");
        return (
          <ChecklistItem
            key={item}
            step={index + 1}
            title={t(`dashboardPreview.setup.${item}`)}
            state={
              locked
                ? "locked"
                : step === item
                  ? "active"
                  : complete.includes(item)
                    ? "done"
                    : "pending"
            }
            expanded={step === item && !locked}
            onToggle={() => {
              setStep(item);
            }}
            {...(locked
              ? { why: { label: t("setup.why"), reason: t("workspaceFrames.needHost") } }
              : {})}
          >
            {panels[item]}
          </ChecklistItem>
        );
      })}
      {assistant && (
        <div className="dw-assistant-example-dock">
          <SidePanelShell
            activeTab="assistant"
            onSelectTab={(tab) => {
              if (tab === "inbox") navigate({ page: "design", screen: "inbox" });
            }}
            inboxLabel={t("inbox.title")}
            assistantLabel={t("assistant.title")}
            closeLabel={t("common.close")}
            onClose={() => {
              setAssistant(false);
            }}
            footer={
              <Composer
                value={assistantInput}
                onChange={setAssistantInput}
                onSubmit={(text) => {
                  ask(text);
                  setAssistantInput("");
                }}
                label={t("assistant.title")}
                placeholder={t("assistant.placeholder")}
                sendLabel={t("assistant.send")}
              />
            }
          >
            <div className="dw-review-section">
              <ChatBubble sender="assistant">{t("workspaceFrames.assistantReady")}</ChatBubble>
              {drafted ? (
                <>
                  <ChatBubble sender="owner">{chat}</ChatBubble>
                  <ChatBubble sender="assistant">
                    {t("workspaceFrames.assistantDraft", { template: "Next.js" })}
                  </ChatBubble>
                  <CapsuleButton onClick={newProject}>{t("projectFrames.openDraft")}</CapsuleButton>
                </>
              ) : (
                <SuggestionChip
                  label={t("workspaceFrames.assistantPrompt", { template: "Next.js" })}
                  onClick={() => {
                    ask(t("workspaceFrames.assistantPrompt", { template: "Next.js" }));
                  }}
                />
              )}
            </div>
          </SidePanelShell>
        </div>
      )}
    </section>
  );
}

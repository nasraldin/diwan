import type { Run } from "@diwan/contracts";
import {
  Banner,
  CapsuleButton,
  ChatBubble,
  ComposerWithControls,
  Divider,
  EmptyState,
  GlassIconButton,
  NotificationItem,
  SidePanelShell,
  SideWorkspaceFrame,
  Tabs,
  ToolTile,
  type WorkspaceTabItem,
} from "@diwan/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { api, useConnection, useRunEvents } from "../api.js";
import { displayText } from "../agent-text.js";
import { characterNameKey } from "../assistant-character.js";
import { CharacterMark } from "../character-mark.js";
import { useT } from "../i18n.js";
import { agentOf, badgeOf, formatTime, isLive } from "../present.js";
import { navigate } from "../route.js";
import { TerminalView } from "../terminal-view.js";
import { useOptionalUiPrefs, useUiPrefs } from "../ui-prefs.js";
import { formatCost } from "../usage-present.js";
import { type SideWorkspaceTabData, useShell } from "./shell-context.js";

interface AssistantMessage {
  readonly id: string;
  readonly sender: "user" | "assistant";
  readonly text: string;
  readonly actions?: readonly { label: string; onClick: () => void }[];
}

/** Side panel docking S06 (Inbox / Notifications) and S16 (Diwan Assistant). */
export function DockedSidePanel({
  query,
  setQuery,
}: Readonly<{ query: string; setQuery: (query: string) => void }>): React.JSX.Element | null {
  const { t, intl } = useT();
  const connection = useConnection();
  const uiPrefs = useOptionalUiPrefs();
  const assistantName = t(characterNameKey(uiPrefs?.prefs.character ?? "robot"));
  const {
    sidePanel,
    setSidePanel,
    sidePanelExpanded,
    setSidePanelExpanded,
    runs,
    recentRuns,
    runners,
    accounts,
    workspaces,
    needsYouRuns,
  } = useShell();

  const [inboxFilter, setInboxFilter] = useState<"needsYou" | "updates" | "info">("needsYou");
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [messages, setMessages] = useState<AssistantMessage[]>([]);

  const notifications = useMemo(() => {
    const combined = [
      ...(runs ?? []),
      ...recentRuns.filter((r) => !(runs ?? []).some((a) => a.id === r.id)),
    ];
    return combined
      .filter(
        (r) =>
          r.state === "waiting" ||
          r.state === "failed" ||
          r.state === "rate_limited" ||
          r.state === "succeeded" ||
          r.state === "handed_off",
      )
      .map((run) => {
        const agent = agentOf(run.adapter);
        const isNeeds =
          run.state === "waiting" || run.state === "failed" || run.state === "rate_limited";
        let severity: "critical" | "needs-you" | "update" | "info" = "update";
        if (run.state === "failed") severity = "critical";
        else if (isNeeds) severity = "needs-you";
        const timestamp = run.endedAt ?? run.startedAt;
        return {
          id: run.id,
          run,
          severity,
          isNeeds,
          title: run.title || displayText(run.branch),
          body: `${run.taskKey} · ${t(badgeOf(run.state).key)} · ${agent.name}`,
          timestamp,
          read: !isNeeds || readIds.has(run.id),
        };
      })
      .sort((left, right) => (right.timestamp ?? "").localeCompare(left.timestamp ?? ""));
  }, [runs, recentRuns, readIds, t]);

  const attention = notifications.filter((notification) => notification.isNeeds);
  const updates = notifications.filter((notification) => !notification.isNeeds);
  const visible = { needsYou: attention, updates, info: [] }[inboxFilter];
  const threads = new Map<string, (typeof visible)[number][]>();
  for (const notification of visible) {
    const key =
      inboxFilter === "updates"
        ? (notification.run.workItemId ?? notification.run.taskKey)
        : notification.id;
    const thread = threads.get(key) ?? [];
    thread.push(notification);
    threads.set(key, thread);
  }

  function renderNotification(item: (typeof visible)[number]): React.JSX.Element {
    function openRun(): void {
      setReadIds((current) => new Set(current).add(item.id));
      navigate({ page: "run", runId: item.run.id });
      setSidePanel(null);
    }
    return (
      <NotificationItem
        key={item.id}
        severity={item.severity}
        read={item.read}
        title={item.title}
        body={item.body}
        timestamp={item.timestamp === null ? "—" : formatTime(item.timestamp, intl)}
        actionLabel={t("common.open")}
        onSelect={openRun}
        onAction={openRun}
      />
    );
  }

  const answerLocally = useCallback(
    async (promptText: string) => {
      const trimmed = promptText.trim();
      if (trimmed === "") return;
      const userMsg: AssistantMessage = {
        id: `u-${String(Date.now())}`,
        sender: "user",
        text: trimmed,
      };
      const lower = trimmed.toLowerCase();
      let replyText = "";
      const actions: { label: string; onClick: () => void }[] = [];

      if (
        lower.includes("spend") ||
        lower.includes("usage") ||
        lower.includes("cost") ||
        trimmed.includes("تكلف")
      ) {
        try {
          const usage = await api.getUsage();
          const totalUsd = (usage.totals.exactCostUsd + usage.totals.estimatedCostUsd).toFixed(2);
          replyText = t("assistant.local.usageReply", {
            cost: `$${totalUsd}`,
            accounts: usage.accounts.length,
          });
          actions.push({
            label: t("nav.usage"),
            onClick: () => {
              navigate({ page: "usage" });
            },
          });
        } catch {
          replyText = t("assistant.local.unavailable");
        }
      } else if (
        lower.includes("machine") ||
        lower.includes("runner") ||
        trimmed.includes("جهاز")
      ) {
        const online = runners.filter((r) => r.state === "online");
        replyText = t("assistant.local.machinesReply", {
          online: online.length,
          total: runners.length,
          names: online.map((r) => r.name).join(", ") || "—",
        });
        actions.push({
          label: t("nav.agents"),
          onClick: () => {
            navigate({ page: "agents" });
          },
        });
      } else if (
        lower.includes("need") ||
        lower.includes("block") ||
        lower.includes("today") ||
        trimmed.includes("اليوم")
      ) {
        const active = runs ?? [];
        const live = active.filter(isLive);
        replyText = t("assistant.local.summaryReply", {
          needsYou: needsYouRuns.length,
          running: live.length,
          workspaces: workspaces.length,
          accounts: accounts.length,
        });
        const firstNeed = needsYouRuns[0];
        if (firstNeed !== undefined) {
          actions.push({
            label: firstNeed.title,
            onClick: () => {
              navigate({ page: "run", runId: firstNeed.id });
            },
          });
        }
      } else {
        replyText = t("assistant.local.noInference", {
          running: (runs ?? []).filter(isLive).length,
          online: runners.filter((r) => r.state === "online").length,
        });
      }

      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `a-${String(Date.now() + 1)}`,
          sender: "assistant",
          text: replyText,
          ...(actions.length > 0 ? { actions } : {}),
        },
      ]);
    },
    [runs, runners, accounts, workspaces, needsYouRuns, t],
  );

  if (sidePanel === null) return null;

  return (
    <SidePanelShell
      activeTab={sidePanel}
      onSelectTab={(tab) => {
        setSidePanel(tab);
      }}
      inboxLabel={t("inbox.title")}
      inboxCount={needsYouRuns.length}
      assistantLabel={t("assistant.title")}
      expanded={sidePanelExpanded}
      onExpand={() => {
        setSidePanelExpanded(!sidePanelExpanded);
      }}
      expandLabel={t(sidePanelExpanded ? "sideWorkspace.collapse" : "sideWorkspace.expand")}
      {...(sidePanel === "inbox"
        ? {
            onOpenWindow: () => {
              setSidePanel(null);
              navigate({ page: "workflow", screen: "inbox" });
            },
            openWindowLabel: t("desktopWorkflow.openInbox"),
          }
        : {})}
      onClose={() => {
        setSidePanel(null);
      }}
      closeLabel={t("common.close")}
      keyboardHints={[
        { keys: ["⌘", "J"], label: t("shortcuts.askAssistant") },
        { keys: ["Esc"], label: t("common.close") },
      ]}
      header={
        sidePanel === "inbox" ? (
          <div className="dw-side-panel-head-controls">
            <Tabs
              idPrefix="inbox"
              label={t("inbox.title")}
              selected={inboxFilter}
              onSelect={setInboxFilter}
              items={[
                {
                  id: "needsYou",
                  label: t("inbox.filter.needsYou"),
                  count: String(attention.length),
                },
                { id: "updates", label: t("inbox.filter.updates"), count: String(updates.length) },
                { id: "info", label: t("inbox.filter.info") },
              ]}
            />
            {notifications.some((item) => !item.read) && (
              <GlassIconButton
                icon="Check"
                label={t("inbox.markAllRead")}
                title={t("inbox.markAllRead")}
                onClick={() => {
                  setReadIds(new Set(notifications.map((n) => n.id)));
                }}
              />
            )}
          </div>
        ) : (
          <div className="dw-assistant-head">
            <CharacterMark id={uiPrefs?.prefs.character ?? "robot"} />
            <div className="dw-assistant-head__meta">
              <p className="dw-type-body-s-strong">{assistantName}</p>
              <p className="dw-type-caption dw-text-tertiary">{t("assistant.localMode")}</p>
            </div>
            <GlassIconButton
              icon="External"
              size="SM"
              label={t("desktopWorkflow.openAssistant")}
              onClick={() => {
                setSidePanel(null);
                navigate({ page: "workflow", screen: "assistant" });
              }}
            />
          </div>
        )
      }
      footer={
        sidePanel === "assistant" ? (
          <ComposerWithControls
            value={query}
            onChange={setQuery}
            onSubmit={() => {
              setQuery("");
              void answerLocally(query);
            }}
            label={t("assistant.title")}
            placeholder={t("assistant.placeholder")}
            sendLabel={t("assistant.send")}
            controls={
              <CapsuleButton
                variant="Plain"
                size="MD"
                icon="Retry"
                onClick={() => {
                  setMessages([]);
                }}
                disabled={messages.length === 0}
              >
                {t("assistant.clear")}
              </CapsuleButton>
            }
          />
        ) : undefined
      }
    >
      {sidePanel === "inbox" ? (
        <div
          className="dw-inbox-list"
          role="tabpanel"
          id={`inbox-panel-${inboxFilter}`}
          aria-labelledby={`inbox-tab-${inboxFilter}`}
        >
          {!connection.connected && (
            <Banner
              tone="Offline"
              title={
                connection.lastSynced === null
                  ? t("home.offline.reconnecting")
                  : t("home.offline.title", {
                      time: formatTime(connection.lastSynced.toISOString(), intl),
                    })
              }
            />
          )}
          {threads.size === 0 ? (
            <EmptyState
              icon="Inbox"
              title={t(`inbox.empty.${inboxFilter}.title`)}
              body={t(`inbox.empty.${inboxFilter}.body`)}
            />
          ) : (
            [...threads.entries()].map(([key, thread]) => {
              const [latest, ...earlier] = thread;
              if (latest === undefined) return null;
              return (
                <div className="dw-inbox-thread" key={key}>
                  {renderNotification(latest)}
                  {earlier.length > 0 && (
                    <details>
                      <summary className="dw-type-body-s dw-text-accent">
                        {t("inbox.thread.more", {
                          count: earlier.length,
                          task: latest.run.taskKey,
                        })}
                      </summary>
                      {earlier.map(renderNotification)}
                    </details>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="dw-assistant-thread">
          {messages.length === 0 ? (
            <div className="dw-assistant-empty">
              <p className="dw-type-body-m dw-text-secondary">{t("assistant.greeting")}</p>
              <div className="dw-assistant-suggestions">
                {[
                  t("assistant.suggestion.needs"),
                  t("assistant.suggestion.spend"),
                  t("assistant.suggestion.machines"),
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="dw-suggestion-chip"
                    onClick={() => void answerLocally(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="dw-assistant-messages">
              {messages.map((msg) => (
                <div key={msg.id} className="dw-assistant-msg">
                  <ChatBubble
                    sender={msg.sender === "user" ? "owner" : "assistant"}
                    senderLabel={msg.sender === "user" ? t("assistant.you") : assistantName}
                  >
                    <p className="dw-type-body-s">{msg.text}</p>
                  </ChatBubble>
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="dw-assistant-msg__actions">
                      {msg.actions.map((act) => (
                        <CapsuleButton
                          key={act.label}
                          variant="Glass"
                          size="MD"
                          onClick={act.onClick}
                        >
                          {act.label}
                        </CapsuleButton>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </SidePanelShell>
  );
}

/** Terminal live viewer scoped inside a side workspace tab. */
function SideWorkspaceTerminal({ runId }: Readonly<{ runId: string }>): React.JSX.Element {
  const { t } = useT();
  const { prefs } = useUiPrefs();
  const { runs } = useShell();
  const events = useRunEvents(runId);
  const run = runs?.find((r) => r.id === runId);

  return (
    <div className="dw-side-ws-terminal">
      <TerminalView
        events={events}
        live={run ? isLive(run) : false}
        status={
          run ? `${run.adapter} · ${displayText(run.branch)}` : t("run.terminal.liveFallback")
        }
        fontSize={prefs.terminalFontSize}
      />
    </div>
  );
}

function TerminalTabContent({
  runId,
  runs,
  selectRun,
}: Readonly<{
  runId: string | undefined;
  runs: readonly Run[];
  selectRun: (run: Run) => void;
}>): React.JSX.Element {
  const { t } = useT();
  if (runId !== undefined) return <SideWorkspaceTerminal runId={runId} />;
  if (runs.length === 0) {
    return (
      <EmptyState
        icon="Terminal"
        title={t("sideWorkspace.noActiveRunTerminal.title")}
        body={t("sideWorkspace.noActiveRunTerminal.body")}
      />
    );
  }

  return (
    <div className="dw-side-ws-picker">
      <p className="dw-type-body-s-strong">{t("sideWorkspace.pickRunTerminal")}</p>
      {runs.map((run) => (
        <CapsuleButton
          key={run.id}
          variant="Glass"
          size="MD"
          onClick={() => {
            selectRun(run);
          }}
        >
          {run.title || displayText(run.branch)}
        </CapsuleButton>
      ))}
    </div>
  );
}

/** Dockable Side Workspace frame (S25): New tab picker, live Run Terminal, Changes overview. */
export function DockedSideWorkspace(): React.JSX.Element | null {
  const { t } = useT();
  const {
    sideWorkspaceOpen,
    setSideWorkspaceOpen,
    sideWorkspaceDock,
    setSideWorkspaceDock,
    runs,
    workspaces,
  } = useShell();

  const [tabs, setTabs] = useState<SideWorkspaceTabData[]>([
    { id: "new-1", kind: "new", label: "New tab" },
  ]);
  const [activeId, setActiveId] = useState("new-1");

  // Keep activeId valid if tabs change
  useEffect(() => {
    if (!tabs.some((tab) => tab.id === activeId) && tabs[0]) {
      setActiveId(tabs[0].id);
    }
  }, [tabs, activeId]);

  const addTab = (kind: SideWorkspaceTabData["kind"], label: string, runId?: string) => {
    const id = `${kind}-${String(Date.now())}`;
    const entry: SideWorkspaceTabData = {
      id,
      kind,
      label,
      ...(runId !== undefined ? { runId } : {}),
    };
    setTabs((prev) => [...prev, entry]);
    setActiveId(id);
  };

  const replaceActiveWith = (kind: SideWorkspaceTabData["kind"], label: string, runId?: string) => {
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === activeId
          ? { id: tab.id, kind, label, ...(runId !== undefined ? { runId } : {}) }
          : tab,
      ),
    );
  };

  if (!sideWorkspaceOpen) return null;

  const uiTabs: WorkspaceTabItem[] = tabs.map((tab) => {
    let icon: WorkspaceTabItem["icon"] = "Plus";
    if (tab.kind === "terminal") icon = "Terminal";
    else if (tab.kind === "files") icon = "File Code";
    else if (tab.kind === "browser") icon = "Globe";
    return {
      id: tab.id,
      icon,
      label: tab.kind === "new" ? t("sideWorkspace.newTab") : tab.label,
    };
  });

  const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const activeRuns = runs ?? [];
  const firstRun = activeRuns[0];

  const frame = (
    <SideWorkspaceFrame
      tabs={uiTabs}
      activeTabId={activeId}
      onSelectTab={setActiveId}
      onCloseTab={(id) => {
        setTabs((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== id) : prev));
      }}
      onNewTab={() => {
        addTab("new", t("sideWorkspace.newTab"));
      }}
      newTabLabel={t("sideWorkspace.newTab")}
      dock={sideWorkspaceDock}
      onToggleDock={() => {
        setSideWorkspaceDock(sideWorkspaceDock === "bottom" ? "side" : "bottom");
      }}
      dockLabel={t(
        sideWorkspaceDock === "bottom" ? "sideWorkspace.dockSide" : "sideWorkspace.dockBottom",
      )}
      onToggleExpand={() => {
        setSideWorkspaceDock(sideWorkspaceDock === "full" ? "side" : "full");
      }}
      expandLabel={t(
        sideWorkspaceDock === "full" ? "sideWorkspace.collapse" : "sideWorkspace.expand",
      )}
      onClose={() => {
        setSideWorkspaceOpen(false);
      }}
      closeLabel={t("common.close")}
    >
      {activeTab?.kind === "new" && (
        <div className="dw-side-ws-home">
          <div className="dw-side-ws-home__tiles">
            <ToolTile
              icon="Terminal"
              label={t("sideWorkspace.tool.terminal")}
              description={t("sideWorkspace.tool.terminalDesc")}
              onClick={() => {
                if (firstRun) {
                  replaceActiveWith(
                    "terminal",
                    firstRun.title || displayText(firstRun.branch),
                    firstRun.id,
                  );
                } else {
                  replaceActiveWith("terminal", t("sideWorkspace.tool.terminal"));
                }
              }}
            />
            <ToolTile
              icon="File Code"
              label={t("sideWorkspace.tool.changes")}
              description={t("sideWorkspace.tool.changesDesc")}
              onClick={() => {
                replaceActiveWith("files", t("sideWorkspace.tool.changes"));
              }}
            />
            <ToolTile
              icon="Globe"
              label={t("sideWorkspace.tool.preview")}
              description={t("sideWorkspace.tool.previewDesc")}
              onClick={() => {
                replaceActiveWith("browser", t("sideWorkspace.tool.preview"));
              }}
            />
          </div>
          {workspaces.length > 0 && (
            <div className="dw-side-ws-home__meta">
              <Divider />
              <p className="dw-type-caption dw-text-tertiary">
                {t("sideWorkspace.workspacesCount", { count: workspaces.length })}
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab?.kind === "terminal" && (
        <div className="dw-side-ws-panel">
          <TerminalTabContent
            runId={activeTab.runId}
            runs={activeRuns}
            selectRun={(run) => {
              replaceActiveWith("terminal", run.title || displayText(run.branch), run.id);
            }}
          />
        </div>
      )}

      {activeTab?.kind === "files" && (
        <div className="dw-side-ws-panel">
          {activeRuns.length === 0 ? (
            <EmptyState
              icon="File Code"
              title={t("sideWorkspace.noChanges.title")}
              body={t("sideWorkspace.noChanges.body")}
            />
          ) : (
            <div className="dw-side-ws-runs">
              {activeRuns.map((run) => {
                const cost = formatCost(run.usage);
                return (
                  <button
                    key={run.id}
                    type="button"
                    className="dw-side-ws-run-row"
                    onClick={() => {
                      navigate({ page: "run", runId: run.id });
                    }}
                  >
                    <div className="dw-side-ws-run-row__info">
                      <span className="dw-type-body-s-strong">{run.title}</span>
                      <span className="dw-type-mono-s dw-ltr dw-text-tertiary">
                        {displayText(run.branch)} · {run.folder}
                      </span>
                    </div>
                    {cost && <span className="dw-type-mono-s dw-ltr">{cost}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab?.kind === "browser" && (
        <div className="dw-side-ws-panel">
          <EmptyState
            icon="Globe"
            title={t("sideWorkspace.previewUnavailable.title")}
            body={t("sideWorkspace.previewUnavailable.body")}
          />
        </div>
      )}
    </SideWorkspaceFrame>
  );
  return (
    <div className="dw-app__dock-workspace" data-dock={sideWorkspaceDock}>
      {frame}
    </div>
  );
}

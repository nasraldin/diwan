import {
  AnsweredBy,
  CapsuleButton,
  ChatBubble,
  ComposerWithControls,
  ConfirmationCard,
  ContextBar,
  ControlPill,
  GlassIconButton,
  ModalShell,
  EmptyState,
  InlineAlert,
  SidePanelShell,
  SideWorkspaceFrame,
  type SideWorkspaceDock,
  type WorkspaceTabItem,
  SourceChip,
  SuggestionChip,
  Terminal,
  TextArea,
  TextField,
  ToolTile,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { HomePreview } from "./dashboard.js";
import { PreviewHeading } from "./lifecycle.js";
import { BoardPreview, RunPreview } from "./work.js";

const assistantModes = [
  "answer",
  "review",
  "offline",
  "fallback",
  "basic",
  "setup",
  "project",
  "task",
  "voiceUnavailable",
] as const;
const composerOptions = {
  model: ["automatic", "codex", "claude"],
  scope: ["workspace", "project", "task"],
  effort: ["fast", "balanced", "deep"],
  machine: ["thisMac", "otherMac"],
} as const;

type AssistantMode = (typeof assistantModes)[number];
type ComposerOption = keyof typeof composerOptions;
type ComposerChoice = (typeof composerOptions)[ComposerOption][number];

export function AssistantPreview({
  initialDraft = "",
}: Readonly<{ initialDraft?: string }> = {}): React.JSX.Element {
  const { t } = useT();
  const [mode, setMode] = useState<AssistantMode>("answer");
  const [choices, setChoices] = useState<Record<ComposerOption, ComposerChoice>>({
    model: "automatic",
    scope: "project",
    effort: "balanced",
    machine: "thisMac",
  });
  const [option, setOption] = useState<ComposerOption>();
  const [value, setValue] = useState(initialDraft);
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState<"idle" | "thinking" | "done">("idle");
  const [decision, setDecision] = useState<"accepted" | "dismissed">();
  const [attached, setAttached] = useState<string[]>([]);
  const [add, setAdd] = useState(false);
  const [commands, setCommands] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(true);
  const [policy, setPolicy] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [listening, setListening] = useState(false);

  function reset(): void {
    setValue("");
    setQuestion("");
    setReply("idle");
    setDecision(undefined);
    setAttached([]);
    setAdd(false);
    setCommands(false);
    setListening(false);
  }

  return (
    <div className="dw-review-section">
      {!open && (
        <PreviewHeading title={t("assistant.title")}>
          <CapsuleButton
            onClick={() => {
              setOpen(true);
            }}
          >
            {t("assistant.ask")}
          </CapsuleButton>
        </PreviewHeading>
      )}
      <HomePreview initial="clear" />
      {open && (
        <div className="dw-assistant-example-dock" data-expanded={expanded || undefined}>
          <SidePanelShell
            activeTab="assistant"
            onSelectTab={(tab) => {
              if (tab === "inbox") navigate({ page: "design", screen: "inbox" });
            }}
            inboxLabel={t("inbox.title")}
            assistantLabel={t("assistant.title")}
            expanded={expanded}
            expandLabel={t(expanded ? "terminalPreview.dock" : "terminalPreview.expand")}
            onExpand={() => {
              setExpanded(!expanded);
            }}
            closeLabel={t("common.close")}
            onClose={() => {
              setOpen(false);
            }}
          >
            <div className="dw-review-section dw-assistant-example-head">
              <div className="dw-review-actions">
                <label>
                  {t("languagesPreview.scenario")}{" "}
                  <select
                    value={mode}
                    onChange={(event) => {
                      setMode(event.target.value as AssistantMode);
                      reset();
                    }}
                  >
                    {assistantModes.map((item) => (
                      <option key={item} value={item}>
                        {t(`assistantPreview.mode.${item}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <CapsuleButton variant="Glass" onClick={reset}>
                  {t("assistant.clear")}
                </CapsuleButton>
              </div>
              {mode === "offline" && (
                <InlineAlert tone="Warning" title={t("assistantPreview.offline")} />
              )}
              {mode === "basic" && (
                <InlineAlert
                  tone="Info"
                  title={t("assistantFrames.basic")}
                  body={t("assistantFrames.basicBody")}
                />
              )}
              {mode === "fallback" && (
                <InlineAlert tone="Handoff" title={t("assistantFrames.switched")} />
              )}
              {mode === "setup" && (
                <InlineAlert
                  tone="Info"
                  title={t("assistantFrames.setup")}
                  primary={{
                    label: t("dashboardPreview.setup"),
                    onClick: () => {
                      navigate({ page: "design", screen: "workspace-setup" });
                    },
                  }}
                />
              )}
              {mode === "task" && (
                <SourceChip
                  kind="task"
                  label="AJR-142"
                  onClick={() => {
                    navigate({ page: "design", screen: "task" });
                  }}
                />
              )}
            </div>
            <div className="dw-review-section dw-preview-conversation" aria-live="polite">
              {reply === "idle" && (
                <>
                  <ChatBubble sender="assistant" senderLabel={t("assistant.title")}>
                    {t("assistant.greeting")}
                  </ChatBubble>
                  <div className="dw-review-actions">
                    {(["needs", "machines", "spend"] as const).map((key) => (
                      <SuggestionChip
                        key={key}
                        label={t(`assistant.suggestion.${key}`)}
                        onClick={() => {
                          setValue(t(`assistant.suggestion.${key}`));
                        }}
                      />
                    ))}
                  </div>
                </>
              )}
              {question && (
                <ChatBubble sender="owner" senderLabel={t("assistant.you")}>
                  {question}
                </ChatBubble>
              )}
              {reply === "thinking" && (
                <ChatBubble sender="assistant" senderLabel={t("assistant.title")}>
                  {t(
                    choices.effort === "deep"
                      ? "assistantFrames.deepThinking"
                      : "assistantPreview.thinking",
                  )}
                  <CapsuleButton
                    variant="Plain"
                    onClick={() => {
                      setReply("done");
                    }}
                  >
                    {t("assistantPreview.showReply")}
                  </CapsuleButton>
                </ChatBubble>
              )}
              {reply === "done" && (
                <>
                  <ChatBubble sender="assistant" senderLabel={t("assistant.title")}>
                    {t(
                      mode === "project"
                        ? "assistantFrames.projectDraft"
                        : mode === "setup"
                          ? "assistantFrames.setupReply"
                          : mode === "task"
                            ? "taskFrames.bannerBody.approval"
                            : "assistantPreview.reply",
                    )}
                    <div className="dw-review-actions">
                      <SourceChip
                        kind="task"
                        label="AJR-147"
                        onClick={() => {
                          navigate({ page: "design", screen: "task" });
                        }}
                      />
                      <SourceChip
                        kind="run"
                        label="RUN-132"
                        onClick={() => {
                          navigate({ page: "design", screen: "run" });
                        }}
                      />
                    </div>
                    <AnsweredBy
                      label={t(
                        `assistantPreview.choice.${mode === "fallback" ? "codex" : choices.model}`,
                      )}
                      {...(mode === "fallback"
                        ? { fallbackFrom: t("assistantPreview.fallback") }
                        : {})}
                    />
                  </ChatBubble>
                  {mode === "project" && (
                    <CapsuleButton
                      onClick={() => {
                        navigate({ page: "design", screen: "project-creation" });
                      }}
                    >
                      {t("assistantFrames.openDraft")}
                    </CapsuleButton>
                  )}
                  {mode === "review" &&
                    (decision === undefined ? (
                      <ConfirmationCard
                        title={t("assistantPreview.confirmTitle")}
                        description={t("assistantPreview.confirmBody")}
                        confirmLabel={t("designPreview.plan")}
                        cancelLabel={t("common.cancel")}
                        onConfirm={() => {
                          setDecision("accepted");
                        }}
                        onCancel={() => {
                          setDecision("dismissed");
                        }}
                      />
                    ) : (
                      <InlineAlert tone="Info" title={t(`assistantPreview.${decision}`)} />
                    ))}
                </>
              )}
            </div>

            {attached.length > 0 && (
              <div className="dw-review-actions">
                {attached.map((name) => (
                  <span className="dw-review-actions" key={name}>
                    <bdi className="dw-mono">{name}</bdi>
                    <GlassIconButton
                      icon="Close"
                      label={t("common.close")}
                      onClick={() => {
                        setAttached(attached.filter((item) => item !== name));
                      }}
                    />
                  </span>
                ))}
              </div>
            )}
            {add && (
              <div
                className="dw-review-card dw-review-fields dw-task-review"
                role="group"
                aria-label={t("assistantPreview.attach")}
              >
                {(["refund-rules.md", "checkout-flow.png"] as const).map((name) => (
                  <CapsuleButton
                    key={name}
                    disabled={attached.includes(name)}
                    variant="Plain"
                    onClick={() => {
                      setAttached([...attached, name]);
                      setAdd(false);
                    }}
                  >
                    <bdi>{name}</bdi>
                  </CapsuleButton>
                ))}
                <CapsuleButton
                  variant="Plain"
                  onClick={() => {
                    setAdd(false);
                    navigate({ page: "design", screen: "settings" });
                  }}
                >
                  {t("assistantFrames.connections")}
                </CapsuleButton>
              </div>
            )}
            {commands && (
              <div
                className="dw-review-card dw-review-fields dw-task-review"
                role="group"
                aria-label={t("assistantFrames.commands")}
              >
                {(["project", "task", "review"] as const).map((id) => (
                  <CapsuleButton
                    key={id}
                    variant="Plain"
                    onClick={() => {
                      setMode(id);
                      setValue(t(`assistantFrames.command.${id}`));
                      setCommands(false);
                    }}
                  >
                    {t(`assistantFrames.command.${id}`)}
                  </CapsuleButton>
                ))}
              </div>
            )}
            {mode === "voiceUnavailable" && (
              <InlineAlert tone="Info" title={t("assistantFrames.voiceUnavailable")} />
            )}
            {listening && <InlineAlert tone="Info" title={t("assistantPreview.listening")} />}
            <ComposerWithControls
              value={value}
              onChange={(next) => {
                setValue(next);
                setCommands(next.startsWith("/"));
              }}
              onSubmit={(message) => {
                setCommands(false);
                setQuestion(message);
                setValue("");
                setDecision(undefined);
                setReply("thinking");
              }}
              placeholder={t("assistant.placeholder")}
              label={t("assistant.title")}
              sendLabel={t("assistant.send")}
              stopLabel={t("assistantPreview.stop")}
              answering={reply === "thinking"}
              onStop={() => {
                setReply("idle");
              }}
              attachLabel={t("assistantPreview.attach")}
              onAttach={() => {
                setAdd(!add);
              }}
              micLabel={t("assistantPreview.voice")}
              onMic={() => {
                setListening(!listening);
              }}
              voiceState={
                mode === "voiceUnavailable" ? "unavailable" : listening ? "listening" : "idle"
              }
              disabled={mode === "offline"}
              controls={
                <div className="dw-review-actions">
                  <ControlPill
                    label={t("assistantFrames.autonomy")}
                    active={policy}
                    onClick={() => {
                      setPolicy(!policy);
                    }}
                  />
                  <ControlPill
                    label={t("assistantFrames.commands")}
                    active={commands}
                    onClick={() => {
                      setCommands(!commands);
                    }}
                  />
                  {(Object.keys(composerOptions) as ComposerOption[]).map((key) => (
                    <ControlPill
                      key={key}
                      label={t(`assistantPreview.choice.${choices[key]}`)}
                      active={option === key}
                      onClick={() => {
                        setOption(option === key ? undefined : key);
                      }}
                    />
                  ))}
                </div>
              }
              contextRow={<ContextBar summary={t("assistantPreview.context")} percent={42} />}
            />
            {policy && (
              <InlineAlert
                tone="Info"
                title={t("assistantFrames.autonomy")}
                body={t("assistantFrames.autonomyBody")}
              />
            )}
            {option !== undefined && (
              <div
                className="dw-review-actions"
                aria-label={t(`assistantPreview.control.${option}`)}
              >
                {composerOptions[option].map((choice) => (
                  <CapsuleButton
                    key={choice}
                    variant={choices[option] === choice ? "Prominent" : "Glass"}
                    onClick={() => {
                      setChoices({ ...choices, [option]: choice });
                      setOption(undefined);
                    }}
                  >
                    {t(`assistantPreview.choice.${choice}`)}
                  </CapsuleButton>
                ))}
                {option === "model" && (
                  <CapsuleButton
                    variant="Plain"
                    aria-pressed={pinned}
                    onClick={() => {
                      setPinned(!pinned);
                    }}
                  >
                    {t(pinned ? "assistantFrames.unpin" : "assistantFrames.pin")}
                  </CapsuleButton>
                )}
              </div>
            )}
            {pinned && (
              <InlineAlert
                tone="Info"
                title={t("assistantFrames.pinned")}
                body={t("assistantFrames.modelLimit")}
              />
            )}
          </SidePanelShell>
        </div>
      )}
    </div>
  );
}

const terminalModes = ["live", "starting", "disconnected", "ended", "refused", "hidden"] as const;
type TerminalMode = (typeof terminalModes)[number];
const sideTools = [
  { id: "terminal", icon: "Terminal", key: "terminalPreview.title" },
  { id: "task", icon: "Board", key: "workPreview.taskDetails" },
  { id: "library", icon: "File Code", key: "nav.library" },
] as const;

export function TerminalPreview(): React.JSX.Element {
  const { t } = useT();
  const [mode, setMode] = useState<TerminalMode>("live");
  const [notice, setNotice] = useState<"paste" | "link" | "directions">();
  const [dock, setDock] = useState<SideWorkspaceDock>("side");
  const [width, setWidth] = useState(430);
  const [height, setHeight] = useState(390);
  const [fromRun, setFromRun] = useState(false);
  const [create, setCreate] = useState(false);
  const [scope, setScope] = useState("workspace");
  const [tabs, setTabs] = useState<readonly WorkspaceTabItem[]>([
    { id: "terminal-1", icon: "Terminal", label: t("terminalPreview.title") },
  ]);
  const [active, setActive] = useState("terminal-1");
  const [sequence, setSequence] = useState(2);
  const [draft, setDraft] = useState("");
  const [lines, setLines] = useState<Record<string, readonly string[]>>({});
  const status = t(`terminalPreview.mode.${mode}`);
  const transcript = lines[active] ?? ["$ git status --short", " M docs/refund-rules.md"];

  function addTerminal(label: string): void {
    const id = `terminal-${String(sequence)}`;
    setSequence(sequence + 1);
    setTabs([...tabs, { id, icon: "Terminal", label }]);
    setActive(id);
    setCreate(false);
    setMode("starting");
  }

  function append(value: string): void {
    const text = value.trim();
    if (text === "") return;
    setLines({
      ...lines,
      [active]: [...transcript, ...text.split(/\r?\n/).map((line) => `$ ${line}`)],
    });
    setDraft("");
  }

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("terminalPreview.title")} body={t("terminalPreview.body")}>
        <label className="dw-select-field">
          <span>{t("languagesPreview.scenario")}</span>
          <select
            value={mode}
            onChange={(event) => {
              const next = terminalModes.find((value) => value === event.currentTarget.value);
              if (next !== undefined) setMode(next);
            }}
          >
            {terminalModes.map((item) => (
              <option key={item} value={item}>
                {t(`terminalPreview.mode.${item}`)}
              </option>
            ))}
          </select>
        </label>
        <CapsuleButton
          variant="Glass"
          aria-pressed={fromRun}
          onClick={() => {
            setFromRun(!fromRun);
            setDock(fromRun ? "side" : "bottom");
          }}
        >
          {t(fromRun ? "nav.board" : "workPreview.runTitle")}
        </CapsuleButton>
        {dock !== "full" && mode !== "hidden" && (
          <label className="dw-select-field">
            <span>{t("terminalFrames.resize")}</span>
            <input
              type="range"
              min={280}
              max={dock === "side" ? 680 : 570}
              value={dock === "side" ? width : height}
              onChange={(event) => {
                const next = Number(event.currentTarget.value);
                if (dock === "side") setWidth(next);
                else setHeight(next);
              }}
            />
          </label>
        )}
      </PreviewHeading>
      <div
        className="dw-terminal-preview-layout"
        data-dock={mode === "hidden" ? "hidden" : dock}
        style={
          {
            "--terminal-width": `${String(width)}px`,
            "--terminal-height": `${String(height)}px`,
          } as React.CSSProperties
        }
      >
        {dock !== "full" && (
          <div className="dw-terminal-preview-backdrop">
            {fromRun ? <RunPreview /> : <BoardPreview />}
          </div>
        )}
        {mode === "hidden" ? (
          <EmptyState
            icon="Terminal"
            title={status}
            body={t("terminalPreview.reopenBody")}
            action={
              <CapsuleButton
                onClick={() => {
                  setMode("live");
                }}
              >
                {t("common.open")}
              </CapsuleButton>
            }
          />
        ) : (
          <SideWorkspaceFrame
            tabs={tabs}
            activeTabId={active}
            onSelectTab={(id) => {
              setActive(id);
              setCreate(false);
            }}
            onCloseTab={(id) => {
              const remaining = tabs.filter((tab) => tab.id !== id);
              setTabs(remaining);
              if (id === active && remaining[0] !== undefined) setActive(remaining[0].id);
            }}
            onNewTab={() => {
              setCreate(!create);
            }}
            newTabLabel={t("terminalFrames.newTab")}
            dock={dock}
            onToggleDock={() => {
              setDock(dock === "side" ? "bottom" : "side");
            }}
            dockLabel={t("terminalFrames.switchDock")}
            onToggleExpand={() => {
              setDock(dock === "full" ? (fromRun ? "bottom" : "side") : "full");
            }}
            expandLabel={t(dock === "full" ? "terminalPreview.dock" : "terminalPreview.expand")}
          >
            <div className="dw-review-section dw-terminal-preview-body">
              {create ? (
                <>
                  <label className="dw-select-field">
                    <span>{t("usageFrames.scope")}</span>
                    <select
                      value={scope}
                      onChange={(event) => {
                        setScope(event.currentTarget.value);
                      }}
                    >
                      {["workspace", "project", "task"].map((id) => (
                        <option key={id} value={id}>
                          {t(`assistantPreview.choice.${id}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="dw-review-actions">
                    {sideTools.map(({ id, icon, key }) => (
                      <ToolTile
                        key={id}
                        icon={icon}
                        label={t(key)}
                        onClick={() => {
                          if (id === "terminal") addTerminal(t(`assistantPreview.choice.${scope}`));
                          else navigate({ page: "design", screen: id });
                        }}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <>
                  {mode !== "live" && (
                    <InlineAlert
                      tone={mode === "refused" ? "Warning" : "Info"}
                      title={status}
                      body={t(`terminalFrames.state.${mode}`)}
                      {...(mode === "refused"
                        ? {}
                        : {
                            primary: {
                              label: t("controlPlane.action.retry"),
                              onClick: () => {
                                setMode("live");
                              },
                            },
                          })}
                    />
                  )}
                  <Terminal state={mode === "live" ? "Live" : "Read-only"} status={status}>
                    <pre>{transcript.join("\n")}</pre>
                  </Terminal>
                  {mode === "live" && (
                    <form
                      className="dw-review-fields"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (/\p{Bidi_Control}/u.test(draft)) setNotice("directions");
                        else append(draft);
                      }}
                    >
                      <TextField
                        label={t("terminalPreview.input")}
                        value={draft}
                        onChange={(event) => {
                          setDraft(event.currentTarget.value);
                        }}
                        dir="ltr"
                      />
                      <div className="dw-review-actions">
                        <CapsuleButton type="submit" disabled={draft.trim() === ""}>
                          {t("terminalPreview.append")}
                        </CapsuleButton>
                        <CapsuleButton
                          variant="Glass"
                          onClick={() => {
                            setDraft("git status --short\ngit diff --stat");
                            setNotice("paste");
                          }}
                        >
                          {t("terminalPreview.paste")}
                        </CapsuleButton>
                        <CapsuleButton
                          variant="Glass"
                          onClick={() => {
                            setNotice("link");
                          }}
                        >
                          {t("terminalPreview.link")}
                        </CapsuleButton>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          </SideWorkspaceFrame>
        )}
      </div>
      {notice !== undefined && (
        <ModalShell
          open
          size="520"
          title={t(
            notice === "directions"
              ? "terminalFrames.directions"
              : `terminalPreview.${notice}Title`,
          )}
          closeLabel={t("common.close")}
          onOpenChange={(open) => {
            if (!open) setNotice(undefined);
          }}
          secondaryAction={{
            label: t("common.cancel"),
            onClick: () => {
              setDraft("");
              setNotice(undefined);
            },
          }}
          primaryAction={{
            label: t(
              notice === "directions"
                ? "terminalFrames.removeDirections"
                : notice === "paste"
                  ? "terminalPreview.paste"
                  : "common.done",
            ),
            onClick: () => {
              if (notice === "paste") append(draft);
              if (notice === "directions") setDraft(draft.replace(/\p{Bidi_Control}/gu, ""));
              setNotice(undefined);
            },
          }}
        >
          <div className="dw-review-section">
            <p>
              {t(
                notice === "directions"
                  ? "terminalFrames.directionsBody"
                  : `terminalPreview.${notice}Body`,
              )}
            </p>
            {notice === "paste" && (
              <TextArea
                label={t("terminalPreview.input")}
                value={draft}
                readOnly
                rows={3}
                dir="ltr"
              />
            )}
            {notice === "link" && <bdi>https://docs.example.test/booking</bdi>}
          </div>
        </ModalShell>
      )}
    </div>
  );
}

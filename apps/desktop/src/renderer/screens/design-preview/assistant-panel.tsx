import {
  AnsweredBy,
  AssistantHeader,
  CapsuleButton,
  ChatBubble,
  Composer,
  ComposerWithControls,
  ConfirmationCard,
  ControlPill,
  GlassIconButton,
  Icon,
  InlineAlert,
  Progress,
  SidePanelShell,
  Skeleton,
  SourceChip,
  SuggestionChip,
} from "@diwan/ui";
import { type ReactNode, useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { useShell } from "../../shell/shell-context.js";
import { HomePreview, QuestionPreview } from "./dashboard.js";
import { PreviewHeading } from "./lifecycle.js";

const examples = [
  "answer",
  "review",
  "deep",
  "fallback",
  "setup",
  "task",
  "project",
  "voiceUnavailable",
  "connections",
  "basic",
  "offline",
] as const;
type Example = (typeof examples)[number];

const responseKeys: Partial<Record<Example, string>> = {
  review: "assistantScenes.pauseReply",
  task: "assistantScenes.taskReply",
  setup: "assistantFrames.setupReply",
  project: "assistantFrames.projectDraft",
  fallback: "assistantScenes.fallbackReply",
};
const exampleLabels: Partial<Record<Example, string>> = {
  deep: "assistantFrames.deepThinking",
  connections: "assistantFrames.connections",
};
type Picker =
  "model" | "effort" | "scope" | "machine" | "policy" | "add" | "limits" | "connections";
const models = ["automatic", "opus", "sonnet", "codex"] as const;
const efforts = ["low", "medium", "high", "max"] as const;
const scopes = ["ajrly", "auvra", "work", "folder"] as const;
const machines = ["automatic", "thisMac", "otherMac", "managed"] as const;
const attachments = ["refund.spec.ts", "failure.png", "AJR-142"] as const;
const connections = [
  { id: "github", name: "GitHub", status: "connected" },
  { id: "database", name: "database", status: "connected" },
  { id: "figma", name: "Figma", status: "signIn" },
  { id: "issues", name: "issues", status: "failed" },
] as const;

const sampleArgs: Readonly<Partial<Record<string, Record<string, string>>>> = {
  "scope.ajrly": { project: "\u2066Ajrly\u2069" },
  "scope.auvra": { project: "\u2066Auvra\u2069" },
  "question.deep": { provider: "\u2066Claude\u2069" },
  "question.setup": { provider: "\u2066Gemini\u2069" },
  "suggestion.plan": { project: "\u2066Ajrly\u2069" },
};

function openExample(screen: string): void {
  navigateWithinWorkflow(screen);
}

function AssistantMenu({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>): React.JSX.Element {
  return (
    <fieldset
      className="dw-assistant-preview-menu dw-review-card dw-review-list"
      aria-label={title}
    >
      {children}
    </fieldset>
  );
}

function MenuChoice({
  label,
  detail,
  selected,
  disabled,
  onClick,
}: Readonly<{
  label: string;
  detail?: string | undefined;
  selected?: boolean;
  disabled?: boolean;
  onClick: () => void;
}>): React.JSX.Element {
  return (
    <button
      className="dw-assistant-menu-choice"
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={selected}
    >
      <span>
        {selected && <Icon name="Check" size={13} />}
        {label}
      </span>
      {detail && <small>{detail}</small>}
    </button>
  );
}

function AssistantTranscript({
  reply,
  question,
  depth,
  example,
  full,
  approval,
  refs,
  confirmation,
  providerLabel,
  onSuggest,
  onShowReply,
}: Readonly<{
  reply: "idle" | "thinking" | "done";
  question: string;
  depth: "quick" | "deep";
  example: Example;
  full: boolean;
  approval: ReactNode;
  refs: ReactNode;
  confirmation: ReactNode;
  providerLabel: string;
  onSuggest: (id: string) => void;
  onShowReply: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  const label = (key: string) => t(`assistantScenes.${key}`, sampleArgs[key]);
  return (
    <div className="dw-review-fields dw-assistant-transcript" aria-live="polite">
      {reply === "idle" && (
        <>
          <p>{label("greeting")}</p>
          <div className="dw-assistant-suggestions">
            {["needs", "summary", "spend", "plan"].map((id) => (
              <SuggestionChip
                key={id}
                label={label(`suggestion.${id}`)}
                onClick={() => {
                  onSuggest(id);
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
        <div className="dw-review-fields">
          <ChatBubble sender="assistant" senderLabel={t("assistant.title")}>
            {depth === "deep" ? label("deepThinking") : t("assistantPreview.thinking")}
          </ChatBubble>
          <Skeleton shape="row" className="dw-assistant-thinking-skeleton" />
          <CapsuleButton variant="Plain" onClick={onShowReply}>
            {t("assistantPreview.showReply")}
          </CapsuleButton>
        </div>
      )}
      {reply === "done" && (
        <>
          {example === "fallback" && (
            <InlineAlert tone="Handoff" title={t("assistantFrames.switched")} />
          )}
          <ChatBubble sender="assistant" senderLabel={t("assistant.title")}>
            {t(responseKeys[example] ?? "assistantScenes.attentionReply")}
          </ChatBubble>
          {(example === "answer" || (full && example === "review")) && (
            <>
              {approval}
              {refs}
            </>
          )}
          {example === "review" && confirmation}
          {example === "task" && (
            <>
              <QuestionPreview inline />
              {refs}
            </>
          )}
          {example === "fallback" && refs}
          {example === "setup" && (
            <div className="dw-review-fields">
              <CapsuleButton
                variant="Prominent"
                icon="Sparkle"
                onClick={() => {
                  openExample("workspace-account");
                }}
              >
                {label("fill")}
              </CapsuleButton>
              <p className="dw-type-caption dw-text-secondary">{label("keyHint")}</p>
            </div>
          )}
          {example === "project" && (
            <CapsuleButton
              onClick={() => {
                openExample("project-creation");
              }}
            >
              {t("assistantFrames.openDraft")}
            </CapsuleButton>
          )}
          <AnsweredBy label={providerLabel} />
        </>
      )}
      {full && example === "answer" && reply === "done" && (
        <>
          <ChatBubble sender="owner" senderLabel={t("assistant.you")}>
            {label("question.review")}
          </ChatBubble>
          <ChatBubble sender="assistant" senderLabel={t("assistant.title")}>
            {label("pauseReply")}
          </ChatBubble>
          {confirmation}
        </>
      )}
    </div>
  );
}

function AssistantLayout({
  open,
  full,
  paused,
  example,
  depth,
  providerLabel,
  transcript,
  footer,
  onDock,
  onExpand,
  onClose,
  onModeChange,
}: Readonly<{
  open: boolean;
  full: boolean;
  paused: boolean;
  example: Example;
  depth: "quick" | "deep";
  providerLabel: string;
  transcript: ReactNode;
  footer: ReactNode;
  onDock: () => void;
  onExpand: () => void;
  onClose: () => void;
  onModeChange: (mode: "quick" | "deep") => void;
}>): React.JSX.Element {
  const { t } = useT();
  const homeState = paused ? "paused" : "ready";
  return (
    <div className="dw-assistant-preview-layout" data-panel={(open && !full) || undefined}>
      {full ? (
        <div className="dw-review-section dw-assistant-full">
          <PreviewHeading title={t("assistant.title")}>
            <CapsuleButton variant="Plain" onClick={onDock}>
              {t("terminalPreview.dock")}
            </CapsuleButton>
          </PreviewHeading>
          {transcript}
          {footer}
        </div>
      ) : (
        <>
          <HomePreview key={homeState} initial={homeState} backdrop compact={open} />
          {open && (
            <SidePanelShell
              className="dw-assistant-preview-panel"
              activeTab="assistant"
              onSelectTab={(tab) => {
                if (tab === "inbox") openExample("inbox");
              }}
              inboxLabel={t("inbox.title")}
              inboxCount={5}
              assistantLabel={t("assistant.title")}
              onExpand={onExpand}
              expandLabel={t("terminalPreview.expand")}
              onClose={onClose}
              closeLabel={t("common.close")}
              header={
                <AssistantHeader
                  title={t("assistantScenes.persona")}
                  mode={example === "basic" ? "basic" : depth}
                  providerLabel={providerLabel}
                  modeLabels={{
                    quick: t("assistantScenes.quick"),
                    deep: t("assistantPreview.choice.deep"),
                    basic: t("assistantFrames.basic"),
                  }}
                  onModeChange={onModeChange}
                />
              }
              footer={footer}
            >
              {example === "offline" && (
                <InlineAlert tone="Warning" title={t("assistantPreview.offline")} />
              )}
              {example === "basic" && (
                <InlineAlert
                  tone="Info"
                  title={t("assistantFrames.basic")}
                  body={t("assistantFrames.basicBody")}
                />
              )}
              {transcript}
            </SidePanelShell>
          )}
        </>
      )}
    </div>
  );
}

export function AssistantPreview({
  initialDraft = "",
}: Readonly<{ initialDraft?: string }> = {}): React.JSX.Element {
  const { t } = useT();
  const { showToast } = useShell();
  const [example, setExample] = useState<Example>("answer");
  const [model, setModel] = useState<(typeof models)[number]>("automatic");
  const [effort, setEffort] = useState<(typeof efforts)[number]>("high");
  const [depth, setDepth] = useState<"quick" | "deep">("quick");
  const [scope, setScope] = useState<(typeof scopes)[number]>("ajrly");
  const [folder, setFolder] = useState<string>();
  const [machine, setMachine] = useState<(typeof machines)[number]>("thisMac");
  const [picker, setPicker] = useState<Picker>();
  const [value, setValue] = useState(initialDraft);
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState<"idle" | "thinking" | "done">("idle");
  const [decision, setDecision] = useState<"accepted" | "dismissed">();
  const [attachmentNames, setAttachmentNames] = useState<readonly string[]>([]);
  const [connectionIds, setConnectionIds] = useState<readonly string[]>(["github"]);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [commands, setCommands] = useState(false);
  const [full, setFull] = useState(false);
  const [open, setOpen] = useState(true);
  const [rich, setRich] = useState(initialDraft !== "");
  const [listening, setListening] = useState(false);
  const isPinned = model !== "automatic";
  const label = (key: string) => t(`assistantScenes.${key}`, sampleArgs[key]);
  const modelNames = {
    automatic: t("assistantPreview.choice.automatic"),
    opus: "Opus",
    sonnet: "Sonnet",
    codex: "Codex",
  };
  const chosenProvider = isPinned ? modelNames[model] : "Claude";
  const providerLabel = example === "fallback" ? "Codex" : chosenProvider;
  const regularVoiceState = listening ? "listening" : "idle";
  const voiceState = example === "voiceUnavailable" ? "unavailable" : regularVoiceState;
  const nextPicker = (next: Picker) => {
    setRich(true);
    setPicker(picker === next ? undefined : next);
    setConnectionsOpen(false);
  };

  function clear(): void {
    setValue("");
    setQuestion("");
    setReply("idle");
    setDecision(undefined);
    setAttachmentNames([]);
    setPicker(undefined);
    setCommands(false);
    setListening(false);
  }

  function startExample(next: Example): void {
    clear();
    setExample(next);
    setDepth(next === "deep" ? "deep" : "quick");
    if (next === "voiceUnavailable" || next === "connections") {
      setRich(true);
      if (next === "connections") setPicker("connections");
      return;
    }
    if (next === "answer" || next === "offline" || next === "basic") return;
    setQuestion(label(`question.${next}`));
    setReply(next === "deep" ? "thinking" : "done");
  }

  function send(message: string): void {
    setQuestion(message);
    setValue("");
    setReply("thinking");
    setDecision(undefined);
    setPicker(undefined);
    setCommands(false);
    setListening(false);
  }

  function attach(name: string): void {
    if (!attachmentNames.includes(name)) setAttachmentNames([...attachmentNames, name]);
    setPicker(undefined);
    setConnectionsOpen(false);
  }

  const machineNames = {
    automatic: modelNames.automatic,
    thisMac: t("signIn.thisMac"),
    otherMac: "Mac mini",
    managed: label("managed"),
  };
  const online = t("runner.state.online");
  const machineDetails = {
    automatic: label("appChooses"),
    thisMac: online,
    otherMac: online,
    managed: label("unavailable"),
  };
  const modelDetails = {
    automatic: label("automaticModelLead"),
    opus: "Claude Max",
    sonnet: "Claude Max",
    codex: label("cooldown"),
  };
  const moreEffort = label("effortLead");
  const effortDetails = {
    low: undefined,
    medium: label("default"),
    high: moreEffort,
    max: moreEffort,
  };
  const scopeDetails = {
    ajrly: label("scope.project"),
    auvra: undefined,
    work: label("scope.all"),
    folder: undefined,
  };
  const scopeName =
    scope === "folder" ? (folder ?? label("scope.folder")) : label(`scope.${scope}`);
  const connectionMenu = (
    <AssistantMenu title={t("assistantFrames.connections")}>
      {connections.map(({ id, name, status }) => (
        <MenuChoice
          key={id}
          label={id === "database" || id === "issues" ? label(name) : name}
          detail={label(`connection.${status}`)}
          selected={connectionIds.includes(id)}
          disabled={status !== "connected"}
          onClick={() => {
            setConnectionIds(
              connectionIds.includes(id)
                ? connectionIds.filter((item) => item !== id)
                : [...connectionIds, id],
            );
          }}
        />
      ))}
      <CapsuleButton
        variant="Plain"
        onClick={() => {
          openExample("settings");
        }}
      >
        {label("manageConnections")}
      </CapsuleButton>
      <p className="dw-type-caption dw-text-secondary">{label("conversationOnly")}</p>
    </AssistantMenu>
  );
  const menus: Record<Picker, ReactNode> = {
    model: (
      <AssistantMenu title={t("assistantPreview.control.model")}>
        {models.map((id) => (
          <MenuChoice
            key={id}
            label={modelNames[id]}
            detail={modelDetails[id]}
            selected={model === id}
            disabled={id === "codex"}
            onClick={() => {
              setModel(id);
              setPicker(id === "automatic" ? undefined : "limits");
            }}
          />
        ))}
      </AssistantMenu>
    ),
    effort: (
      <AssistantMenu title={t("assistantPreview.control.effort")}>
        {efforts.map((id) => (
          <MenuChoice
            key={id}
            label={label(`effort.${id}`)}
            selected={effort === id}
            detail={effortDetails[id]}
            onClick={() => {
              setEffort(id);
              setPicker(undefined);
            }}
          />
        ))}
      </AssistantMenu>
    ),
    scope: (
      <AssistantMenu title={t("assistantPreview.control.scope")}>
        {scopes.map((id) => (
          <MenuChoice
            key={id}
            label={label(`scope.${id}`)}
            selected={scope === id}
            detail={scopeDetails[id]}
            onClick={() => {
              if (id !== "folder") setScope(id);
              else {
                void desktop.dialog.chooseFolder().then(
                  (path) => {
                    if (path !== null) {
                      setFolder(path);
                      setScope("folder");
                    }
                  },
                  () => {
                    showToast(t("wizard.code.pickerError"));
                  },
                );
              }
              setPicker(undefined);
            }}
          />
        ))}
      </AssistantMenu>
    ),
    machine: (
      <AssistantMenu title={t("assistantPreview.control.machine")}>
        {machines.map((id) => (
          <MenuChoice
            key={id}
            label={machineNames[id]}
            selected={machine === id}
            detail={machineDetails[id]}
            disabled={id === "managed"}
            onClick={() => {
              setMachine(id);
              setPicker(undefined);
            }}
          />
        ))}
      </AssistantMenu>
    ),
    policy: (
      <AssistantMenu title={t("assistantFrames.autonomy")}>
        <strong>{t("preset.balanced")}</strong>
        <p>{t("assistantFrames.autonomyBody")}</p>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            openExample("settings");
          }}
        >
          {label("openPolicy")}
        </CapsuleButton>
      </AssistantMenu>
    ),
    limits: (
      <AssistantMenu title={label("contextLimit")}>
        <strong>
          {modelNames[model]} · {model === "codex" ? "ChatGPT Pro" : "Claude Max"}
        </strong>
        <Progress value={0.42} />
        <span className="dw-type-caption dw-text-secondary">{t("assistantFrames.modelLimit")}</span>
      </AssistantMenu>
    ),
    connections: connectionMenu,
    add: (
      <>
        <AssistantMenu title={t("assistantPreview.attach")}>
          <MenuChoice
            label={label("attachFile")}
            onClick={() => {
              attach(attachments[0]);
            }}
          />
          <MenuChoice
            label={label("attachTask")}
            onClick={() => {
              attach(attachments[2]);
            }}
          />
          <MenuChoice
            label={label("screenshot")}
            onClick={() => {
              attach(attachments[1]);
            }}
          />
          <MenuChoice
            label={t("assistantFrames.connections")}
            selected={connectionsOpen}
            detail={t("assistantScenes.connectionCount", { count: connectionIds.length })}
            onClick={() => {
              setConnectionsOpen(!connectionsOpen);
            }}
          />
        </AssistantMenu>
        {connectionsOpen && <div className="dw-assistant-connection-menu">{connectionMenu}</div>}
      </>
    ),
  };

  const refs = (
    <div className="dw-review-actions">
      <SourceChip
        kind="task"
        label="AJR-142"
        onClick={() => {
          openExample("task");
        }}
      />
      {example !== "task" && (
        <>
          <SourceChip
            kind="run"
            label="run 7f3c"
            onClick={() => {
              openExample("run");
            }}
          />
          <SourceChip
            kind="task"
            label={t("home.usageToday")}
            onClick={() => {
              openExample("usage");
            }}
          />
        </>
      )}
    </div>
  );
  const approval = (
    <div className="dw-review-card dw-home-attention dw-home-approval">
      <span className="dw-home-attention__icon">
        <Icon name="Shield" size={18} />
      </span>
      <strong className="dw-home-attention__text">{t("dashboardPreview.merge")}</strong>
      <CapsuleButton
        variant="Glass"
        onClick={() => {
          openExample("approval-deny");
        }}
      >
        {t("approvalPreview.deny")}
      </CapsuleButton>
      <CapsuleButton
        variant="Prominent"
        onClick={() => {
          openExample("approval");
        }}
      >
        {t("approvalPreview.approve")}
      </CapsuleButton>
    </div>
  );
  const confirmation =
    decision === undefined ? (
      <ConfirmationCard
        title={label("pauseTitle")}
        description={label("pausePolicy")}
        confirmLabel={label("pauseButton")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => {
          setDecision("accepted");
          showToast(t("home.paused.title"));
        }}
        onCancel={() => {
          setDecision("dismissed");
        }}
      />
    ) : (
      <InlineAlert
        tone="Info"
        title={t(decision === "accepted" ? "home.paused.title" : "assistantPreview.dismissed")}
      />
    );
  const transcript = (
    <AssistantTranscript
      reply={reply}
      question={question}
      depth={depth}
      example={example}
      full={full}
      approval={approval}
      refs={refs}
      confirmation={confirmation}
      providerLabel={providerLabel}
      onSuggest={(id) => {
        setValue(label(`suggestion.${id}`));
        if (id === "plan") setExample("project");
      }}
      onShowReply={() => {
        setReply("done");
      }}
    />
  );
  const footer = (
    <div className="dw-assistant-preview-footer">
      {attachmentNames.length > 0 && (
        <>
          <div className="dw-review-actions">
            {attachmentNames.map((name) => (
              <span className="dw-assistant-attachment" key={name}>
                <bdi className="dw-type-mono-s">{name}</bdi>
                <GlassIconButton
                  icon="Close"
                  size="SM"
                  label={label("removeAttachment")}
                  onClick={() => {
                    setAttachmentNames(attachmentNames.filter((item) => item !== name));
                  }}
                />
              </span>
            ))}
          </div>
          <p className="dw-type-caption dw-text-secondary">{label("attachmentLead")}</p>
        </>
      )}
      {picker !== undefined && <div className="dw-assistant-menu-anchor">{menus[picker]}</div>}
      {commands && (
        <AssistantMenu title={t("assistantFrames.commands")}>
          {(["project", "task", "review"] as const).map((id) => (
            <MenuChoice
              key={id}
              label={t(`assistantFrames.command.${id}`)}
              onClick={() => {
                setExample(id);
                setValue(t(`assistantFrames.command.${id}`));
                setCommands(false);
              }}
            />
          ))}
        </AssistantMenu>
      )}
      {(listening || example === "voiceUnavailable") && (
        <p className="dw-type-caption dw-text-secondary">
          {example === "voiceUnavailable"
            ? t("assistantFrames.voiceUnavailable")
            : label("listenLocal")}
        </p>
      )}
      {rich ? (
        <ComposerWithControls
          value={value}
          onChange={(next) => {
            setValue(next);
            setCommands(next.startsWith("/"));
          }}
          onSubmit={send}
          label={t("assistant.title")}
          placeholder={t(listening ? "assistantPreview.listening" : "assistant.placeholder")}
          sendLabel={t("assistant.send")}
          stopLabel={t("assistantPreview.stop")}
          answering={reply === "thinking"}
          onStop={() => {
            setReply("idle");
            setQuestion("");
          }}
          attachLabel={t("assistantPreview.attach")}
          onAttach={() => {
            nextPicker("add");
          }}
          micLabel={t("assistantPreview.voice")}
          onMic={() => {
            if (example !== "voiceUnavailable") setListening(!listening);
          }}
          voiceState={voiceState}
          disabled={example === "offline"}
          controls={
            <div className="dw-review-actions">
              <ControlPill
                label={modelNames[model]}
                onClick={() => {
                  nextPicker("model");
                }}
                active={picker === "model"}
              />
              {isPinned && (
                <ControlPill
                  label={label(`effort.${effort}`)}
                  onClick={() => {
                    nextPicker("effort");
                  }}
                  active={picker === "effort"}
                />
              )}
              <ControlPill
                label="42%"
                chevron={false}
                onClick={() => {
                  nextPicker("limits");
                }}
              />
            </div>
          }
        />
      ) : (
        <Composer
          value={value}
          onChange={setValue}
          onSubmit={send}
          label={t("assistant.title")}
          placeholder={t("assistant.placeholder")}
          sendLabel={t("assistant.send")}
          attachLabel={t("assistantPreview.attach")}
          onAttach={() => {
            nextPicker("add");
          }}
          disabled={example === "offline"}
          micLabel={t("assistantPreview.voice")}
          onMic={() => {
            setListening(true);
            setRich(true);
          }}
        />
      )}
      {rich && (
        <div className="dw-review-actions">
          <ControlPill
            label={scopeName}
            onClick={() => {
              nextPicker("scope");
            }}
            active={picker === "scope"}
          />
          <ControlPill
            label={machineNames[machine]}
            onClick={() => {
              nextPicker("machine");
            }}
            active={picker === "machine"}
          />
          <ControlPill
            label={t("preset.balanced")}
            icon="Shield"
            chevron={false}
            onClick={() => {
              nextPicker("policy");
            }}
            active={picker === "policy"}
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="dw-review-section dw-assistant-preview">
      <AssistantLayout
        open={open}
        full={full}
        paused={decision === "accepted"}
        example={example}
        depth={depth}
        providerLabel={providerLabel}
        transcript={transcript}
        footer={footer}
        onDock={() => {
          setFull(false);
        }}
        onExpand={() => {
          setFull(true);
        }}
        onClose={() => {
          setOpen(false);
        }}
        onModeChange={setDepth}
      />
      <div className="dw-review-actions dw-assistant-preview-scenes">
        <label className="dw-select-field">
          {t("languagesPreview.scenario")}
          <select
            value={example}
            onChange={(event) => {
              const selected = examples.find((id) => id === event.currentTarget.value);
              if (selected !== undefined) startExample(selected);
            }}
          >
            {examples.map((id) => (
              <option key={id} value={id}>
                {t(exampleLabels[id] ?? `assistantPreview.mode.${id}`)}
              </option>
            ))}
          </select>
        </label>
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            setOpen(true);
            setRich(!rich);
          }}
        >
          {label("controls")}
        </CapsuleButton>
        <CapsuleButton variant="Plain" onClick={clear}>
          {t("assistant.clear")}
        </CapsuleButton>
        {!open && (
          <CapsuleButton
            variant="Plain"
            onClick={() => {
              setOpen(true);
            }}
          >
            {t("assistant.ask")}
          </CapsuleButton>
        )}
      </div>
    </div>
  );
}

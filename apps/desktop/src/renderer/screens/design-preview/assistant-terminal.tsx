import {
  AnsweredBy,
  CapsuleButton,
  ChatBubble,
  ComposerWithControls,
  ConfirmationCard,
  ContextBar,
  ControlPill,
  EmptyState,
  InlineAlert,
  SideSheetShell,
  SourceChip,
  SuggestionChip,
  Terminal,
  TextField,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";
import { PreviewHeading } from "./lifecycle.js";

const assistantModes = ["answer", "review", "offline", "fallback"] as const;
const composerOptions = {
  model: ["automatic", "codex", "claude"],
  scope: ["workspace", "project"],
  effort: ["fast", "balanced", "deep"],
  machine: ["thisMac", "otherMac"],
} as const;

type AssistantMode = (typeof assistantModes)[number];
type ComposerOption = keyof typeof composerOptions;
type ComposerChoice = (typeof composerOptions)[ComposerOption][number];

export function AssistantPreview(): React.JSX.Element {
  const { t } = useT();
  const [mode, setMode] = useState<AssistantMode>("answer");
  const [choices, setChoices] = useState<Record<ComposerOption, ComposerChoice>>({
    model: "automatic",
    scope: "project",
    effort: "balanced",
    machine: "thisMac",
  });
  const [option, setOption] = useState<ComposerOption>();
  const [value, setValue] = useState("");
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState<"idle" | "thinking" | "done">("idle");
  const [decision, setDecision] = useState<"accepted" | "dismissed">();
  const [attached, setAttached] = useState(false);
  const [listening, setListening] = useState(false);

  function reset(): void {
    setValue("");
    setQuestion("");
    setReply("idle");
    setDecision(undefined);
    setAttached(false);
    setListening(false);
  }

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("assistant.title")}>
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
      </PreviewHeading>

      {mode === "offline" && <InlineAlert tone="Warning" title={t("assistantPreview.offline")} />}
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
            {t("assistantPreview.thinking")}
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
              {t("assistantPreview.reply")}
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
                label={t(`assistantPreview.choice.${choices.model}`)}
                {...(mode === "fallback" ? { fallbackFrom: t("assistantPreview.fallback") } : {})}
              />
            </ChatBubble>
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

      {attached && (
        <div className="dw-review-actions">
          <bdi className="dw-mono">refund-rules.md</bdi>
          <CapsuleButton
            variant="Plain"
            onClick={() => {
              setAttached(false);
            }}
          >
            {t("common.close")}
          </CapsuleButton>
        </div>
      )}
      {listening && <InlineAlert tone="Info" title={t("assistantPreview.listening")} />}
      <ComposerWithControls
        value={value}
        onChange={setValue}
        onSubmit={(message) => {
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
          setAttached(!attached);
        }}
        micLabel={t("assistantPreview.voice")}
        onMic={() => {
          setListening(!listening);
        }}
        voiceState={listening ? "listening" : "idle"}
        disabled={mode === "offline"}
        controls={
          <div className="dw-review-actions">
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
      {option !== undefined && (
        <div className="dw-review-actions" aria-label={t(`assistantPreview.control.${option}`)}>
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
        </div>
      )}
    </div>
  );
}

const terminalModes = ["live", "starting", "disconnected", "ended", "refused", "hidden"] as const;
type TerminalMode = (typeof terminalModes)[number];

export function TerminalPreview(): React.JSX.Element {
  const { t } = useT();
  const [mode, setMode] = useState<TerminalMode>("live");
  const [dialog, setDialog] = useState<"paste" | "link">();
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState("");
  const [lines, setLines] = useState<readonly string[]>([
    "$ git status --short",
    " M docs/refund-rules.md",
  ]);
  const status = t(`terminalPreview.mode.${mode}`);

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("terminalPreview.title")} body={t("terminalPreview.body")}>
        <label>
          {t("languagesPreview.scenario")}{" "}
          <select
            value={mode}
            onChange={(event) => {
              setMode(event.target.value as TerminalMode);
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
          onClick={() => {
            setExpanded(!expanded);
          }}
        >
          {t(expanded ? "terminalPreview.dock" : "terminalPreview.expand")}
        </CapsuleButton>
      </PreviewHeading>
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
        <div className={`dw-preview-terminal${expanded ? " dw-preview-terminal--expanded" : ""}`}>
          <Terminal state={mode === "live" ? "Live" : "Read-only"} status={status}>
            <pre>{lines.join("\n")}</pre>
          </Terminal>
        </div>
      )}
      {mode === "live" ? (
        <form
          className="dw-review-fields"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim()) {
              setLines([...lines, `$ ${draft.trim()}`]);
              setDraft("");
            }
          }}
        >
          <TextField
            label={t("terminalPreview.input")}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
            dir="ltr"
          />
          <div className="dw-review-actions">
            <CapsuleButton type="submit" disabled={!draft.trim()}>
              {t("terminalPreview.append")}
            </CapsuleButton>
            <CapsuleButton
              variant="Glass"
              type="button"
              onClick={() => {
                setDialog("paste");
              }}
            >
              {t("terminalPreview.paste")}
            </CapsuleButton>
            <CapsuleButton
              variant="Glass"
              type="button"
              onClick={() => {
                setDialog("link");
              }}
            >
              {t("terminalPreview.link")}
            </CapsuleButton>
          </div>
        </form>
      ) : mode === "hidden" ? null : (
        <InlineAlert tone={mode === "refused" ? "Warning" : "Info"} title={status} />
      )}
      {dialog !== undefined && (
        <SideSheetShell
          open
          title={t(`terminalPreview.${dialog}Title`)}
          closeLabel={t("common.close")}
          onClose={() => {
            setDialog(undefined);
          }}
        >
          <div className="dw-review-section">
            <p>{t(`terminalPreview.${dialog}Body`)}</p>
            <div className="dw-review-actions">
              <CapsuleButton
                onClick={() => {
                  if (dialog === "paste") setDraft("git status --short");
                  setDialog(undefined);
                }}
              >
                {t(dialog === "paste" ? "terminalPreview.paste" : "common.done")}
              </CapsuleButton>
              <CapsuleButton
                variant="Glass"
                onClick={() => {
                  setDialog(undefined);
                }}
              >
                {t("common.cancel")}
              </CapsuleButton>
            </div>
          </div>
        </SideSheetShell>
      )}
    </div>
  );
}

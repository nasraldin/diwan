import {
  AnsweredBy,
  CapsuleButton,
  ChatBubble,
  ComposerWithControls,
  ConfirmationCard,
  SidePanelShell,
  SourceChip,
  SuggestionChip,
  Tag,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { HomePreview } from "./dashboard.js";

type Step = "empty" | "blocked" | "confirm" | "assigned" | "progress";

export function AssistantHandoffPreview(): React.JSX.Element {
  const { t } = useT();
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [step, setStep] = useState<Step>("empty");
  const [draft, setDraft] = useState("");
  const [firstQuestion, setFirstQuestion] = useState("");
  const [lastQuestion, setLastQuestion] = useState("");
  const [effort, setEffort] = useState<"fast" | "deep">("fast");

  function answer(question: string): void {
    const text = question.trim();
    if (!text) return;
    if (step === "empty") {
      setFirstQuestion(text);
      setStep("blocked");
    } else if (step === "blocked") {
      setStep("confirm");
    } else if (step === "assigned" || step === "progress") {
      setLastQuestion(text);
      setStep("progress");
    }
    setDraft("");
  }

  function runSource(label: string): React.JSX.Element {
    return (
      <SourceChip
        kind="run"
        label={label}
        onClick={() => {
          navigateWithinWorkflow("run");
        }}
      />
    );
  }

  const fromCodex = step === "progress";
  const provider = t(fromCodex ? "assistantHandoff.codex" : "assistantHandoff.claude");
  const composer = (
    <ComposerWithControls
      value={draft}
      onChange={setDraft}
      onSubmit={answer}
      label={t("assistant.title")}
      placeholder={t("assistant.placeholder")}
      sendLabel={t("assistant.send")}
      disabled={step === "confirm"}
    />
  );

  return (
    <section className="dw-review-section">
      <div className="dw-review-actions">
        <CapsuleButton
          icon="Sparkle"
          onClick={() => {
            setVisible(true);
          }}
        >
          {t("assistant.ask")}
        </CapsuleButton>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            setVisible(false);
            setExpanded(false);
            setEffort("fast");
            setStep("empty");
            setDraft("");
            setFirstQuestion("");
            setLastQuestion("");
          }}
        >
          {t("designPreview.reset")}
        </CapsuleButton>
      </div>
      <HomePreview />
      {visible && (
        <div className="dw-assistant-example-dock" data-expanded={expanded || undefined}>
          <SidePanelShell
            activeTab="assistant"
            onSelectTab={(tab) => {
              if (tab === "inbox") navigateWithinWorkflow("inbox");
            }}
            inboxLabel={t("inbox.title")}
            assistantLabel={t("assistant.title")}
            inboxCount={2}
            expandLabel={t(expanded ? "terminalPreview.dock" : "terminalPreview.expand")}
            expanded={expanded}
            onExpand={() => {
              setExpanded(!expanded);
            }}
            closeLabel={t("common.close")}
            onClose={() => {
              setVisible(false);
            }}
            header={
              <div className="dw-assistant-example-head">
                <Tag tone="neutral">{provider}</Tag>
                <div className="dw-review-actions">
                  {(["fast", "deep"] as const).map((mode) => (
                    <CapsuleButton
                      key={mode}
                      variant={effort === mode ? "Prominent" : "Glass"}
                      onClick={() => {
                        setEffort(mode);
                      }}
                    >
                      {t(`assistantPreview.choice.${mode}`)}
                    </CapsuleButton>
                  ))}
                </div>
              </div>
            }
            footer={composer}
          >
            <div className="dw-review-section" aria-live="polite">
              {step === "empty" ? (
                <>
                  <ChatBubble sender="assistant" senderLabel={t("assistant.title")}>
                    {t("assistant.greeting")}
                  </ChatBubble>
                  <SuggestionChip
                    label={t("assistantHandoff.blockedQuestion")}
                    onClick={() => {
                      answer(t("assistantHandoff.blockedQuestion"));
                    }}
                  />
                </>
              ) : (
                <>
                  <ChatBubble sender="owner" senderLabel={t("assistant.you")}>
                    {firstQuestion}
                  </ChatBubble>
                  <ChatBubble sender="assistant" senderLabel={t("assistant.title")}>
                    {t("assistantHandoff.blockedAnswer", { run: "7f3c", provider: "Claude" })}
                    <div className="dw-review-actions">
                      <SourceChip
                        kind="task"
                        label="AJR-142"
                        onClick={() => {
                          navigateWithinWorkflow("task");
                        }}
                      />
                      {runSource("7f3c")}
                    </div>
                    <AnsweredBy label={t("assistantHandoff.claude")} />
                  </ChatBubble>
                  {step === "blocked" ? (
                    <SuggestionChip
                      label={t("assistantHandoff.give")}
                      onClick={() => {
                        setStep("confirm");
                      }}
                    />
                  ) : (
                    <ChatBubble sender="owner" senderLabel={t("assistant.you")}>
                      {t("assistantHandoff.give")}
                    </ChatBubble>
                  )}
                </>
              )}
              {step === "confirm" && (
                <>
                  <ChatBubble sender="assistant" senderLabel={t("assistant.title")}>
                    {t("assistantHandoff.intent")}
                  </ChatBubble>
                  <ConfirmationCard
                    title={t("assistantHandoff.assignTitle")}
                    description={t("assistantHandoff.policy")}
                    confirmLabel={t("assistantHandoff.confirm")}
                    cancelLabel={t("common.cancel")}
                    onConfirm={() => {
                      setStep("assigned");
                    }}
                    onCancel={() => {
                      setStep("blocked");
                    }}
                  />
                </>
              )}
              {(step === "assigned" || step === "progress") && (
                <ChatBubble sender="assistant" senderLabel={t("assistant.title")}>
                  {t("assistantHandoff.assigned", {
                    run: "8a21",
                    checkpoint: "a3f9c21",
                    provider: "Codex",
                  })}
                  <div className="dw-review-actions">{runSource("8a21")}</div>
                  <AnsweredBy label={t("assistantHandoff.claude")} />
                </ChatBubble>
              )}
              {step === "assigned" && (
                <SuggestionChip
                  label={t("assistantHandoff.progressQuestion")}
                  onClick={() => {
                    answer(t("assistantHandoff.progressQuestion"));
                  }}
                />
              )}
              {step === "progress" && (
                <>
                  <ChatBubble sender="owner" senderLabel={t("assistant.you")}>
                    {lastQuestion}
                  </ChatBubble>
                  <ChatBubble sender="assistant" senderLabel={t("assistant.title")}>
                    {t("assistantHandoff.progress")}
                    <div className="dw-review-actions">{runSource("8a21")}</div>
                    <AnsweredBy
                      label={t("assistantHandoff.codex")}
                      fallbackFrom={t("assistantHandoff.back")}
                    />
                  </ChatBubble>
                </>
              )}
            </div>
          </SidePanelShell>
        </div>
      )}
    </section>
  );
}

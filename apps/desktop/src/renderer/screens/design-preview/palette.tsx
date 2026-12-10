import {
  CapsuleButton,
  CommandPalette,
  type CommandPaletteItem,
  ConfirmationCard,
  InlineAlert,
} from "@diwan/ui";
import { useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { AssistantPreview } from "./assistant-panel.js";
import { HomePreview } from "./dashboard.js";
import { BoardPreview } from "./work.js";

export function PaletteExamples(): React.JSX.Element {
  const { t, locale } = useT();
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [pause, setPause] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [assistantDraft, setAssistantDraft] = useState<string>();
  const [away, setAway] = useState(false);
  const [adding, setAdding] = useState(false);
  const normalized = query.normalize("NFKC").toLowerCase().trim();
  const plan = normalized === t("paletteExamples.query.plan").normalize("NFKC").toLowerCase();
  const mixedQuery =
    locale === "ar"
      ? "What did Codex finish today in Ajrly?"
      : "ما الذي أنجزه Codex اليوم في أجرلي؟";
  const mixed = normalized === mixedQuery.normalize("NFKC").toLowerCase();
  const words = normalized === t("paletteExamples.query.words").normalize("NFKC").toLowerCase();

  function confirmPlan(): void {
    setOpen(false);
    navigateWithinWorkflow("plan-feature");
  }

  const taskKey = "AJR-142";
  const group = (name: string): string => t(`palette.group.${name}`);
  const items: CommandPaletteItem[] = [
    {
      id: "task-aj142",
      icon: "Board",
      group: t("workPreview.tasks"),
      matchKey: taskKey,
      title: `${taskKey} ${t("workPreview.cancel")}`,
      subtitle: t("inbox.filter.needsYou"),
      onSelect: () => {
        navigateWithinWorkflow("task");
      },
    },
    {
      id: "approve-aj142",
      icon: "Shield",
      group: group("actions"),
      keywords: taskKey,
      title: t("paletteExamples.review"),
      subtitle: t("approvalPreview.risk"),
      onSelect: () => {
        navigateWithinWorkflow("approval");
      },
    },
    {
      id: "answer-aj142",
      icon: "Message",
      group: group("actions"),
      keywords: taskKey,
      title: t("paletteExamples.answer"),
      subtitle: t("dashboardPreview.questionTitle"),
      onSelect: () => {
        navigateWithinWorkflow("inbox");
      },
    },
    {
      id: "copy-aj142",
      icon: "Branch",
      group: group("actions"),
      keywords: taskKey,
      title: t("paletteExamples.copy"),
      subtitle: "agent/ajr-142",
      shortcut: "⇧⌘C",
      onSelect: () => {
        void desktop.dialog.copyText("agent/ajr-142").then((copied) => {
          if (copied) setNotice(t("paletteExamples.copied"));
        });
      },
    },
    {
      id: "board-aj142",
      icon: "Board",
      group: group("navigate"),
      keywords: taskKey,
      title: t("paletteExamples.board"),
      onSelect: () => {
        navigateWithinWorkflow("board");
      },
    },
    {
      id: "pause-ajrly",
      icon: "Pause",
      group: group("actions"),
      keywords: t("paletteExamples.query.words"),
      title: t("paletteExamples.pause"),
      subtitle: t("paletteExamples.runningCount"),
      shortcut: "⌘⇧P",
      onSelect: () => {
        setPause(true);
      },
    },
    {
      id: "task-aj147",
      icon: "Board",
      group: t("workPreview.tasks"),
      matchKey: "AJR-147",
      subtitle: t("paletteFrames.running", { provider: "Claude" }),
      keywords: words ? query : "",
      title: `AJR-147 ${t("lifecycle.discussion.subject")}`,
      onSelect: () => {
        navigateWithinWorkflow("task");
      },
    },
    {
      id: "task-aj139",
      icon: "Board",
      group: t("workPreview.tasks"),
      matchKey: "AJR-139",
      subtitle: t("paletteFrames.running", { provider: "Claude" }),
      keywords: words ? query : "",
      title: `AJR-139 ${t("workPreview.pagination")}`,
      onSelect: () => {
        navigateWithinWorkflow("task");
      },
    },
    {
      id: "codex-run",
      icon: "Play",
      group: group("navigate"),
      keywords: mixed ? query : "",
      title: t("paletteExamples.codexRuns"),
      onSelect: () => {
        navigateWithinWorkflow("run");
      },
    },
    {
      id: "codex-usage",
      icon: "Usage",
      group: group("navigate"),
      keywords: mixed ? query : "",
      title: t("paletteExamples.codexUsage"),
      onSelect: () => {
        navigateWithinWorkflow("usage");
      },
    },
  ];
  const exampleRows: CommandPaletteItem[] = [
    {
      id: "open-approval",
      icon: "Shield",
      tile: "orange",
      group: group("suggestions"),
      title: t("paletteFrames.approve"),
      subtitle: t("approvalPreview.risk"),
      onSelect: () => {
        navigateWithinWorkflow("approval");
      },
    },
    {
      id: "open-answer",
      icon: "Message",
      tile: "orange",
      group: group("suggestions"),
      title: t("paletteFrames.answer"),
      subtitle: t("dashboardPreview.questionTitle"),
      onSelect: () => {
        navigateWithinWorkflow("inbox");
      },
    },
    {
      id: "open-board",
      icon: "Board",
      group: group("navigate"),
      title: t("paletteFrames.board"),
      shortcut: "⌘2",
      onSelect: () => {
        navigateWithinWorkflow("board");
      },
    },
    {
      id: "open-run",
      icon: "Board",
      group: group("navigate"),
      title: `AJR-147 ${t("lifecycle.discussion.subject")}`,
      subtitle: t("paletteFrames.running", { provider: "Claude" }),
      onSelect: () => {
        navigateWithinWorkflow("run");
      },
    },
    {
      id: "add-item",
      icon: "Plus",
      tile: "orange",
      group: group("actions"),
      title: t("workPreview.add"),
      shortcut: "⌘N",
      onSelect: () => {
        setAdding(true);
      },
    },
    {
      id: "plan-feature",
      icon: "Sparkle",
      tile: "orange",
      group: group("actions"),
      title: t("dashboardPreview.planAction"),
      onSelect: () => {
        navigateWithinWorkflow("plan-feature");
      },
    },
    {
      id: "pause-all",
      icon: "Pause",
      tile: "orange",
      group: group("actions"),
      title: t("shell.pauseAll"),
      subtitle: t("paletteFrames.pauseAll"),
      shortcut: "⌘⌥P",
      keywords: t("paletteExamples.query.words"),
      onSelect: () => {
        setPause(true);
      },
    },
    {
      id: "away-mode",
      icon: "Bell",
      tile: "orange",
      group: group("actions"),
      title: t(away ? "paletteFrames.awayOff" : "paletteFrames.awayOn"),
      onSelect: () => {
        setAway(!away);
        setNotice(t(away ? "paletteFrames.awayDisabled" : "paletteFrames.awayEnabled"));
      },
    },
    {
      id: "language",
      icon: "Globe",
      tile: "orange",
      group: group("actions"),
      title: t("paletteFrames.language"),
      onSelect: () => {
        navigateWithinWorkflow("languages");
      },
    },
  ];
  let visibleItems = [...items, ...exampleRows];
  if (plan) visibleItems = [];
  else if (normalized === "") visibleItems = exampleRows;
  else if (words) {
    const pauseAll = exampleRows.find(({ id }) => id === "pause-all");
    visibleItems = [
      ...items.filter(({ id }) => id === "pause-ajrly"),
      ...(pauseAll === undefined ? [] : [pauseAll]),
      ...items.filter(({ id }) => id === "task-aj147" || id === "task-aj139"),
    ];
  }
  const typo = normalized === t("paletteExamples.query.typo").normalize("NFKC").toLowerCase();
  const nearMatches = items
    .filter(({ id }) => id === "task-aj147")
    .map((item) => ({
      ...item,
      subtitle: t("paletteFrames.nearMatch"),
    }));
  if (adding) return <BoardPreview addItem />;
  if (assistantDraft !== undefined) return <AssistantPreview initialDraft={assistantDraft} />;

  return (
    <div className="dw-review-section">
      <div className="dw-review-actions">
        <CapsuleButton
          onClick={() => {
            setQuery("");
            setOpen(true);
          }}
        >
          {t("palette.placeholder")}
        </CapsuleButton>
        {(["task", "words", "plan", "typo", "mixed"] as const).map((example) => (
          <CapsuleButton
            key={example}
            variant="Glass"
            onClick={() => {
              setQuery(
                example === "task"
                  ? taskKey
                  : example === "typo"
                    ? t("paletteExamples.query.typo")
                    : example === "mixed"
                      ? mixedQuery
                      : t(`paletteExamples.query.${example}`),
              );
              setOpen(true);
            }}
          >
            {t(`paletteExamples.scenario.${example}`)}
          </CapsuleButton>
        ))}
      </div>
      {notice && <InlineAlert tone="Info" title={notice} />}
      {pause && (
        <ConfirmationCard
          title={t("paletteExamples.pause")}
          description={t("appPreview.pauseBody")}
          confirmLabel={t("appPreview.pause")}
          cancelLabel={t("common.cancel")}
          onConfirm={() => {
            setNotice(t("home.paused.title"));
            setPause(false);
          }}
          onCancel={() => {
            setPause(false);
          }}
        />
      )}
      <HomePreview backdrop />
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        query={query}
        onQueryChange={setQuery}
        placeholder={t("palette.placeholder")}
        items={visibleItems}
        noResultsTitle={t("palette.noQueryMatches", { query })}
        suggestLabel={(suggestion) => t("palette.didYouMean", { suggestion })}
        {...(typo
          ? { fallback: { items: nearMatches, description: t("paletteFrames.suggestRefund") } }
          : {})}
        askGroup={group("ask")}
        askLabel={t("palette.askQuery", { query })}
        onAskAssistant={setAssistantDraft}
        askFirst={mixed}
        hints={[
          { keys: ["↑", "↓"], label: t("palette.hintNavigate") },
          { keys: ["↵"], label: t("palette.hintSelect") },
          { keys: ["⌘", "↵"], label: t("paletteFrames.askHint") },
        ]}
        {...(plan
          ? {
              actionPreview: {
                content: (
                  <div className="dw-review-card dw-review-section dw-palette-example-action">
                    <ConfirmationCard
                      title={t("paletteExamples.willDo")}
                      description={t("paletteExamples.planDescription")}
                      confirmLabel={t("paletteExamples.confirm")}
                      cancelLabel={t("common.cancel")}
                      onConfirm={confirmPlan}
                      onCancel={() => {
                        setQuery("");
                      }}
                    />
                    <div className="dw-review-actions">
                      <span>{t("desktopPolicy.rules")}</span>
                      <bdi className="dw-type-mono-s" dir="ltr">
                        plan.create
                      </bdi>
                      <span>{t("mode.auto")}</span>
                      <span>{t("management.profile.workspace")}</span>
                    </div>
                  </div>
                ),
                confirm: confirmPlan,
                cancel: () => {
                  setQuery("");
                },
              },
            }
          : {})}
      />
    </div>
  );
}

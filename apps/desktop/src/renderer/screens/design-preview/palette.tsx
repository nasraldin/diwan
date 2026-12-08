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
import { navigate } from "../../route.js";
import { HomePreview } from "./dashboard.js";

export function PaletteExamples(): React.JSX.Element {
  const { t, locale } = useT();
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [pause, setPause] = useState(false);
  const [notice, setNotice] = useState<string>();
  const normalized = query.normalize("NFKC").toLowerCase().trim();
  const plan = normalized === t("paletteExamples.query.plan").normalize("NFKC").toLowerCase();
  const mixedQuery =
    locale === "ar"
      ? "What did Codex finish today in Ajrly?"
      : "ما الذي أنجزه Codex اليوم في أجرلي؟";
  const mixed = normalized === mixedQuery.normalize("NFKC").toLowerCase();
  const words = normalized === t("paletteExamples.query.words").normalize("NFKC").toLowerCase();

  function show(screen: string): void {
    navigate({ page: "design", screen });
  }

  function confirmPlan(): void {
    setOpen(false);
    show("plan-feature");
  }

  const taskKey = "AJR-142";
  const group = (name: string): string => t(`palette.group.${name}`);
  const items: CommandPaletteItem[] = plan
    ? []
    : [
        {
          id: "task-aj142",
          icon: "Board",
          group: t("workPreview.tasks"),
          matchKey: taskKey,
          title: `${taskKey} ${t("workPreview.cancel")}`,
          subtitle: t("inbox.filter.needsYou"),
          onSelect: () => { show("task"); },
        },
        {
          id: "approve-aj142",
          icon: "Shield",
          group: group("actions"),
          keywords: taskKey,
          title: t("paletteExamples.review"),
          subtitle: t("approvalPreview.risk"),
          onSelect: () => { show("approval"); },
        },
        {
          id: "answer-aj142",
          icon: "Message",
          group: group("actions"),
          keywords: taskKey,
          title: t("paletteExamples.answer"),
          subtitle: t("dashboardPreview.questionTitle"),
          onSelect: () => { show("inbox"); },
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
          onSelect: () => { show("board"); },
        },
        {
          id: "pause-ajrly",
          icon: "Pause",
          group: group("actions"),
          keywords: t("paletteExamples.query.words"),
          title: t("paletteExamples.pause"),
          subtitle: t("paletteExamples.runningCount"),
          shortcut: "⌘⇧P",
          onSelect: () => { setPause(true); },
        },
        {
          id: "task-aj147",
          icon: "Board",
          group: t("workPreview.tasks"),
          matchKey: "AJR-147",
          keywords: words ? query : "",
          title: `AJR-147 ${t("lifecycle.discussion.subject")}`,
          onSelect: () => { show("task"); },
        },
        {
          id: "task-aj139",
          icon: "Board",
          group: t("workPreview.tasks"),
          matchKey: "AJR-139",
          keywords: words ? query : "",
          title: `AJR-139 ${t("workPreview.pagination")}`,
          onSelect: () => { show("task"); },
        },
        {
          id: "codex-run",
          icon: "Play",
          group: group("navigate"),
          keywords: mixed ? query : "",
          title: t("paletteExamples.codexRuns"),
          onSelect: () => { show("run"); },
        },
        {
          id: "codex-usage",
          icon: "Usage",
          group: group("navigate"),
          keywords: mixed ? query : "",
          title: t("paletteExamples.codexUsage"),
          onSelect: () => { show("usage"); },
        },
      ];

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
          onCancel={() => { setPause(false); }}
        />
      )}
      <HomePreview />
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        query={query}
        onQueryChange={setQuery}
        placeholder={t("palette.placeholder")}
        items={items}
        noResultsTitle={t("palette.noQueryMatches", { query })}
        suggestLabel={(suggestion) => t("palette.didYouMean", { suggestion })}
        askGroup={group("ask")}
        askLabel={t("palette.askQuery", { query })}
        onAskAssistant={() => { show("assistant-handoff"); }}
        askFirst={mixed}
        hints={[
          { keys: ["↑", "↓"], label: t("palette.hintNavigate") },
          { keys: ["↵"], label: t("palette.hintSelect") },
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
                      onCancel={() => { setQuery(""); }}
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
                cancel: () => { setQuery(""); },
              },
            }
          : {})}
      />
    </div>
  );
}

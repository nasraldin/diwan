import {
  CapsuleButton,
  ChoiceCard,
  ChoiceCardGroup,
  LogoSymbol,
  LogoWordmark,
  SectionHeader,
  StepItem,
  Tabs,
  TaskCardCompact,
  WindowBackdrop,
  WindowControls,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigate } from "../../route.js";

export function DesktopCoverPreview(): React.JSX.Element {
  const { t, locale } = useT();
  return (
    <section className="dw-cover-preview">
      <div className="dw-cover-preview__copy">
        <div className="dw-reference-brand">
          <LogoSymbol variant="Color" size={42} />
          <LogoWordmark
            language={locale}
            tone="white"
            height={28}
            label={t("firstRun.chrome.brand")}
          />
        </div>
        <div>
          <h1>{t("referencePreview.cover")}</h1>
          <p>{t("referencePreview.coverLead")}</p>
        </div>
        <div className="dw-review-actions">
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              navigate({ page: "design", screen: "board" });
            }}
          >
            {t("nav.board")}
          </CapsuleButton>
          <CapsuleButton
            variant="Glass"
            onClick={() => {
              navigate({ page: "design", screen: "explorations" });
            }}
          >
            {t("referencePreview.explorations")}
          </CapsuleButton>
        </div>
      </div>
      <div className="dw-cover-preview__computer" data-theme="light" aria-hidden="true">
        <div className="dw-reference-board">
          <aside className="dw-review-section">
            <WindowControls decorative />
            <strong>
              <bdi>Work</bdi>
            </strong>
            <span>{t("nav.home")}</span>
            <span>{t("nav.board")}</span>
            <span>{t("nav.agents")}</span>
            <span>{t("nav.usage")}</span>
          </aside>
          <div className="dw-review-section">
            <h2>
              <bdi>Ajrly</bdi>
            </h2>
            <div className="dw-reference-board__columns">
              <div className="dw-review-section">
                <SectionHeader label={t("workPreview.column.working")} />
                <TaskCardCompact
                  taskKey="AJR-147"
                  title={t("lifecycle.discussion.subject")}
                  state="running"
                />
                <TaskCardCompact
                  taskKey="AJR-139"
                  title={t("workPreview.pagination")}
                  state="running"
                />
              </div>
              <div className="dw-review-section">
                <SectionHeader label={t("workPreview.column.waiting")} />
                <TaskCardCompact
                  taskKey="AJR-142"
                  title={t("workPreview.cancel")}
                  state="needs-you"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const explorationStages = ["welcome", "where", "account", "about", "workspace"] as const;
type Direction = "b" | "c";
type Place = "local" | "server";

export function ExplorationsPreview(): React.JSX.Element {
  const { t, locale } = useT();
  const [direction, setDirection] = useState<Direction>("b");
  const [where, setWhere] = useState(false);
  const [place, setPlace] = useState<Place>("local");
  const light = direction === "c";

  return (
    <section className="dw-review-section">
      <Tabs
        idPrefix="exploration-preview"
        label={t("referencePreview.explorations")}
        selected={direction}
        items={[
          { id: "b", label: t("referencePreview.directionB") },
          { id: "c", label: t("referencePreview.directionC") },
        ]}
        onSelect={(next) => {
          setDirection(next);
          setWhere(false);
        }}
      />
      <div
        role="tabpanel"
        id={`exploration-preview-panel-${direction}`}
        className="dw-reference-window"
        data-theme={light ? "light" : "dark"}
        data-layout={!light && !where ? "center" : "split"}
      >
        <WindowBackdrop kind={light ? "plain" : "glow"} />
        <WindowControls className="dw-reference-window__controls" decorative />
        {light && where && (
          <aside className="dw-reference-window__sidebar">
            <div className="dw-reference-brand">
              <LogoSymbol variant="Color" size={24} />
              <LogoWordmark language={locale} label={t("firstRun.chrome.brand")} />
            </div>
            <ol>
              {explorationStages.map((id, index) => (
                <StepItem
                  key={id}
                  label={t(`referencePreview.stage.${id}`)}
                  number={index + 1}
                  state={index < 1 ? "Done" : index === 1 ? "Current" : "Upcoming"}
                />
              ))}
            </ol>
          </aside>
        )}
        {!where ? (
          <>
            <div className="dw-reference-window__content">
              <LogoSymbol variant="Color" size={92} />
              <h1>{t("firstRun.welcome.heroSteps")}</h1>
              <p>{t("referencePreview.welcomeLead")}</p>
              {!light && (
                <div className="dw-review-actions">
                  <bdi>Claude Code</bdi>
                  <bdi>Codex</bdi>
                  <bdi>Gemini CLI</bdi>
                  <bdi>opencode</bdi>
                </div>
              )}
              <CapsuleButton
                variant="Prominent"
                onClick={() => {
                  setWhere(true);
                }}
              >
                {t("firstRun.welcome.start")}
              </CapsuleButton>
            </div>
            {light && (
              <div className="dw-reference-window__sample">
                <TaskCardCompact
                  taskKey="AJR-147"
                  title={t("lifecycle.discussion.subject")}
                  state="running"
                />
                <TaskCardCompact
                  taskKey="AJR-142"
                  title={t("workPreview.cancel")}
                  state="needs-you"
                />
                <TaskCardCompact
                  taskKey="AJR-133"
                  title={t("workPreview.rateLimiter")}
                  state="done"
                />
              </div>
            )}
          </>
        ) : (
          <>
            <div className="dw-reference-window__content">
              <h1>{t("firstRun.where.title")}</h1>
              <p>{t("firstRun.where.lead")}</p>
              <ChoiceCardGroup>
                <ChoiceCard
                  name="exploration-place"
                  value="local"
                  checked={place === "local"}
                  onChange={setPlace}
                  icon="Laptop"
                  title={t("firstRun.where.thisMac")}
                  description={t("firstRun.where.thisMacDescription")}
                  tag={t("firstRun.where.recommended")}
                />
                <ChoiceCard
                  name="exploration-place"
                  value="server"
                  checked={place === "server"}
                  onChange={setPlace}
                  icon="Server"
                  title={t("firstRun.where.server")}
                  description={t("firstRun.where.serverDescription")}
                />
              </ChoiceCardGroup>
              <div className="dw-review-actions">
                <CapsuleButton
                  variant="Plain"
                  onClick={() => {
                    setWhere(false);
                  }}
                >
                  {t("common.back")}
                </CapsuleButton>
                <CapsuleButton
                  variant="Prominent"
                  onClick={() => {
                    navigate({ page: "design", screen: "workspace-setup" });
                  }}
                >
                  {t("common.continue")}
                </CapsuleButton>
              </div>
            </div>
            {!light && (
              <div className="dw-reference-window__sample">
                <SectionHeader
                  label={t(place === "local" ? "firstRun.where.thisMac" : "firstRun.where.server")}
                />
                <TaskCardCompact
                  taskKey="AJR-142"
                  title={t("workPreview.cancel")}
                  state="needs-you"
                />
                <TaskCardCompact
                  taskKey="AJR-147"
                  title={t("lifecycle.discussion.subject")}
                  state="running"
                />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

import {
  CapsuleButton,
  ChoiceCard,
  ChoiceCardGroup,
  LogoSymbol,
  LogoWordmark,
  SegmentedControl,
  StepItem,
  Tabs,
  Tag,
  WindowControls,
} from "@diwan/ui";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";

const coverColumns = [
  {
    id: "ready",
    cards: [
      { id: "AJR-151", title: "referencePreview.emailTemplate", state: "queued" },
      { id: "AJR-152", title: "referencePreview.refundsReport", state: "queued" },
      { id: "AJR-153", title: "referencePreview.webhookRetries", state: "queued" },
    ],
  },
  {
    id: "working",
    cards: [
      { id: "AJR-147", title: "referencePreview.refundRules", state: "running" },
      { id: "AJR-149", title: "referencePreview.calendarApi", state: "running" },
    ],
  },
  { id: "review", cards: [{ id: "AJR-139", title: "workPreview.pagination", state: "review" }] },
  {
    id: "qa",
    cards: [{ id: "AJR-144", title: "referencePreview.guestCheckout", state: "running" }],
  },
  { id: "waiting", cards: [{ id: "AJR-142", title: "workPreview.cancel", state: "needsYou" }] },
] as const;

export function DesktopCoverPreview(): React.JSX.Element {
  const { t, locale } = useT();
  return (
    <section className="dw-cover-preview">
      <div className="dw-reference-brand dw-cover-preview__brand">
        <LogoSymbol variant="Color" size={42} />
        <LogoWordmark
          language={locale}
          tone="white"
          height={30}
          label={t("firstRun.chrome.brand")}
        />
      </div>
      <div className="dw-cover-preview__copy">
        <h1>{t("referencePreview.cover")}</h1>
        <p>{t("referencePreview.coverLead")}</p>
      </div>
      <div className="dw-cover-preview__computer" data-theme="light" aria-hidden="true">
        <div className="dw-reference-board">
          <aside>
            <WindowControls decorative />
            <strong>
              <bdi>Work</bdi>
            </strong>
            <span>{t("nav.home")}</span>
            <span data-active="true">{t("nav.board")}</span>
            <span>{t("nav.agents")}</span>
            <span>{t("nav.usage")}</span>
            <span>{t("nav.settings")}</span>
          </aside>
          <div className="dw-reference-board__main">
            <div className="dw-reference-board__toolbar">
              <bdi>Work › Ajrly › {t("nav.board")}</bdi>
              <span>{t("shell.pauseAll")}</span>
            </div>
            <div className="dw-reference-board__project">
              <strong>
                <bdi>Ajrly</bdi>
              </strong>
              <span>{t("nav.board")}</span>
              <span>{t("workPreview.list")}</span>
              <span>{t("lifecycle.spec.title")}</span>
            </div>
            <div className="dw-reference-board__columns">
              {coverColumns.map(({ id, cards }) => (
                <div key={id} className="dw-reference-board__column" data-column={id}>
                  <strong>{t(`workPreview.column.${id}`)}</strong>
                  {cards.map((card) => (
                    <div key={card.id} className="dw-reference-board__card">
                      <span>
                        <bdi>{card.id}</bdi>
                      </span>
                      <strong>{t(card.title)}</strong>
                      <small>{t(`referencePreview.status.${card.state}`)}</small>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="dw-reference-board__base" />
      </div>
      <dl className="dw-cover-preview__meta">
        <div>
          <dt>{t("glossary.owner")}</dt>
          <dd>
            <bdi>Nasr</bdi>
          </dd>
        </div>
        <div>
          <dt>{t("referencePreview.platform")}</dt>
          <dd>
            <bdi dir="ltr">macOS · Electron</bdi>
          </dd>
        </div>
        <div>
          <dt>{t("referencePreview.frame")}</dt>
          <dd>
            <bdi dir="ltr">1440 × 900</bdi>
          </dd>
        </div>
        <div>
          <dt>{t("referencePreview.library")}</dt>
          <dd>{t("referencePreview.designSystem")}</dd>
        </div>
      </dl>
    </section>
  );
}

const explorationStages = ["welcome", "where", "account", "about", "workspace"] as const;
const explorationProgress = ["Done", "Current"] as const;
const places = ["local", "server"] as const;
type Direction = "b" | "c";
type Place = (typeof places)[number];

function LocationDiagram({ place }: Readonly<{ place: Place }>): React.JSX.Element {
  const { t } = useT();
  const centre = t(place === "local" ? "firstRun.where.thisMac" : "firstRun.where.server");
  return (
    <div className="dw-reference-topology" data-place={place}>
      <span className="dw-reference-topology__label">{t("referencePreview.live")}</span>
      <span className="dw-reference-topology__later">
        {t(place === "local" ? "referencePreview.serverLater" : "firstRun.where.thisMac")}
      </span>
      <div className="dw-reference-topology__centre">
        <LogoSymbol variant="Color" size={58} />
        <span>{centre}</span>
      </div>
      <div className="dw-reference-topology__device" data-device="tablet">
        <span>
          {t("status.needs_you")} · <bdi>AJR-142</bdi>
        </span>
        <span>
          {t("referencePreview.status.running")} · <bdi>AJR-147</bdi>
        </span>
        <span>
          {t("referencePreview.status.review")} · <bdi>AJR-139</bdi>
        </span>
        <span>
          {t("status.done")} · <bdi>AJR-133</bdi>
        </span>
        <bdi>iPad</bdi>
      </div>
      <div className="dw-reference-topology__device" data-device="phone">
        <span>{t("referencePreview.status.needsYou")}</span>
        <span>{t("referencePreview.status.running")}</span>
        <span>{t("status.done")}</span>
        <bdi>iPhone</bdi>
      </div>
      <span className="dw-reference-topology__caption">
        {t(place === "local" ? "referencePreview.localNote" : "firstRun.where.serverDescription")}
      </span>
    </div>
  );
}

export function ExplorationsPreview(): React.JSX.Element {
  const { t, locale, setLocale } = useT();
  const [direction, setDirection] = useState<Direction>("b");
  const [where, setWhere] = useState(false);
  const [place, setPlace] = useState<Place>("local");
  const selectedLocation = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (where) selectedLocation.current?.focus();
  }, [where]);
  const light = direction === "c";
  const proceed = () => {
    navigateWithinWorkflow("workspace-setup");
  };
  const handleLocationKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "1") setPlace("local");
    if (event.key === "2") setPlace("server");
    if (event.key === "Escape") setWhere(false);
  };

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
          setPlace("local");
        }}
      />
      <div
        role="tabpanel"
        id={`exploration-preview-panel-${direction}`}
        aria-labelledby={`exploration-preview-tab-${direction}`}
        className="dw-reference-window"
        data-theme={light ? "light" : "dark"}
        data-layout={where ? "where" : "welcome"}
      >
        <WindowControls className="dw-reference-window__controls" decorative />
        <div className="dw-reference-window__locale">
          <SegmentedControl
            name="exploration-language"
            label={t("shell.language")}
            value={locale}
            onChange={(next) => {
              void setLocale(next);
            }}
            options={[
              { value: "en", label: light ? "English" : "EN", lang: "en" },
              { value: "ar", label: "العربية", lang: "ar" },
            ]}
          />
        </div>
        {light && where && (
          <aside className="dw-reference-window__sidebar">
            <div className="dw-reference-brand">
              <LogoSymbol variant="Color" size={24} />
              <LogoWordmark language={locale} height={20} label={t("firstRun.chrome.brand")} />
            </div>
            <div>
              <span className="dw-type-overline dw-text-secondary">
                {t("glossary.setupChecklist")}
              </span>
              <ol>
                {explorationStages.map((id, index) => (
                  <StepItem
                    key={id}
                    label={t(`referencePreview.stage.${id}`)}
                    number={index + 1}
                    state={explorationProgress[index] ?? "Upcoming"}
                  />
                ))}
              </ol>
            </div>
            <div className="dw-reference-window__privacy">
              <strong>{t("referencePreview.privateTitle")}</strong>
              <p>{t("referencePreview.privateLead")}</p>
            </div>
          </aside>
        )}
        {!where ? (
          <>
            <div className="dw-reference-window__content">
              <LogoSymbol variant="Color" size={light ? 54 : 92} />
              <h1>{t("firstRun.welcome.heroSteps")}</h1>
              <p>{t("referencePreview.welcomeLead")}</p>
              {!light && (
                <div className="dw-reference-window__providers">
                  {["Claude Code", "Codex", "Gemini CLI", "opencode"].map((provider) => (
                    <bdi key={provider}>{provider}</bdi>
                  ))}
                </div>
              )}
              <div className="dw-reference-window__start">
                <CapsuleButton
                  className="dw-reference-primary"
                  variant="Prominent"
                  shortcut="↵"
                  onClick={() => {
                    setWhere(true);
                  }}
                >
                  {t("referencePreview.getStarted")}
                </CapsuleButton>
                <small>
                  {t(light ? "referencePreview.duration" : "referencePreview.privateLead")}
                </small>
              </div>
            </div>
            {light && (
              <div className="dw-reference-window__sample">
                {(
                  [
                    {
                      id: "AJR-147",
                      title: "referencePreview.refundRules",
                      state: "running",
                      tone: "accent",
                      role: "builder",
                      provider: "Codex",
                    },
                    {
                      id: "AJR-142",
                      title: "workPreview.cancel",
                      state: "needsYou",
                      tone: "warning",
                      role: "builder",
                      provider: "Claude Code",
                    },
                    {
                      id: "AJR-133",
                      title: "workPreview.rateLimiter",
                      state: "done",
                      tone: "success",
                      role: "reviewer",
                      provider: "Gemini",
                    },
                  ] as const
                ).map(({ id, title, state, tone, role, provider }) => (
                  <div key={id} className="dw-reference-sample-card">
                    <div>
                      <bdi>{id}</bdi>
                      <Tag tone={tone}>
                        {t(state === "done" ? "status.done" : `referencePreview.status.${state}`)}
                      </Tag>
                    </div>
                    <strong>{t(title)}</strong>
                    <span>
                      {t(`wizard.agents.${role}`)} · <bdi>{provider}</bdi>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="dw-reference-window__content">
              <div className="dw-reference-window__step">
                {!light && <span aria-hidden="true" />}
                {t("wizard.stepOf", { current: light ? 2 : 1, total: light ? 5 : 4 })}
              </div>
              <h1>{t("referencePreview.whereTitle")}</h1>
              <p>{t("firstRun.where.lead")}</p>
              <ChoiceCardGroup
                className="dw-reference-window__choices"
                label={t("referencePreview.whereTitle")}
              >
                {places.map((option, index) => (
                  <ChoiceCard
                    key={option}
                    name="exploration-place"
                    value={option}
                    checked={place === option}
                    inputRef={place === option ? selectedLocation : null}
                    onChange={setPlace}
                    onKeyDown={handleLocationKey}
                    icon={option === "local" ? "Laptop" : "Server"}
                    title={t(
                      option === "local" ? "firstRun.where.thisMac" : "firstRun.where.server",
                    )}
                    description={t(
                      option === "local"
                        ? "firstRun.where.thisMacDescription"
                        : "firstRun.where.serverDescription",
                    )}
                    tag={option === "local" ? t("firstRun.where.recommended") : undefined}
                    shortcut={light ? undefined : String(index + 1)}
                  />
                ))}
              </ChoiceCardGroup>
              <div className="dw-reference-window__footer">
                <CapsuleButton
                  variant="Plain"
                  onKeyDown={handleLocationKey}
                  onClick={() => {
                    setWhere(false);
                  }}
                >
                  {t("common.back")}
                </CapsuleButton>
                <CapsuleButton
                  className="dw-reference-primary"
                  variant="Prominent"
                  shortcut="↵"
                  onKeyDown={handleLocationKey}
                  onClick={proceed}
                >
                  {t("common.continue")}
                </CapsuleButton>
              </div>
            </div>
            {!light && <LocationDiagram place={place} />}
          </>
        )}
      </div>
    </section>
  );
}

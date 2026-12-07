import { type Locale, catalogs } from "@diwan/i18n";
import { CapsuleButton, SegmentedControl } from "@diwan/ui";
import { useId } from "react";

import type { FlowLayout } from "../../main/api.js";
import { useT } from "../i18n.js";
import { BrandLogo, BrandWindow } from "./chrome.js";
import type { LayoutProps } from "./first-run.js";
import { useFlowKeys } from "./keys.js";
import "./steps.css";

/** The other UI language: A1 offers it in its own words. */
export const otherLocale = (locale: Locale): Locale => (locale === "en" ? "ar" : "en");

/**
 * A1 · Welcome (Figma 46:1596): the pure-brand screen, no card. The Conversation variant offers
 * three answers (↵ start, 2 the other language, 3 an existing Diwan); the Step-by-step variant
 * a language picker and "Get started". The Prominent button has focus on arrival, as the Keyboard
 * focus frames show.
 */
export function Welcome({
  state,
  actions,
  toolbar,
  layout,
}: LayoutProps & { layout: FlowLayout }): React.JSX.Element {
  const { t, locale, setLocale } = useT();
  const other = otherLocale(locale);
  const switchLanguage = (next: Locale) => {
    void setLocale(next);
  };
  const haveServer = () => {
    actions.dispatch({ type: "choose_where", where: "server" });
    actions.start();
  };
  useFlowKeys((key, event) => {
    if (state.step !== "welcome") return;
    if (key.kind === "enter" || key.kind === "submit") {
      event.preventDefault();
      actions.start();
    } else if (layout === "conversation" && key.digit === 2) {
      event.preventDefault();
      switchLanguage(other);
    } else if (layout === "conversation" && key.digit === 3) {
      event.preventDefault();
      haveServer();
    }
  });

  if (layout === "conversation") {
    return (
      <BrandWindow toolbar={toolbar} footer={t("firstRun.welcome.footerConversation")}>
        <div className="dw-fr-welcome" data-layout="conversation">
          <BrandLogo />
          <h1 className="dw-fr-welcome__hero">
            {t("firstRun.welcome.hero", { assistant: t("assistant.name") })}
          </h1>
          <p className="dw-fr-welcome__lead">{t("firstRun.welcome.lead")}</p>
          <div className="dw-fr-welcome__actions">
            <CapsuleButton
              variant="Prominent"
              size="LG"
              shortcut="↵"
              autoFocus
              onClick={actions.start}
            >
              {t("firstRun.welcome.start")}
            </CapsuleButton>
            <CapsuleButton
              variant="Glass"
              size="LG"
              shortcut="2"
              lang={other}
              dir={other === "ar" ? "rtl" : "ltr"}
              onClick={() => {
                switchLanguage(other);
              }}
            >
              {catalogs[other]["firstRun.welcome.talkInThisLanguage"]}
            </CapsuleButton>
            <CapsuleButton variant="Glass" size="LG" shortcut="3" onClick={haveServer}>
              {t("firstRun.welcome.haveServer")}
            </CapsuleButton>
          </div>
          <p className="dw-fr-welcome__hint">{t("firstRun.welcome.hintConversation")}</p>
        </div>
      </BrandWindow>
    );
  }
  return (
    <BrandWindow toolbar={toolbar} footer={t("firstRun.welcome.footerSteps")}>
      <StepsWelcome
        locale={locale}
        other={other}
        onLanguage={switchLanguage}
        onStart={actions.start}
      />
    </BrandWindow>
  );
}

function StepsWelcome({
  locale,
  other,
  onLanguage,
  onStart,
}: Readonly<{
  locale: Locale;
  other: Locale;
  onLanguage: (locale: Locale) => void;
  onStart: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  const labelId = useId();
  const name = (each: Locale) => catalogs[each]["firstRun.welcome.languageName"];
  return (
    <div className="dw-fr-welcome" data-layout="steps">
      <BrandLogo />
      <p className="dw-fr-welcome__overline">{t("firstRun.welcome.overline")}</p>
      <h1 className="dw-fr-welcome__hero">{t("firstRun.welcome.heroSteps")}</h1>
      <p className="dw-fr-welcome__lead">{t("firstRun.welcome.leadSteps")}</p>
      <p id={labelId} className="dw-fr-welcome__language-label">
        {t("firstRun.welcome.chooseLanguage")}
        {" · "}
        <bdi lang={other}>{catalogs[other]["firstRun.welcome.chooseLanguage"]}</bdi>
      </p>
      <SegmentedControl<Locale>
        name={`${labelId}-language`}
        labelledBy={labelId}
        options={(["en", "ar"] as const).map((each) => ({
          value: each,
          label: name(each),
          lang: each === locale ? undefined : each,
        }))}
        value={locale}
        onChange={onLanguage}
      />
      <CapsuleButton
        className="dw-fr-welcome__start"
        variant="Prominent"
        size="LG"
        shortcut="↵"
        autoFocus
        onClick={onStart}
      >
        {t("firstRun.welcome.getStarted")}
      </CapsuleButton>
      <p className="dw-fr-welcome__hint">{t("firstRun.welcome.hintSteps")}</p>
    </div>
  );
}

import { catalogs, locales } from "@diwan/i18n";
import { Icon, LogoSymbol, LogoWordmark, SoFarItem, ToolbarControls } from "@diwan/ui";
import { type ReactNode, useCallback } from "react";

import type { FlowLayout } from "../../main/api.js";
import signInBlue from "../assets/signin-aurora-blue.svg";
import signInCyan from "../assets/signin-aurora-cyan.svg";
import signInViolet from "../assets/signin-aurora-violet.svg";
import { useT } from "../i18n.js";
import { Aurora } from "../shell/app-shell.js";
import type { FlowState } from "./flow.js";
import { type Text, formatDays, soFar } from "./transcript.js";
import "./first-run.css";

/**
 * The window around every first-run screen (S12 v2, Figma 46:1596…54:22689): the brand aurora,
 * the toolbar controls at the top end, and either a centred brand column (A1, Sign in) or the
 * floating glass sidebar with the page beside it (A2–B3b). Shared by both layouts.
 */

/** Resolves a transcript text in the current language. */
export function useSay(): (text: Text) => string {
  const { t, intl } = useT();
  return useCallback(
    function say(text: Text): string {
      if ("literal" in text) return text.literal;
      if ("days" in text) return formatDays(text.days, intl);
      const values =
        text.values === undefined
          ? undefined
          : Object.fromEntries(
              Object.entries(text.values).map(([name, value]) => [name, say(value)]),
            );
      return t(text.key, values);
    },
    [t, intl],
  );
}

/**
 * The window subtitle's i18n key for “Setting up · N of 4”: about two minutes for steps 1–2
 * (A2, B1–B1c), about a minute at 3 (B2), almost done at 4 (B3–B3b).
 */
export function timeLeftKey(step: number): string {
  if (step >= 4) return "firstRun.chrome.almostDone";
  if (step === 3) return "firstRun.chrome.minuteLeft";
  return "firstRun.chrome.timeLeft";
}

/**
 * The stacked product logo of the brand screens (Figma *Logo/Platform* · Desktop · Stacked): the
 * bloom over the wordmark in the interface language. The wordmark names the product for screen
 * readers.
 */
export function BrandLogo({ className }: Readonly<{ className?: string }>): React.JSX.Element {
  const { t, locale } = useT();
  return (
    <div className={className === undefined ? "dw-brand-logo" : `dw-brand-logo ${className}`}>
      <LogoSymbol variant="Color" size={96} />
      <LogoWordmark language={locale} height={38} label={t("firstRun.chrome.brand")} />
    </div>
  );
}

/** The centred aurora of the brand screens (A1 Welcome, Sign in). */
export function BrandAurora(): React.JSX.Element {
  return (
    <div className="dw-brand-aurora" aria-hidden="true">
      <img className="dw-brand-aurora__violet" src={signInViolet} alt="" />
      <img className="dw-brand-aurora__cyan" src={signInCyan} alt="" />
      <img className="dw-brand-aurora__blue" src={signInBlue} alt="" />
    </div>
  );
}

/** Layout Switch · Locale Trigger, at the window's top end. */
export function FlowToolbar({
  layout,
  onLayout,
}: Readonly<{
  layout: FlowLayout;
  onLayout: (layout: FlowLayout) => void;
}>): React.JSX.Element {
  const { t, locale, setLocale } = useT();
  return (
    <div className="dw-flow__toolbar">
      <ToolbarControls
        layout={layout}
        onLayoutChange={onLayout}
        layoutLabel={t("firstRun.chrome.layout")}
        conversationLabel={t("firstRun.chrome.conversation")}
        stepByStepLabel={t("firstRun.chrome.stepByStep")}
        language={locale}
        languages={locales.map((each) => ({
          value: each,
          nativeName: catalogs[each]["firstRun.welcome.languageName"],
          name: t(`shell.languageName.${each}`),
        }))}
        onLanguageChange={(next) => {
          void setLocale(next);
        }}
        languageLabel={t("shell.language")}
      />
    </div>
  );
}

/** A1: the centred brand column over the aurora, with the footer line. */
export function BrandWindow({
  toolbar,
  footer,
  children,
}: Readonly<{
  toolbar: ReactNode;
  footer: string;
  children: ReactNode;
}>): React.JSX.Element {
  return (
    <div className="dw-flow dw-flow--brand">
      <BrandAurora />
      {toolbar}
      <main className="dw-flow__brand">{children}</main>
      <p className="dw-flow__footer">{footer}</p>
    </div>
  );
}

/**
 * A2–B3b: the floating glass sidebar (the brand, "So far" with the owner's answers, the privacy
 * note), the window title ("Set up the app" and the time left) and the page.
 */
export function GuidedWindow({
  toolbar,
  state,
  step,
  subtitle,
  children,
  page,
}: Readonly<{
  toolbar: ReactNode;
  state: FlowState;
  /** 1–4 ("Setting up · N of 4"). */
  step: number;
  /** Under the window title: "About two minutes left", "Almost done". */
  subtitle: string;
  children: ReactNode;
  /** `conversation` or `steps`, for the page's own layout. */
  page: "conversation" | "steps";
}>): React.JSX.Element {
  const { t } = useT();
  const say = useSay();
  const items = soFar(state);
  return (
    <div className="dw-flow dw-flow--guided" data-page={page}>
      <Aurora />
      <aside className="dw-flow__sidebar">
        <div className="dw-flow__brand-row">
          <LogoSymbol size={28} />
          <div className="dw-flow__brand-text">
            <span className="dw-flow__brand-name">{t("firstRun.chrome.brand")}</span>
            <span className="dw-flow__brand-step">{t("firstRun.chrome.settingUp", { step })}</span>
          </div>
        </div>
        <p className="dw-flow__overline">{t("firstRun.sidebar.overline")}</p>
        <ol className="dw-flow__items">
          {items.map((item, i) => (
            <SoFarItem
              key={item.label}
              state={item.state}
              label={t(item.label)}
              value={say(item.value)}
              last={i === items.length - 1}
              stateLabel={t(`firstRun.chat.soFar.state${item.state}`)}
            />
          ))}
        </ol>
        <div className="dw-flow__privacy">
          <p className="dw-flow__privacy-title">
            <Icon name="Shield" size={16} />
            {t("firstRun.chrome.privacyTitle")}
          </p>
          <p className="dw-flow__privacy-body">{t("firstRun.chrome.privacyBody")}</p>
        </div>
      </aside>
      <header className="dw-flow__title">
        <span className="dw-flow__title-main">{t("firstRun.chrome.title")}</span>
        <span className="dw-flow__title-sub">{subtitle}</span>
      </header>
      {toolbar}
      {children}
    </div>
  );
}

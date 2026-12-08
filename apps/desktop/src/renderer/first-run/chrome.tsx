import { catalogs, locales } from "@diwan/i18n";
import {
  CapsuleButton,
  Icon,
  type IconName,
  InlineAlert,
  LogoSymbol,
  LogoWordmark,
  SoFarItem,
  TextField,
  ToolbarControls,
  WindowBackdrop,
} from "@diwan/ui";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useCallback, useState } from "react";

import type { ControlPlaneStatus, FlowLayout } from "../../main/api.js";
import type { ThemePreference } from "../../main/preferences-schema.js";
import type { ControlPlaneStage } from "../../node/status.js";
import { useT } from "../i18n.js";
import { EASE_SMOOTH, SPRING_BOUNCY, SPRING_GENTLE, SPRING_SNAPPY } from "../motion.js";
import { useOptionalUiPrefs } from "../ui-prefs.js";
import type { FlowState, Step } from "./flow.js";
import { type Text, formatDays, soFar } from "./transcript.js";
import { canJumpToStep } from "./use-first-run.js";
import "./first-run.css";

/**
 * The window around every first-run screen (S12 v2, Figma 46:1596…54:22689): the Glow Window Backdrop,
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
 * bloom over the wordmark in the interface language. The Bloom gently floats and playfully spins
 * when hovered or clicked; the wordmark names the product for screen readers.
 */
export function BrandLogo({ className }: Readonly<{ className?: string }>): React.JSX.Element {
  const { t, locale } = useT();
  const [spins, setSpins] = useState(0);
  return (
    <div className={className === undefined ? "dw-brand-logo" : `dw-brand-logo ${className}`}>
      <motion.button
        type="button"
        className="dw-brand-logo__bloom"
        aria-label={t("firstRun.chrome.brand")}
        initial={{ scale: 0.72, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={SPRING_BOUNCY}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => {
          setSpins((count) => count + 1);
        }}
      >
        <motion.span
          className="dw-brand-logo__spin"
          initial={{ rotate: -36 }}
          animate={{ rotate: spins * 360 }}
          transition={SPRING_BOUNCY}
        >
          <motion.span
            className="dw-brand-logo__float"
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
          >
            <LogoSymbol variant="Color" size={96} />
          </motion.span>
        </motion.span>
      </motion.button>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: 0.08, ease: EASE_SMOOTH }}
      >
        <LogoWordmark language={locale} height={38} label={t("firstRun.chrome.brand")} />
      </motion.div>
    </div>
  );
}

const THEME_MODES: readonly { value: Exclude<ThemePreference, "system">; icon: IconName }[] = [
  { value: "light", icon: "Sun" },
  { value: "dark", icon: "Moon" },
];

/** Resolves the onboarding toggle to Light or Dark (system follows the OS until the owner picks). */
function resolvedTheme(theme: ThemePreference): "light" | "dark" {
  if (theme === "light" || theme === "dark") return theme;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Compact glass Light / Dark switcher shown alongside Locale during onboarding. */
function OnboardingThemeSwitch(): React.JSX.Element | null {
  const { t } = useT();
  const uiPrefs = useOptionalUiPrefs();
  if (uiPrefs === null) return null;
  const active = resolvedTheme(uiPrefs.prefs.theme);
  return (
    <div className="dw-flow__theme" role="radiogroup" aria-label={t("appearance.theme.label")}>
      {THEME_MODES.map(({ value, icon }) => {
        const checked = active === value;
        const label = t(`appearance.theme.${value}`);
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={label}
            title={label}
            className="dw-flow__theme-btn"
            data-active={checked || undefined}
            onClick={() => {
              void uiPrefs.setUiPrefs({ theme: value });
            }}
          >
            {checked && (
              <motion.span
                layoutId="onboarding-theme-pill"
                className="dw-flow__theme-pill"
                transition={SPRING_SNAPPY}
              />
            )}
            <span className="dw-flow__theme-icon" aria-hidden="true">
              <Icon name={icon} size={15} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Theme Switch · Locale Trigger, and the Layout Switch when onboarding pages are showing. */
export function FlowToolbar({
  layout,
  onLayout,
  showLayout = true,
}: Readonly<{
  layout: FlowLayout;
  onLayout: (layout: FlowLayout) => void;
  /** Conversation / Step by step — only on Welcome and guided pages, not on Skip setup. */
  showLayout?: boolean;
}>): React.JSX.Element {
  const { t, locale, setLocale } = useT();
  return (
    <div className="dw-flow__toolbar">
      <OnboardingThemeSwitch />
      <ToolbarControls
        {...(showLayout
          ? {
              layout,
              onLayoutChange: onLayout,
              layoutLabel: t("firstRun.chrome.layout"),
              conversationLabel: t("firstRun.chrome.conversation"),
              stepByStepLabel: t("firstRun.chrome.stepByStep"),
            }
          : {})}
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

/** A1 and Sign in: the centred brand column over the Glow Window Backdrop, with an optional footer line. */
export function BrandWindow({
  toolbar,
  footer,
  children,
}: Readonly<{
  toolbar: ReactNode;
  footer?: string;
  children: ReactNode;
}>): React.JSX.Element {
  return (
    <div className="dw-flow dw-flow--brand">
      <WindowBackdrop kind="glow" />
      {toolbar}
      <main className="dw-flow__brand">{children}</main>
      {footer !== undefined && footer !== "" ? <p className="dw-flow__footer">{footer}</p> : null}
    </div>
  );
}

function ServiceProgressCard({
  controlPlane,
  onRetry,
}: Readonly<{
  controlPlane: ControlPlaneStatus;
  onRetry?: (() => void) | undefined;
}>): React.JSX.Element | null {
  const { t } = useT();
  const phase = controlPlane.phase;
  if (phase === "stopped" || phase === "stopping") return null;

  const ready = phase === "ready" || phase === "degraded";
  const failed = phase === "failed";
  const stage: ControlPlaneStage = ready ? "ready" : (controlPlane.progress?.stage ?? "starting");
  const percent = ready ? 100 : Math.max(8, Math.min(96, controlPlane.progress?.percent ?? 20));
  const tone = failed ? "failed" : ready ? "ready" : "starting";

  let titleKey = "firstRun.sidebar.serviceTitle";
  if (ready) titleKey = "firstRun.sidebar.serviceReadyTitle";
  else if (failed) titleKey = "firstRun.sidebar.serviceFailedTitle";

  const detail =
    failed && controlPlane.error !== null
      ? t(controlPlane.error.messageKey)
      : t(`firstRun.sidebar.serviceStage.${stage}`);

  return (
    <motion.div
      className="dw-flow__service"
      data-tone={tone}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.97 }}
      transition={SPRING_GENTLE}
    >
      <div className="dw-flow__service-head">
        <span className="dw-flow__service-badge" aria-hidden="true">
          <AnimatePresence mode="wait" initial={false}>
            {failed ? (
              <motion.span
                key="failed"
                className="dw-flow__service-icon"
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1, x: [0, -3, 3, -2, 0] }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={{ duration: 0.36 }}
              >
                <Icon name="Alert" size={14} />
              </motion.span>
            ) : ready ? (
              <motion.span
                key="ready"
                className="dw-flow__service-icon"
                initial={{ scale: 0.35, rotate: -30, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={SPRING_BOUNCY}
              >
                <Icon name="Check" size={14} />
              </motion.span>
            ) : (
              <motion.span
                key="starting"
                className="dw-flow__service-orb"
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={SPRING_SNAPPY}
              >
                <motion.span
                  className="dw-flow__service-halo"
                  animate={{ scale: [1, 2.2], opacity: [0.55, 0] }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }}
                />
                <span className="dw-flow__service-dot" />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <span className="dw-flow__service-title">{t(titleKey)}</span>
        {!failed && !ready && (
          <motion.span
            key={percent}
            className="dw-flow__service-pct"
            initial={{ opacity: 0.65, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            {t("firstRun.sidebar.serviceProgress", { percent })}
          </motion.span>
        )}
      </div>
      {!failed && (
        <div
          className="dw-flow__service-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label={t(titleKey)}
        >
          <motion.div
            className="dw-flow__service-fill"
            initial={false}
            animate={{ width: `${String(percent)}%` }}
            transition={SPRING_GENTLE}
          >
            {!ready && (
              <motion.span
                className="dw-flow__service-sheen"
                animate={{ x: ["-100%", "200%"] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
              />
            )}
          </motion.div>
        </div>
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={detail}
          className="dw-flow__service-detail"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: EASE_SMOOTH }}
        >
          {detail}
        </motion.p>
      </AnimatePresence>
      {failed && onRetry !== undefined && (
        <div className="dw-flow__service-actions">
          <CapsuleButton variant="Glass" size="MD" onClick={onRetry}>
            {t("controlPlane.action.retry")}
          </CapsuleButton>
        </div>
      )}
    </motion.div>
  );
}

const SIDEBAR_STEPS: readonly Step[] = ["where", "owner", "about", "workspace"];

/**
 * Minimal 1-field quick personal start screen when the owner chooses “Skip setup”: asks only
 * what Diwan should call them, applies local defaults on this Mac, and enters the workspace.
 */
export function QuickSkipView({
  toolbar,
  initialName,
  busy,
  error,
  controlPlane,
  onSubmit,
  onBack,
  onRetryControlPlane,
}: Readonly<{
  toolbar: ReactNode;
  initialName: string;
  busy: boolean;
  error: string | null;
  controlPlane: ControlPlaneStatus | null;
  onSubmit: (name: string) => void;
  /** Leaves Skip setup and keeps the typed name in the flow. */
  onBack: (name: string) => void;
  onRetryControlPlane: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  const [name, setName] = useState(initialName);
  // Wait until This Mac is ready (or leave the card when nothing has started yet).
  const serviceBlocking =
    controlPlane !== null &&
    controlPlane.phase !== "ready" &&
    controlPlane.phase !== "degraded" &&
    controlPlane.phase !== "stopped" &&
    controlPlane.phase !== "stopping";
  const nameReady = name.trim() !== "";
  const serviceReady =
    controlPlane === null ||
    controlPlane.phase === "ready" ||
    controlPlane.phase === "degraded" ||
    controlPlane.phase === "stopped" ||
    controlPlane.phase === "stopping";
  const canStart = nameReady && !busy && !serviceBlocking;
  return (
    <BrandWindow toolbar={toolbar}>
      <motion.form
        className="dw-flow__skip-view"
        noValidate
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_GENTLE}
        onSubmit={(event) => {
          event.preventDefault();
          if (canStart) onSubmit(name.trim());
        }}
      >
        <BrandLogo />
        <h1 className="dw-flow__skip-title">{t("firstRun.skip.title")}</h1>
        <p className="dw-flow__skip-lead">{t("firstRun.skip.lead")}</p>
        <div className="dw-flow__skip-field">
          <TextField
            label={t("firstRun.skip.nameLabel")}
            placeholder={t("firstRun.skip.namePlaceholder")}
            value={name}
            disabled={busy}
            autoFocus
            autoComplete="name"
            onChange={(event) => {
              setName(event.currentTarget.value);
            }}
          />
        </div>
        {error !== null && <InlineAlert tone="Error" title={t(error)} />}
        {controlPlane !== null && (
          <div className="dw-flow__skip-service">
            <ServiceProgressCard controlPlane={controlPlane} onRetry={onRetryControlPlane} />
          </div>
        )}
        <div className="dw-flow__skip-actions">
          <CapsuleButton
            type="submit"
            variant="Prominent"
            size="LG"
            shortcut="↵"
            disabled={!canStart}
            loading={busy}
            loadingLabel={t("firstRun.skip.starting")}
          >
            {t("firstRun.skip.start")}
          </CapsuleButton>
          {!busy && serviceReady && !nameReady && (
            <p className="dw-flow__skip-need-name">{t("firstRun.skip.needName")}</p>
          )}
          <CapsuleButton
            variant="Plain"
            size="MD"
            disabled={busy}
            onClick={() => {
              onBack(name.trim());
            }}
          >
            {t("firstRun.skip.customiseSetup")}
          </CapsuleButton>
        </div>
      </motion.form>
    </BrandWindow>
  );
}

/**
 * A2–B3b: the floating glass sidebar (the brand, "So far" with the owner's answers, live local
 * service progress when running on this Mac, and the callout card), the window title ("Set up the
 * app" and the time left) and the page.
 */
export function GuidedWindow({
  toolbar,
  state,
  step,
  subtitle,
  children,
  page,
  controlPlane,
  onRetryControlPlane,
  onGoToStep,
  onSkipSetup,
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
  /** Background local service status shown in the sidebar when setting up on this Mac. */
  controlPlane?: ControlPlaneStatus | null;
  onRetryControlPlane?: () => void;
  /** Lets the owner click a completed sidebar step to jump back and edit it. */
  onGoToStep?: (target: Step) => void;
  /** Opens quick personal setup (name + smart local defaults). */
  onSkipSetup?: () => void;
}>): React.JSX.Element {
  const { t } = useT();
  const say = useSay();
  const [sidebarSpins, setSidebarSpins] = useState(0);
  const items = soFar(state);
  const showService =
    state.where === "this_mac" && controlPlane !== null && controlPlane !== undefined;
  const serviceStarting = showService && controlPlane.phase === "starting";
  return (
    <div className="dw-flow dw-flow--guided" data-page={page}>
      <WindowBackdrop kind="glow" />
      <aside className="dw-flow__sidebar">
        <div className="dw-flow__brand-row">
          <motion.button
            type="button"
            className="dw-flow__brand-mark"
            aria-label={t("firstRun.chrome.brand")}
            initial={false}
            animate={{ scale: 1 }}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={() => {
              setSidebarSpins((count) => count + 1);
            }}
          >
            <motion.span
              className="dw-flow__brand-mark-spin"
              animate={serviceStarting ? { rotate: 360 } : { rotate: sidebarSpins * 360 }}
              transition={
                serviceStarting ? { duration: 10, repeat: Infinity, ease: "linear" } : SPRING_BOUNCY
              }
            >
              <LogoSymbol size={28} />
            </motion.span>
          </motion.button>
          <div className="dw-flow__brand-text">
            <span className="dw-flow__brand-name">{t("firstRun.chrome.brand")}</span>
            <motion.span
              key={step}
              className="dw-flow__brand-step"
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: EASE_SMOOTH }}
            >
              {t("firstRun.chrome.settingUp", { step })}
            </motion.span>
          </div>
        </div>
        <p className="dw-flow__overline">{t("firstRun.sidebar.overline")}</p>
        <ol className="dw-flow__items">
          {items.map((item, i) => {
            const targetStep = SIDEBAR_STEPS[i];
            const label = t(item.label);
            const jumpable =
              onGoToStep !== undefined &&
              targetStep !== undefined &&
              item.state === "Done" &&
              canJumpToStep(state, targetStep);
            return (
              <SoFarItem
                key={item.label}
                state={item.state}
                label={label}
                value={say(item.value)}
                last={i === items.length - 1}
                stateLabel={t(`firstRun.chat.soFar.state${item.state}`)}
                {...(jumpable
                  ? {
                      onSelect: () => {
                        onGoToStep(targetStep);
                      },
                      selectLabel: t("firstRun.sidebar.editStep", { step: label }),
                    }
                  : {})}
              />
            );
          })}
        </ol>
        <AnimatePresence initial={false}>
          {showService && (
            <ServiceProgressCard
              key="service-progress"
              controlPlane={controlPlane}
              onRetry={onRetryControlPlane}
            />
          )}
        </AnimatePresence>
        <div className="dw-flow__privacy">
          <p className="dw-flow__privacy-title">
            <motion.span
              className="dw-flow__privacy-icon"
              whileHover={{ rotate: 20, scale: 1.18 }}
              transition={SPRING_BOUNCY}
            >
              <Icon name="Sparkle" size={16} />
            </motion.span>
            {t("firstRun.chrome.privacyTitle")}
          </p>
          <p className="dw-flow__privacy-body">{t("firstRun.chrome.privacyBody")}</p>
        </div>
        {onSkipSetup !== undefined && state.where !== "server" && !state.busy && (
          <div className="dw-flow__sidebar-skip">
            <CapsuleButton variant="Plain" size="MD" onClick={onSkipSetup}>
              {t("firstRun.skip.action")}
            </CapsuleButton>
          </div>
        )}
      </aside>
      <header className="dw-flow__title">
        <span className="dw-flow__title-main">{t("firstRun.chrome.title")}</span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={subtitle}
            className="dw-flow__title-sub"
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.18, ease: EASE_SMOOTH }}
          >
            {subtitle}
          </motion.span>
        </AnimatePresence>
      </header>
      {toolbar}
      {children}
    </div>
  );
}

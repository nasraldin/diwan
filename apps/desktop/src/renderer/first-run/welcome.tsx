import { CapsuleButton, Icon } from "@diwan/ui";
import { motion } from "motion/react";

import type { FlowLayout } from "../../main/api.js";
import { useT } from "../i18n.js";
import { EASE_SMOOTH, SPRING_SNAPPY } from "../motion.js";
import { BrandLogo, BrandWindow } from "./chrome.js";
import type { LayoutProps } from "./first-run.js";
import { useFlowKeys } from "./keys.js";
import "./steps.css";

/**
 * A1 · Welcome (Figma 46:1596): the pure-brand screen, no card. Both layouts offer two answers
 * (↵ Let’s start, 2 I already have a server) and the toolbar holds the language menu. The
 * Prominent button has focus on arrival, as the Keyboard focus frames show.
 */
export function Welcome({
  state,
  actions,
  toolbar,
  layout,
  onSkipSetup,
}: LayoutProps & { layout: FlowLayout }): React.JSX.Element {
  const { t } = useT();
  const haveServer = () => {
    actions.dispatch({ type: "choose_where", where: "server" });
    actions.start();
  };
  useFlowKeys((key, event) => {
    if (state.step !== "welcome") return;
    if (key.kind === "enter" || key.kind === "submit") {
      event.preventDefault();
      actions.start();
    } else if (key.digit === 2) {
      event.preventDefault();
      haveServer();
    }
  });

  const actionRow = (
    <motion.div
      className="dw-fr-welcome__actions"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...SPRING_SNAPPY, delay: 0.16 }}
    >
      <CapsuleButton variant="Prominent" size="LG" shortcut="↵" autoFocus onClick={actions.start}>
        {t("firstRun.welcome.start")}
      </CapsuleButton>
      <CapsuleButton variant="Glass" size="LG" shortcut="2" onClick={haveServer}>
        {t("firstRun.welcome.haveServer")}
      </CapsuleButton>
      {onSkipSetup !== undefined && (
        <CapsuleButton variant="Plain" size="LG" onClick={onSkipSetup}>
          {t("firstRun.skip.action")}
        </CapsuleButton>
      )}
    </motion.div>
  );

  if (layout === "conversation") {
    return (
      <BrandWindow toolbar={toolbar}>
        <div className="dw-fr-welcome" data-layout="conversation">
          <BrandLogo />
          <motion.h1
            className="dw-fr-welcome__hero"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.08, ease: EASE_SMOOTH }}
          >
            {t("firstRun.welcome.hero", { assistant: t("assistant.name") })}
          </motion.h1>
          <motion.p
            className="dw-fr-welcome__lead"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.12, ease: EASE_SMOOTH }}
          >
            {t("firstRun.welcome.lead")}
          </motion.p>
          {actionRow}
          <motion.p
            className="dw-fr-welcome__hint"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: 0.24, ease: EASE_SMOOTH }}
          >
            <Icon name="List" size={14} />
            <span>{t("firstRun.welcome.hintConversation")}</span>
          </motion.p>
        </div>
      </BrandWindow>
    );
  }
  return (
    <BrandWindow toolbar={toolbar}>
      <div className="dw-fr-welcome" data-layout="steps">
        <BrandLogo />
        <motion.p
          className="dw-fr-welcome__overline"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, delay: 0.06, ease: EASE_SMOOTH }}
        >
          {t("firstRun.welcome.overline")}
        </motion.p>
        <motion.h1
          className="dw-fr-welcome__hero"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.09, ease: EASE_SMOOTH }}
        >
          {t("firstRun.welcome.heroSteps")}
        </motion.h1>
        <motion.p
          className="dw-fr-welcome__lead"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.13, ease: EASE_SMOOTH }}
        >
          {t("firstRun.welcome.lead")}
        </motion.p>
        {actionRow}
        <motion.p
          className="dw-fr-welcome__hint"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.24, ease: EASE_SMOOTH }}
        >
          <Icon name="Message" size={14} />
          <span>{t("firstRun.welcome.hintSteps")}</span>
        </motion.p>
      </div>
    </BrandWindow>
  );
}

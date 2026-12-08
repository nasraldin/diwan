import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { ConnectionState, ControlPlaneStatus, FlowLayout } from "../../main/api.js";
import { useT } from "../i18n.js";
import { EASE_SMOOTH, SCREEN_TRANSITION } from "../motion.js";
import { FlowToolbar, GuidedWindow, QuickSkipView, timeLeftKey } from "./chrome.js";
import { ConversationLayout } from "./conversation-layout.js";
import { type FlowState, STEP_NUMBER, stepIndex } from "./flow.js";
import { localisedSuggestion } from "./forms.js";
import { StepsLayout } from "./steps-layout.js";
import type { Aside } from "./transcript.js";
import { useFirstRun } from "./use-first-run.js";
import { Welcome } from "./welcome.js";

/** What both layouts get: the flow, its actions, and the app state they show. */
export interface LayoutProps {
  state: FlowState;
  actions: ReturnType<typeof useFirstRun>[1];
  toolbar: React.JSX.Element;
  controlPlane: ControlPlaneStatus | null;
  connection: ConnectionState;
  /** A2 server "Sign in instead": the server already has an owner. */
  onSignIn: () => void;
  /** Quick personal start: ask only for a name and apply smart local defaults. */
  onSkipSetup?: () => void;
  /**
   * When false, only the page is returned. First run keeps one window chrome mounted
   * so switching Conversation and Step by step does not replay the whole window.
   */
  shell?: boolean;
}

/**
 * First run S12 (A1 → B3b). One flow state, rendered as a Conversation (default) or Step by
 * step; switching layouts keeps every answer.
 */
export function FirstRun({
  initial,
  layout,
  onLayout,
  controlPlane,
  connection,
  onDone,
  onSignIn,
}: Readonly<{
  initial: FlowState;
  layout: FlowLayout;
  onLayout: (layout: FlowLayout) => void;
  controlPlane: ControlPlaneStatus | null;
  connection: ConnectionState;
  onDone: () => void;
  onSignIn: () => void;
}>): React.JSX.Element {
  let place: string | null = null;
  if (connection.kind === "this_mac") place = "this_mac";
  else if (connection.kind === "server") place = connection.url;
  const [state, actions] = useFirstRun(initial, { controlPlane, onWorkspace: onDone, place });
  const [asides, setAsides] = useState<readonly Aside[]>([]);
  const [skipOpen, setSkipOpen] = useState(false);
  const { locale, t } = useT();
  const { dispatch } = actions;
  const addAside = useCallback((entry: Aside) => {
    setAsides((current) => [...current, entry]);
  }, []);

  // Conversation is a continuous log up to the furthest step reached: if the owner switched from
  // Step by step (after clicking Back without changing an earlier choice) or resumed from Welcome,
  // jump back to the furthest step so the full history stays intact.
  const prevRef = useRef({ layout, step: state.step });
  const cameFromStepsOrWelcome =
    prevRef.current.layout === "step-by-step" || prevRef.current.step === "welcome";
  const needsResume =
    layout === "conversation" &&
    state.step !== "welcome" &&
    cameFromStepsOrWelcome &&
    stepIndex(state.furthestStep) > stepIndex(state.step);
  useEffect(() => {
    prevRef.current = { layout, step: state.step };
    if (needsResume) dispatch({ type: "resume_furthest" });
  }, [layout, state.step, needsResume, dispatch]);

  // B1c after a restart has no codes: new ones replace those never confirmed, asked for once
  // (a failure offers Try again; a sign-in too old asks for the password, then retries).
  const codesAsked = useRef(false);
  const needCodes = state.step === "recovery" && state.recoveryCodes.length === 0;
  useEffect(() => {
    if (!needCodes || codesAsked.current) return;
    codesAsked.current = true;
    void actions.loadCodes();
  }, [needCodes, actions]);

  // A suggested workspace name follows the language until the owner writes their own, in
  // both layouts and on every step (B3b shows no name field).
  const name = state.workspace.name;
  useEffect(() => {
    if (state.busy) return;
    const next = localisedSuggestion(name, locale);
    if (next !== null) dispatch({ type: "workspace", change: { name: next } });
  }, [locale, name, state.busy, dispatch]);

  const toolbar = <FlowToolbar layout={layout} onLayout={onLayout} showLayout={!skipOpen} />;
  const viewState = needsResume ? { ...state, step: state.furthestStep, error: null } : state;
  const openSkip = useCallback(() => {
    setSkipOpen(true);
  }, []);
  const props: LayoutProps = {
    state: viewState,
    actions,
    toolbar,
    controlPlane,
    connection,
    onSignIn,
    onSkipSetup: openSkip,
  };
  let viewKey: string;
  let screen: React.JSX.Element;
  if (skipOpen) {
    viewKey = "quick-skip";
    const initialName = state.owner.preferredName.trim() || state.owner.fullName.trim();
    screen = (
      <QuickSkipView
        toolbar={toolbar}
        initialName={initialName}
        busy={state.busy}
        error={state.error}
        controlPlane={controlPlane}
        onSubmit={(displayName) => {
          void actions.quickStart(displayName, t("firstRun.workspace.suggestHome"));
        }}
        onBack={(displayName) => {
          if (displayName !== "") {
            // Keep exactly what they typed so Customise setup and a later Skip restore it.
            dispatch({ type: "owner_field", field: "fullName", value: displayName });
            dispatch({ type: "owner_field", field: "preferredName", value: displayName });
          }
          setSkipOpen(false);
        }}
        onRetryControlPlane={() => {
          void actions.retryControlPlane();
        }}
      />
    );
  } else if (state.step === "welcome") {
    viewKey = `welcome-${layout}`;
    screen = <Welcome {...props} layout={layout} />;
  } else {
    // One chrome for both layouts. Only the page crossfades, so the sidebar,
    // toolbar and backdrop stay put.
    viewKey = "guided";
    const stepNo = Math.max(1, STEP_NUMBER[viewState.step]);
    const page = layout === "conversation" ? "conversation" : "steps";
    screen = (
      <GuidedWindow
        toolbar={toolbar}
        step={stepNo}
        subtitle={t(timeLeftKey(stepNo))}
        state={viewState}
        page={page}
        controlPlane={controlPlane}
        onRetryControlPlane={() => {
          void actions.retryControlPlane();
        }}
        onGoToStep={actions.goToStep}
        onSkipSetup={openSkip}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={layout}
            className="dw-guided-page"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: EASE_SMOOTH }}
          >
            {layout === "conversation" ? (
              <ConversationLayout {...props} shell={false} asides={asides} onAside={addAside} />
            ) : (
              <StepsLayout {...props} shell={false} />
            )}
          </motion.div>
        </AnimatePresence>
      </GuidedWindow>
    );
  }
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={viewKey}
        className="dw-motion-screen"
        initial={{ opacity: 0, scale: 0.985, filter: "blur(6px)" }}
        animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
        exit={{ opacity: 0, scale: 0.99, filter: "blur(4px)" }}
        transition={SCREEN_TRANSITION}
      >
        {screen}
      </motion.div>
    </AnimatePresence>
  );
}

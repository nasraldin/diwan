import { CapsuleButton, InlineAlert, PanelHeader } from "@diwan/ui";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useId, useRef } from "react";

import type { ControlPlaneStatus } from "../../main/api.js";
import { useT } from "../i18n.js";
import { SPRING_GENTLE, STEP_TRANSITION, focusNextEmptyInput } from "../motion.js";
import type { FlowState } from "./flow.js";
import {
  AboutFields,
  ControlPlaneFailed,
  FreedomBody,
  OwnerFields,
  RecoveryBody,
  TouchIdBody,
  WorkspaceFields,
  aboutProblem,
  ownerReady,
} from "./forms.js";
import { type FirstRunActions, backTarget } from "./use-first-run.js";
import { flowOwnsKey } from "./keys.js";

/** Whether the inspector panel is open: B1 once the name is given, then B1b … B3b (not A2). */
export function hasPanel(state: FlowState): boolean {
  switch (state.step) {
    case "owner":
      return state.nameGiven;
    case "touch_id":
    case "recovery":
    case "about":
    case "workspace":
    case "freedom":
      return true;
    case "welcome":
    case "where":
    case "done":
      return false;
  }
}

/** A footer button of the panel. */
interface PanelAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
}

interface PanelContent {
  title: string;
  description: string;
  body: ReactNode;
  /** The Prominent action (↵ in fields or ⌘↵ anywhere). */
  primary: PanelAction;
  /** A Glass action at the start of the footer (Skip for now, Customise later). */
  secondary?: PanelAction;
}

/**
 * The Conversation's inspector panel (“Opened by Diwan”, Figma 49:7805 … 53:18269): the form of
 * the current step, opened beside the chat, with its Prominent action on ↵ (inside form fields)
 * and ⌘↵ (anywhere). The form bodies are the ones the Step-by-step pages use (`forms.tsx`,
 * `variant="panel"`). It has no close button: the step needs the form, and closing it has no
 * defined meaning (an owner question).
 */
export function ConversationPanel({
  state,
  actions,
  controlPlane,
}: Readonly<{
  state: FlowState;
  actions: FirstRunActions;
  /** B1 on this Mac starts the local service in the background; failed shows an inline alert. */
  controlPlane: ControlPlaneStatus | null;
}>): React.JSX.Element | null {
  const { t, dir } = useT();
  const titleId = useId();
  const content = panelContent(state, actions, t, controlPlane);

  const primary = useRef<PanelAction | null>(null);
  primary.current = content?.primary ?? null;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || (!event.metaKey && !event.ctrlKey) || event.defaultPrevented) {
        return;
      }
      if (!flowOwnsKey(event)) return;
      const action = primary.current;
      if (action === null || action.disabled === true || action.loading === true) return;
      event.preventDefault();
      action.onClick();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // B1 opens once the name is given: focus moves to its first empty field, so typing goes on
  // there and a screen reader reads that field's label.
  const section = useRef<HTMLElement>(null);
  const step = state.step;
  useEffect(() => {
    if (step !== "owner") return;
    const fields = section.current?.querySelectorAll<HTMLInputElement>("input:not(:disabled)");
    const empty = Array.from(fields ?? []).find((field) => field.value === "");
    empty?.focus();
  }, [step]);

  if (content === null) return null;
  const { secondary } = content;
  const canBack = backTarget(state) !== undefined;
  // B1b shows its own refusals (TouchIdBody); B1 shows the form's refusal under the fields.
  const showError = state.error !== null && state.step !== "touch_id";
  const slideX = dir === "rtl" ? -40 : 40;
  const stepSlide = dir === "rtl" ? -24 : 24;
  const canSubmit = content.primary.disabled !== true && content.primary.loading !== true;

  const submit = () => {
    if (canSubmit) content.primary.onClick();
  };

  return (
    <motion.section
      ref={section}
      className="dw-chat-panel"
      aria-labelledby={titleId}
      initial={{ opacity: 0, x: slideX, scale: 0.985 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: slideX * 0.7, scale: 0.985 }}
      transition={SPRING_GENTLE}
    >
      <form
        className="dw-chat-panel__form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        onKeyDown={(event) => {
          if (
            event.key !== "Enter" ||
            event.metaKey ||
            event.ctrlKey ||
            event.altKey ||
            event.shiftKey ||
            event.nativeEvent.isComposing ||
            event.defaultPrevented
          ) {
            return;
          }
          if (!(event.target instanceof HTMLInputElement)) return;
          if (["button", "submit", "reset", "radio", "checkbox"].includes(event.target.type)) {
            return;
          }
          event.preventDefault();
          if (canSubmit) submit();
          else focusNextEmptyInput(section.current, event.target);
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={state.step}
            className="dw-chat-panel__step"
            initial={{ opacity: 0, x: stepSlide, filter: "blur(4px)" }}
            animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, x: -stepSlide * 0.5, filter: "blur(3px)" }}
            transition={STEP_TRANSITION}
          >
            <PanelHeader
              overline={t("firstRun.chat.panelOverline")}
              title={content.title}
              description={content.description}
              titleId={titleId}
            />
            <div className="dw-chat-panel__body">
              {content.body}
              {showError && state.error !== null && (
                <InlineAlert tone="Error" title={t(state.error)} />
              )}
            </div>
          </motion.div>
        </AnimatePresence>
        <div
          className="dw-chat-panel__footer"
          data-split={canBack || secondary !== undefined || undefined}
        >
          {canBack && (
            <CapsuleButton
              variant="Glass"
              size="LG"
              icon={dir === "rtl" ? "Arrow Right" : "Arrow Left"}
              className="dw-chat-panel__back"
              disabled={state.busy}
              onClick={actions.back}
            >
              {t("firstRun.steps.back")}
            </CapsuleButton>
          )}
          <div className="dw-chat-panel__actions">
            {secondary !== undefined && (
              <CapsuleButton
                variant="Glass"
                size="LG"
                disabled={secondary.disabled}
                onClick={secondary.onClick}
              >
                {secondary.label}
              </CapsuleButton>
            )}
            <CapsuleButton
              type="submit"
              variant="Prominent"
              size="LG"
              shortcut="⌘↵"
              disabled={content.primary.disabled}
              loading={content.primary.loading ?? false}
              {...(content.primary.loadingLabel === undefined
                ? {}
                : { loadingLabel: content.primary.loadingLabel })}
            >
              {content.primary.label}
            </CapsuleButton>
          </div>
        </div>
      </form>
    </motion.section>
  );
}

/** Title, description, body and actions of the panel for this step. */
function panelContent(
  state: FlowState,
  actions: FirstRunActions,
  t: (key: string, values?: Record<string, unknown>) => string,
  controlPlane: ControlPlaneStatus | null,
): PanelContent | null {
  const continueLabel = t("firstRun.steps.continue");
  const name = state.workspace.name.trim();
  switch (state.step) {
    case "owner": {
      return {
        title: t("firstRun.owner.title"),
        description: t("firstRun.owner.panelDescription"),
        body: (
          <>
            <OwnerFields state={state} actions={actions} variant="panel" />
            <ControlPlaneFailed
              controlPlane={controlPlane}
              onRetry={() => {
                void actions.retryControlPlane();
              }}
            />
          </>
        ),
        primary: {
          label: continueLabel,
          disabled: !ownerReady(state),
          loading: state.busy,
          loadingLabel: t("firstRun.owner.creating"),
          onClick: () => {
            void actions.createOwner();
          },
        },
      };
    }
    case "touch_id": {
      const body = <TouchIdBody state={state} actions={actions} variant="panel" />;
      const header = {
        title: t("firstRun.touchId.title"),
        description: t("firstRun.touchId.panelDescription"),
        body,
      };
      if (state.touchId === "unavailable") {
        return {
          ...header,
          primary: { label: continueLabel, onClick: () => void actions.skipTouchId() },
        };
      }
      return {
        ...header,
        secondary: { label: t("firstRun.touchId.skip"), onClick: () => void actions.skipTouchId() },
        primary: {
          label: t(
            state.touchId === "cancelled" ? "firstRun.touchId.tryAgain" : "firstRun.touchId.setUp",
          ),
          loading: state.touchId === "waiting",
          loadingLabel: t("firstRun.touchId.touchSensor"),
          onClick: () => {
            void actions.setUpTouchId();
          },
        },
      };
    }
    case "recovery":
      return {
        title: t("firstRun.recovery.title"),
        description: t("firstRun.recovery.panelDescription", { count: state.recoveryCodes.length }),
        body: <RecoveryBody state={state} actions={actions} variant="panel" />,
        primary: {
          label: continueLabel,
          disabled: !state.codesSaved,
          onClick: () => {
            void actions.confirmCodes();
          },
        },
      };
    case "about": {
      const preferred = state.owner.preferredName.trim();
      return {
        title:
          preferred === ""
            ? t("firstRun.about.titleNoName")
            : t("firstRun.about.title", { name: preferred }),
        description: t("firstRun.about.panelDescription"),
        body: <AboutFields state={state} actions={actions} variant="panel" />,
        primary: {
          label: continueLabel,
          disabled: aboutProblem(state.about) !== null,
          loading: state.busy,
          loadingLabel: t("firstRun.steps.working"),
          onClick: () => {
            void actions.saveAbout();
          },
        },
      };
    }
    case "workspace":
      return {
        title: t("firstRun.workspace.panelTitle"),
        description: t("firstRun.workspace.panelDescription"),
        body: <WorkspaceFields state={state} actions={actions} variant="panel" />,
        primary: {
          label: continueLabel,
          disabled: name === "",
          onClick: () => {
            actions.dispatch({ type: "go", step: "freedom" });
          },
        },
      };
    case "freedom": {
      // “Customise later” creates the workspace with the chosen preset as it is.
      const create = () => {
        void actions.createWorkspace();
      };
      return {
        title: t("firstRun.freedom.panelTitle"),
        description: t("firstRun.freedom.panelDescription", { name }),
        body: <FreedomBody state={state} actions={actions} variant="panel" />,
        secondary: {
          label: t("firstRun.freedom.customiseLater"),
          disabled: state.busy,
          onClick: create,
        },
        primary: {
          label: t("firstRun.freedom.create", { name }),
          disabled: name === "",
          loading: state.busy,
          loadingLabel: state.ownerDeferred
            ? t("firstRun.sidebar.serviceFinishing")
            : t("firstRun.workspace.creating", { name }),
          onClick: create,
        },
      };
    }
    case "welcome":
    case "where":
    case "done":
      return null;
  }
}

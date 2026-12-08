import type { PresetId } from "@diwan/contracts";
import {
  CapsuleButton,
  ChoiceCard,
  ChoiceCardGroup,
  FieldStatus,
  type FieldStatusState,
  type IconName,
  InlineAlert,
  TextField,
} from "@diwan/ui";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";

import type { ControlPlaneStatus } from "../../main/api.js";
import { useT } from "../i18n.js";
import { STEP_TRANSITION, focusNextEmptyInput } from "../motion.js";
import { GuidedWindow, timeLeftKey } from "./chrome.js";
import type { LayoutProps } from "./first-run.js";
import { type FlowState, STEP_NUMBER, type ServerStatus, stepIndex } from "./flow.js";
import { backTarget } from "./use-first-run.js";
import {
  AboutFields,
  ControlPlaneFailed,
  FreedomBody,
  OwnerFields,
  PRESETS,
  RecoveryBody,
  TouchIdBody,
  WorkspaceFields,
  aboutProblem,
  ownerReady,
} from "./forms.js";
import { type FlowKey, useFlowKeys } from "./keys.js";
import "./steps.css";

type Translate = (key: string, values?: Record<string, unknown>) => string;

/** Field Status of the A2 server check, or null while nothing was checked. */
export function serverStatusLine(
  server: ServerStatus,
): { state: FieldStatusState; key: string } | null {
  switch (server.state) {
    case "idle":
      return null;
    case "checking":
      return { state: "Checking", key: "firstRun.server.statusChecking" };
    case "reachable":
      return { state: "Success", key: "firstRun.server.statusReachable" };
    case "taken":
      return { state: "Taken", key: "firstRun.server.statusTaken" };
    case "unreachable":
      return { state: "Error", key: `firstRun.server.error.${server.code}` };
  }
}

interface Button {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
}

interface Page {
  overline: string;
  title: string;
  lead: string;
  body: ReactNode;
  primary: Button;
  /** A Glass button before the primary (Skip for now, Fine-tune actions). */
  secondary?: Button;
  /** A caption before the actions. */
  hint?: string;
  /** Digit keys 1–9 for the page's choices. */
  onDigit?: (digit: number) => void;
}

const FREEDOM_CARDS: Record<PresetId, IconName> = {
  supervised: "Shield",
  balanced: "Agent",
  autopilot: "Rocket",
};

/**
 * Step by step (S12 v2, Figma 47:4817 … 53:25609): A2 → B3b as pages beside the Step Items,
 * each with its overline, title and lead, the step's form, and a footer with Back, a hint and
 * the Prominent action (⌘↵). Renders the flow state and calls the flow's actions only.
 */
export function StepsLayout({
  state,
  actions,
  toolbar,
  controlPlane,
  onSignIn,
  onSkipSetup,
}: Readonly<LayoutProps>): React.JSX.Element {
  const { t, dir } = useT();
  const titleId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [pending, setPending] = useState(false);
  const { step } = state;
  const current = STEP_NUMBER[step];
  const prevStepRef = useRef(step);
  const forward = stepIndex(step) >= stepIndex(prevStepRef.current);
  useEffect(() => {
    prevStepRef.current = step;
  }, [step]);

  // A new step: its title takes focus, so a screen reader announces where the owner is.
  useEffect(() => {
    titleRef.current?.focus();
  }, [step]);

  const run = (task: () => Promise<void>) => {
    setPending(true);
    task()
      .catch(() => {
        actions.dispatch({ type: "error", key: "error.internal" });
      })
      .finally(() => {
        setPending(false);
      });
  };

  const page = pageFor(state, actions, { t, controlPlane, pending, run, onSignIn });
  const canSubmit = page.primary.disabled !== true && page.primary.loading !== true;

  useFlowKeys((key: FlowKey, event) => {
    if (key.kind === "submit" || key.kind === "enter") {
      event.preventDefault();
      if (canSubmit) page.primary.onClick();
    } else if (page.onDigit !== undefined) {
      event.preventDefault();
      page.onDigit(key.digit);
    }
  });

  const subtitle = t(timeLeftKey(current));
  const showError = state.error !== null && step !== "touch_id";
  const canBack = backTarget(state) !== undefined;
  const slideOffset = (forward ? 36 : -36) * (dir === "rtl" ? -1 : 1);

  return (
    <GuidedWindow
      toolbar={toolbar}
      step={Math.max(current, 1)}
      subtitle={subtitle}
      state={state}
      page="steps"
      controlPlane={controlPlane}
      onRetryControlPlane={() => {
        void actions.retryControlPlane();
      }}
      onGoToStep={actions.goToStep}
      {...(onSkipSetup === undefined ? {} : { onSkipSetup })}
    >
      <form
        ref={formRef}
        className="dw-fr-page"
        aria-labelledby={titleId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) page.primary.onClick();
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
          if (canSubmit) page.primary.onClick();
          else focusNextEmptyInput(formRef.current, event.target);
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            className="dw-fr-page__content"
            initial={{ opacity: 0, x: slideOffset, filter: "blur(4px)" }}
            animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, x: -slideOffset * 0.55, filter: "blur(3px)" }}
            transition={STEP_TRANSITION}
          >
            <header className="dw-fr-page__header">
              <p className="dw-fr-page__overline">{page.overline}</p>
              <h1 ref={titleRef} id={titleId} className="dw-fr-page__title" tabIndex={-1}>
                {page.title}
              </h1>
              <p className="dw-fr-page__lead">{page.lead}</p>
            </header>
            <div className="dw-fr-page__body" data-step={step}>
              {page.body}
              {showError && <InlineAlert tone="Error" title={t(state.error ?? "")} />}
            </div>
          </motion.div>
        </AnimatePresence>
        <footer className="dw-fr-page__footer">
          {canBack && (
            <CapsuleButton
              variant="Glass"
              size="LG"
              icon={dir === "rtl" ? "Arrow Right" : "Arrow Left"}
              className="dw-fr-page__back"
              disabled={state.busy || pending}
              onClick={actions.back}
            >
              {t("firstRun.steps.back")}
            </CapsuleButton>
          )}
          <div className="dw-fr-page__actions">
            {page.hint !== undefined && <p className="dw-fr-page__hint">{page.hint}</p>}
            {page.secondary !== undefined && (
              <CapsuleButton
                variant="Glass"
                size="LG"
                disabled={page.secondary.disabled === true}
                onClick={page.secondary.onClick}
              >
                {page.secondary.label}
              </CapsuleButton>
            )}
            <CapsuleButton
              type="submit"
              variant="Prominent"
              size="LG"
              shortcut="⌘↵"
              disabled={page.primary.disabled === true}
              loading={page.primary.loading === true}
              {...(page.primary.loadingLabel === undefined
                ? {}
                : { loadingLabel: page.primary.loadingLabel })}
            >
              {page.primary.label}
            </CapsuleButton>
          </div>
        </footer>
      </form>
    </GuidedWindow>
  );
}

/** Each step's page: copy, body and buttons. */
function pageFor(
  state: FlowState,
  actions: LayoutProps["actions"],
  context: {
    t: Translate;
    controlPlane: ControlPlaneStatus | null;
    pending: boolean;
    run: (task: () => Promise<void>) => void;
    onSignIn: () => void;
  },
): Page {
  const { t, controlPlane, pending, run, onSignIn } = context;
  const overline = t("firstRun.steps.overline", { step: Math.max(STEP_NUMBER[state.step], 1) });
  const cont = t("firstRun.steps.continue");
  const working = t("firstRun.steps.working");
  const name = state.workspace.name.trim();

  switch (state.step) {
    case "welcome":
    case "where":
      return wherePage(state, actions, { t, overline, pending, run, onSignIn });
    case "owner": {
      return {
        overline,
        title: t("firstRun.owner.title"),
        lead: t("firstRun.owner.lead"),
        body: (
          <>
            <OwnerFields state={state} actions={actions} variant="page" />
            <ControlPlaneFailed
              controlPlane={controlPlane}
              onRetry={() => {
                void actions.retryControlPlane();
              }}
            />
          </>
        ),
        primary: {
          label: cont,
          onClick: () => {
            void actions.createOwner();
          },
          disabled: !ownerReady(state),
          loading: state.busy,
          loadingLabel: t("firstRun.owner.creating"),
        },
      };
    }
    case "touch_id": {
      const unavailable = state.touchId === "unavailable";
      const skip: Button = {
        label: t("firstRun.touchId.skip"),
        onClick: () => void actions.skipTouchId(),
      };
      return {
        overline,
        title: t("firstRun.touchId.title"),
        lead: t("firstRun.touchId.lead"),
        body: <TouchIdBody state={state} actions={actions} variant="page" />,
        // Without Touch ID, skipping is the one thing left to do.
        ...(unavailable
          ? { primary: skip }
          : {
              secondary: skip,
              primary: {
                label: t(
                  state.touchId === "cancelled"
                    ? "firstRun.touchId.tryAgain"
                    : "firstRun.touchId.setUp",
                ),
                onClick: () => {
                  void actions.setUpTouchId();
                },
                loading: state.touchId === "waiting",
                loadingLabel: t("firstRun.touchId.touchSensor"),
              },
            }),
      };
    }
    case "recovery":
      return {
        overline,
        title: t("firstRun.recovery.title"),
        lead: t("firstRun.recovery.lead"),
        body: <RecoveryBody state={state} actions={actions} variant="page" />,
        primary: {
          label: cont,
          onClick: () => {
            void actions.confirmCodes();
          },
          disabled: !state.codesSaved,
        },
      };
    case "about": {
      const preferred = state.owner.preferredName.trim();
      const hear = ["needs_me_only", "balanced", "everything"] as const;
      return {
        overline,
        title:
          preferred === ""
            ? t("firstRun.about.titleNoName")
            : t("firstRun.about.title", { name: preferred }),
        lead: t("firstRun.about.lead"),
        body: (
          <>
            {state.codesElsewhere && (
              <InlineAlert tone="Info" title={t("firstRun.about.codesElsewhere")} />
            )}
            <AboutFields state={state} actions={actions} variant="page" />
          </>
        ),
        hint: t("firstRun.steps.changeLater"),
        primary: {
          label: cont,
          onClick: () => {
            void actions.saveAbout();
          },
          disabled: aboutProblem(state.about) !== null,
          loading: state.busy,
          loadingLabel: working,
        },
        onDigit: (digit) => {
          const value = hear[digit - 1];
          if (value !== undefined && !state.busy) {
            actions.dispatch({ type: "about", change: { hear: value } });
          }
        },
      };
    }
    case "workspace":
      return {
        overline,
        title: t("firstRun.workspace.title"),
        lead: t("firstRun.workspace.lead"),
        body: (
          <>
            <WorkspaceFields state={state} actions={actions} variant="page" />
            <FreedomCards state={state} actions={actions} />
          </>
        ),
        secondary: {
          label: t("firstRun.workspace.fineTune"),
          onClick: () => {
            actions.dispatch({ type: "go", step: "freedom" });
          },
          disabled: name === "" || state.busy,
        },
        primary: {
          label: t("firstRun.workspace.create"),
          onClick: () => {
            void actions.createWorkspace();
          },
          disabled: name === "",
          loading: state.busy,
          loadingLabel: state.ownerDeferred
            ? t("firstRun.sidebar.serviceFinishing")
            : t("firstRun.workspace.creating", { name }),
        },
        onDigit: (digit) => {
          selectPreset(state, actions, digit);
        },
      };
    case "freedom":
    case "done":
      // B3b, and after it the same page until Home opens.
      return {
        overline: t("firstRun.freedom.overline", {
          step: STEP_NUMBER[state.step],
          name,
        }),
        title: t("firstRun.freedom.title"),
        lead: t("firstRun.freedom.lead"),
        body: <FreedomBody state={state} actions={actions} variant="page" />,
        hint: t("firstRun.steps.changeLater"),
        primary: {
          label: t("firstRun.freedom.create", { name }),
          onClick: () => {
            void actions.createWorkspace();
          },
          disabled: name === "",
          loading: state.busy || state.step === "done",
          loadingLabel: state.ownerDeferred
            ? t("firstRun.sidebar.serviceFinishing")
            : t("firstRun.workspace.creating", { name }),
        },
        onDigit: (digit) => {
          selectPreset(state, actions, digit);
        },
      };
  }
}

function selectPreset(state: FlowState, actions: LayoutProps["actions"], digit: number): void {
  const preset = PRESETS[digit - 1];
  if (preset !== undefined && !state.busy) {
    actions.dispatch({ type: "workspace", change: { preset: preset.id } });
  }
}

/** A2 · where Diwan runs, with the server branch (Figma 47:4817, 48:9416). */
function wherePage(
  state: FlowState,
  actions: LayoutProps["actions"],
  context: {
    t: Translate;
    overline: string;
    pending: boolean;
    run: (task: () => Promise<void>) => void;
    onSignIn: () => void;
  },
): Page {
  const { t, overline, pending, run, onSignIn } = context;
  const choice = state.where ?? "this_mac";
  const choose = (where: "this_mac" | "server") => {
    actions.dispatch({ type: "choose_where", where });
  };
  const base = {
    overline,
    title: t("firstRun.where.title"),
    lead: t("firstRun.where.lead"),
    body: <WhereBody state={state} actions={actions} choice={choice} onChoose={choose} />,
    onDigit: (digit: number) => {
      if (digit === 1) choose("this_mac");
      if (digit === 2) choose("server");
    },
  };
  const cont = t("firstRun.steps.continue");
  if (choice === "this_mac") {
    return {
      ...base,
      primary: {
        label: cont,
        onClick: () => {
          run(actions.useThisMac);
        },
        loading: pending,
        loadingLabel: t("firstRun.steps.working"),
      },
    };
  }
  if (state.server.state === "taken") {
    return {
      ...base,
      primary: {
        label: t("firstRun.server.signInInstead"),
        onClick: () => {
          run(async () => {
            if ((await actions.useServer()) === "sign_in") onSignIn();
          });
        },
        loading: pending,
      },
    };
  }
  return {
    ...base,
    primary: {
      label: cont,
      onClick: () => {
        run(async () => {
          await actions.useServer();
        });
      },
      disabled: state.server.state !== "reachable" && !pending,
      loading: pending,
    },
  };
}

/** A2's body: the two Choice Cards, and on "On my server" the address with its check. */
function WhereBody({
  state,
  actions,
  choice,
  onChoose,
}: Readonly<{
  state: FlowState;
  actions: LayoutProps["actions"];
  choice: "this_mac" | "server";
  onChoose: (where: "this_mac" | "server") => void;
}>): React.JSX.Element {
  const { t } = useT();
  const id = useId();
  const statusId = `${id}-status`;
  const line = serverStatusLine(state.server);
  const checking = state.server.state === "checking";
  let fieldStatus: "Validating" | "Success" | undefined;
  if (checking) fieldStatus = "Validating";
  else if (state.server.state === "reachable") fieldStatus = "Success";
  return (
    <>
      <ChoiceCardGroup label={t("firstRun.sidebar.where")}>
        <ChoiceCard<"this_mac" | "server">
          name={`${id}-where`}
          value="this_mac"
          checked={choice === "this_mac"}
          onChange={onChoose}
          icon="Laptop"
          title={t("firstRun.where.thisMac")}
          description={t("firstRun.where.thisMacDescription")}
          tag={t("firstRun.where.recommended")}
          shortcut="1"
        />
        <ChoiceCard<"this_mac" | "server">
          name={`${id}-where`}
          value="server"
          checked={choice === "server"}
          onChange={onChoose}
          icon="Server"
          title={t("firstRun.where.server")}
          description={t("firstRun.where.serverDescription")}
          shortcut="2"
        />
      </ChoiceCardGroup>
      {choice === "server" && (
        <div className="dw-fr-server">
          <div className="dw-fr-server__row">
            <TextField
              className="dw-fr-server__field"
              label={t("firstRun.server.address")}
              type="url"
              dir="ltr"
              inputMode="url"
              autoComplete="url"
              spellCheck={false}
              value={state.serverInput}
              status={fieldStatus}
              aria-invalid={
                state.server.state === "unreachable" || state.server.state === "taken" || undefined
              }
              aria-describedby={line === null ? undefined : statusId}
              onChange={(event) => {
                actions.dispatch({ type: "server_input", value: event.currentTarget.value });
              }}
              onKeyDown={(event) => {
                // ↵ in the address checks it; ⌘↵ stays the page's Continue.
                if (event.key === "Enter" && !event.metaKey && !event.ctrlKey) {
                  event.preventDefault();
                  void actions.checkServer();
                }
              }}
            />
            <CapsuleButton
              variant="Glass"
              size="LG"
              loading={checking}
              loadingLabel={t("firstRun.server.checking")}
              disabled={state.serverInput.trim() === "" && !checking}
              onClick={() => {
                void actions.checkServer();
              }}
            >
              {t("firstRun.server.check")}
            </CapsuleButton>
          </div>
          {line !== null && <FieldStatus id={statusId} state={line.state} message={t(line.key)} />}
        </div>
      )}
    </>
  );
}

/** B3's "How much freedom should agents have here?" (Figma 52:18550): three Choice Cards. */
function FreedomCards({
  state,
  actions,
}: Readonly<{
  state: FlowState;
  actions: LayoutProps["actions"];
}>): React.JSX.Element {
  const { t } = useT();
  const id = useId();
  return (
    <div className="dw-fr-page__freedom">
      <p id={`${id}-label`} className="dw-fr-overline">
        {t("firstRun.workspace.freedom")}
      </p>
      <ChoiceCardGroup labelledBy={`${id}-label`}>
        {PRESETS.map(({ id: preset }, index) => (
          <ChoiceCard<PresetId>
            key={preset}
            name={`${id}-preset`}
            value={preset}
            checked={state.workspace.preset === preset}
            disabled={state.busy}
            onChange={(next) => {
              actions.dispatch({ type: "workspace", change: { preset: next } });
            }}
            icon={FREEDOM_CARDS[preset]}
            title={t(`preset.${preset}`)}
            description={t(`firstRun.workspace.preset.${preset}`)}
            tag={preset === "balanced" ? t("firstRun.where.recommended") : undefined}
            shortcut={String(index + 1)}
          />
        ))}
      </ChoiceCardGroup>
    </div>
  );
}

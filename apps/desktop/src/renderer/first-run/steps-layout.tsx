import type { PresetId } from "@diwan/contracts";
import {
  CapsuleButton,
  ChoiceCard,
  ChoiceCardGroup,
  FieldStatus,
  type FieldStatusState,
  type IconName,
  InlineAlert,
  StepItem,
  type StepItemState,
  TextField,
} from "@diwan/ui";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";

import type { ControlPlaneStatus } from "../../main/api.js";
import { useT } from "../i18n.js";
import { GuidedWindow } from "./chrome.js";
import type { LayoutProps } from "./first-run.js";
import { type FlowState, STEP_NUMBER, type ServerStatus, type Step } from "./flow.js";
import { BACK } from "./use-first-run.js";
import {
  AboutFields,
  FreedomBody,
  OwnerFields,
  PRESETS,
  RecoveryBody,
  TouchIdBody,
  WEEK,
  WorkspaceFields,
  aboutProblem,
  ownerReady,
  weekdayName,
} from "./forms.js";
import { type FlowKey, useFlowKeys } from "./keys.js";
import "./steps.css";

type Translate = (key: string, values?: Record<string, unknown>) => string;

/** The four Step Items of the sidebar (A2 · B1–B1c · B2 · B3–B3b). */
const ITEMS = [
  { number: 1, label: "firstRun.sidebar.where" },
  { number: 2, label: "firstRun.sidebar.account" },
  { number: 3, label: "firstRun.sidebar.about" },
  { number: 4, label: "firstRun.sidebar.workspace" },
] as const;

/** The working days as the owner sees them: “Sun–Thu”, “Mon–Fri”, or the custom days listed. */
export function daysSummary(t: Translate, intl: string, about: FlowState["about"]): string {
  if (about.days === "sun_thu") return t("firstRun.about.sunThu");
  if (about.days === "mon_fri") return t("firstRun.about.monFri");
  const days = WEEK.filter((day) => about.customDays.includes(day)).map((day) =>
    weekdayName(intl, day),
  );
  return new Intl.ListFormat(intl, { style: "short", type: "unit" }).format(days);
}

/** The answer shown under a done Step Item, or undefined when there is nothing to show. */
export function stepValue(
  t: Translate,
  intl: string,
  state: FlowState,
  number: number,
): string | undefined {
  if (number === 1) {
    if (state.where === null) return undefined;
    return t(state.where === "server" ? "firstRun.sidebar.myServer" : "firstRun.sidebar.thisMac");
  }
  if (number === 2) {
    const count = state.recoveryCodes.length;
    if (count === 0) return undefined;
    return t(
      state.touchId === "added"
        ? "firstRun.sidebar.accountTouchId"
        : "firstRun.sidebar.accountPassword",
      { count },
    );
  }
  if (number === 3) {
    const { about } = state;
    return t("firstRun.sidebar.aboutValue", {
      days: daysSummary(t, intl, about),
      hours: `${about.start}–${about.end}`,
    });
  }
  return undefined;
}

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

/** Whether the embedded control plane can take requests (B1 on this Mac waits for it). */
const embeddedReady = (status: ControlPlaneStatus | null): boolean =>
  status !== null && (status.phase === "ready" || status.phase === "degraded");

/** Steps where Back goes somewhere (use-first-run's BACK): elsewhere it is not shown. */
const HAS_BACK: ReadonlySet<Step> = new Set(Object.keys(BACK) as Step[]);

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
}: LayoutProps): React.JSX.Element {
  const { t, intl, dir } = useT();
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [pending, setPending] = useState(false);
  const { step } = state;
  const current = STEP_NUMBER[step];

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

  useFlowKeys((key: FlowKey, event) => {
    if (key.kind === "submit") {
      const { primary } = page;
      event.preventDefault();
      if (primary.disabled !== true && primary.loading !== true) primary.onClick();
    } else if (key.kind === "digit" && page.onDigit !== undefined) {
      event.preventDefault();
      page.onDigit(key.digit);
    }
  });

  const items = ITEMS.map((item) => {
    const itemState: StepItemState =
      item.number < current ? "Done" : item.number === current ? "Current" : "Upcoming";
    const value = itemState === "Done" ? stepValue(t, intl, state, item.number) : undefined;
    return (
      <StepItem
        key={item.number}
        number={item.number}
        state={itemState}
        label={t(item.label)}
        {...(value === undefined ? {} : { value })}
        {...(itemState === "Current"
          ? {}
          : {
              stateLabel: t(
                itemState === "Done" ? "firstRun.sidebar.done" : "firstRun.sidebar.upcoming",
              ),
            })}
      />
    );
  });

  const subtitle =
    (step === "workspace" || step === "freedom") && state.busy
      ? t("firstRun.chrome.almostDone")
      : t("firstRun.chrome.timeLeft");
  const showError = state.error !== null && step !== "touch_id";

  return (
    <GuidedWindow
      toolbar={toolbar}
      step={Math.max(current, 1)}
      subtitle={subtitle}
      overline={t("firstRun.sidebar.overline")}
      items={items}
      page="steps"
    >
      <form
        className="dw-fr-page"
        aria-labelledby={titleId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (page.primary.disabled !== true && page.primary.loading !== true) {
            page.primary.onClick();
          }
        }}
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
        <footer className="dw-fr-page__footer">
          {HAS_BACK.has(step) && (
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
      const failed = state.where === "this_mac" && controlPlane?.phase === "failed";
      const starting = state.where === "this_mac" && !embeddedReady(controlPlane) && !failed;
      return {
        overline,
        title: t("firstRun.owner.title"),
        lead: t("firstRun.owner.lead"),
        body: (
          <>
            <OwnerFields state={state} actions={actions} variant="page" />
            {failed && controlPlane.error !== null && (
              <InlineAlert
                tone="Error"
                title={t(controlPlane.error.messageKey)}
                secondary={{
                  label: t("controlPlane.action.retry"),
                  onClick: () => {
                    void actions.retryControlPlane();
                  },
                }}
              />
            )}
          </>
        ),
        primary: {
          label: cont,
          onClick: () => {
            void actions.createOwner();
          },
          disabled: !ownerReady(state) || failed,
          loading: state.busy || starting,
          loadingLabel: starting ? t("firstRun.owner.starting") : t("firstRun.owner.creating"),
        },
      };
    }
    case "touch_id": {
      const unavailable = state.touchId === "unavailable";
      const skip: Button = { label: t("firstRun.touchId.skip"), onClick: actions.skipTouchId };
      return {
        overline,
        title: t("firstRun.touchId.title"),
        lead: t("firstRun.touchId.lead"),
        body: <TouchIdBody state={state} variant="page" />,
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
            actions.dispatch({ type: "go", step: "about" });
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
        body: <AboutFields state={state} actions={actions} variant="page" hear="cards" />,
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
          disabled: state.busy,
        },
        primary: {
          label: t("firstRun.workspace.create"),
          onClick: () => {
            void actions.createWorkspace();
          },
          disabled: name === "",
          loading: state.busy,
          loadingLabel: t("firstRun.workspace.creating", { name }),
        },
        onDigit: (digit) => {
          selectPreset(state, actions, digit);
        },
      };
    case "freedom":
    case "done":
      return {
        overline: t("firstRun.freedom.overline", { name }),
        title: t("firstRun.freedom.title"),
        lead: t("firstRun.freedom.lead"),
        body: <FreedomBody state={state} actions={actions} variant="page" />,
        hint: t("firstRun.freedom.changeAnyTime"),
        primary: {
          label: t("firstRun.freedom.create", { name }),
          onClick: () => {
            void actions.createWorkspace();
          },
          disabled: name === "",
          loading: state.busy || state.step === "done",
          loadingLabel: t("firstRun.workspace.creating", { name }),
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
      hint: t("firstRun.steps.changeLater"),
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
}: {
  state: FlowState;
  actions: LayoutProps["actions"];
  choice: "this_mac" | "server";
  onChoose: (where: "this_mac" | "server") => void;
}): React.JSX.Element {
  const { t } = useT();
  const id = useId();
  const statusId = `${id}-status`;
  const line = serverStatusLine(state.server);
  const checking = state.server.state === "checking";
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
              status={
                checking ? "Validating" : state.server.state === "reachable" ? "Success" : undefined
              }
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
}: {
  state: FlowState;
  actions: LayoutProps["actions"];
}): React.JSX.Element {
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

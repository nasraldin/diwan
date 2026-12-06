import type { Workspace } from "@diwan/contracts";
import { useCallback, useMemo, useReducer, useRef } from "react";

import type { ControlPlaneStatus, Refusal } from "../../main/api.js";
import { CallError, api } from "../api.js";
import { desktop } from "../bridge.js";
import { createPasskey, platformAuthenticatorAvailable } from "../webauthn.js";
import {
  type Action,
  type FieldError,
  type FlowState,
  type Step,
  ownerFormProblem,
  reduce,
  workingDays,
} from "./flow.js";

/** What the layouts call. Every bridge call lives here; the layouts only render and dispatch. */
export interface FirstRunActions {
  dispatch: (action: Action) => void;
  /** A1 → A2. */
  start: () => void;
  /** A2 "On this Mac": starts the embedded control plane, then B1. */
  useThisMac: () => Promise<void>;
  /** A2 server: checks the URL in `serverInput`. */
  checkServer: () => Promise<void>;
  /**
   * A2 server "Continue" / "Sign in instead": uses the checked server. Resolves with what comes
   * next: B1 (`owner`), Sign in (`sign_in`, the server has an owner), or `refused` (it can't be used).
   */
  useServer: () => Promise<"owner" | "sign_in" | "refused">;
  /** A2 server "Use a different server" / A1 "I already have a server". */
  resetServer: () => Promise<void>;
  /** B1 Continue: creates the owner. */
  createOwner: () => Promise<void>;
  /** B1b: adds a passkey with Touch ID. */
  setUpTouchId: () => Promise<void>;
  skipTouchId: () => Promise<void>;
  /** B1c. */
  downloadCodes: (fileName: string, text: string) => Promise<void>;
  copyCodes: (text: string) => Promise<void>;
  /**
   * B2 Continue: saves timezone, hours and how much to hear. `change` is applied first, so a
   * quick reply that both picks and saves sends the value it picked (U1).
   */
  saveAbout: (change?: Partial<FlowState["about"]>) => Promise<void>;
  /** B1c Continue: the codes are saved; on to B2. */
  confirmCodes: () => Promise<void>;
  /** B1c on resume: new codes replace the ones never confirmed. */
  loadCodes: () => Promise<void>;
  /** The password again, for a step-up action (`state.reauth`); then it is retried. */
  reauthenticate: (password: string) => Promise<void>;
  /** B3/B3b: creates the workspace; `onCreated` hands over to the workspace. */
  createWorkspace: () => Promise<void>;
  back: () => void;
  /** After the embedded control plane failed: start it again. */
  retryControlPlane: () => Promise<void>;
}

/** Why the owner could not be created, as a field error the form shows. */
export function ownerRefusal(
  refusal: Refusal,
  where: FlowState["where"],
): { error: FieldError; breached: boolean } {
  if (refusal.issues.includes("validation.passwordBreached")) {
    return { error: { field: "password", key: "firstRun.owner.passwordBreached" }, breached: true };
  }
  if (refusal.issues.includes("validation.passwordTooShort")) {
    return { error: { field: "password", key: "firstRun.owner.passwordShort" }, breached: false };
  }
  if (refusal.code === "setup_code_required") {
    // On this Mac the app sends the embedded code itself: refused means it expired.
    return where === "this_mac"
      ? { error: { field: "form", key: "firstRun.owner.setupCodeExpired" }, breached: false }
      : { error: { field: "setupCode", key: "firstRun.owner.setupCodeWrong" }, breached: false };
  }
  if (refusal.code === "unauthorized") {
    // A retry after a lost answer: the owner may already exist with the password typed then.
    return {
      error: { field: "password", key: "firstRun.owner.passwordFromBefore" },
      breached: false,
    };
  }
  if (refusal.code === "owner_exists") {
    return { error: { field: "form", key: "firstRun.owner.ownerExists" }, breached: false };
  }
  return { error: { field: "form", key: `error.${refusal.code}` }, breached: false };
}

/** Where Back goes from each step that has one (B1b–B2 have none: the owner exists). */
export const BACK: Partial<Record<Step, Step>> = {
  where: "welcome",
  owner: "where",
  workspace: "about",
  freedom: "workspace",
};

export function useFirstRun(
  initial: FlowState,
  options: {
    controlPlane: ControlPlaneStatus | null;
    onWorkspace: (workspace: Workspace) => void;
    /** "this_mac" or the server URL, for the recorded progress; null before A2. */
    place: string | null;
  },
): [FlowState, FirstRunActions] {
  const [state, dispatch] = useReducer(reduce, initial);
  const actionsRef = useRef<FirstRunActions | null>(null);
  /** Records how far first run got, for a resume after a quit (null: first run is done). */
  const recordProgress = useCallback(
    async (change: { codesSaved?: boolean; touchIdDecided?: boolean } | null) => {
      const { place } = latest.current.options;
      if (place === null) return;
      const { state: current } = latest.current;
      const next =
        change === null
          ? null
          : {
              place,
              codesSaved: current.codesSaved || current.step === "about",
              touchIdDecided: current.touchId === "added" || current.touchId === "skipped",
              creating: false,
              ...change,
            };
      await desktop.preferences.setFirstRunProgress(next);
    },
    [],
  );
  // The latest state and status for async actions, without re-creating them on every render.
  const latest = useRef({ state, options });
  latest.current = { state, options };

  /** Only the latest server check may set the status: an older one that times out later is stale. */
  const checks = useRef(0);
  const checkServer = useCallback(async () => {
    const input = latest.current.state.serverInput.trim();
    if (input === "") return;
    checks.current += 1;
    const mine = checks.current;
    dispatch({ type: "server_checking" });
    const outcome = await desktop.connection.check(input);
    if (mine !== checks.current) return;
    if (!outcome.ok) {
      dispatch({ type: "server_checked", status: { state: "unreachable", code: outcome.code } });
      return;
    }
    dispatch({
      type: "server_checked",
      status:
        outcome.next === "sign_in"
          ? { state: "taken", url: outcome.url }
          : { state: "reachable", url: outcome.url, setupCodeRequired: outcome.setupCodeRequired },
    });
  }, []);

  const actions = useMemo<FirstRunActions>(
    () =>
      withFailures(dispatch, {
        dispatch,
        start: () => {
          dispatch({ type: "start" });
        },
        useThisMac: async () => {
          dispatch({ type: "choose_where", where: "this_mac" });
          await desktop.connection.useThisMac();
          dispatch({ type: "go", step: "owner" });
        },
        checkServer,
        useServer: async () => {
          const { state: current } = latest.current;
          dispatch({ type: "server_checking" });
          const outcome = await desktop.connection.useServer(current.serverInput.trim());
          if (!outcome.ok) {
            dispatch({
              type: "server_checked",
              status: { state: "unreachable", code: outcome.code },
            });
            return "refused";
          }
          if (outcome.next === "sign_in") {
            dispatch({ type: "server_checked", status: { state: "taken", url: outcome.url } });
            return "sign_in";
          }
          dispatch({
            type: "server_checked",
            status: {
              state: "reachable",
              url: outcome.url,
              setupCodeRequired: outcome.setupCodeRequired,
            },
          });
          dispatch({ type: "go", step: "owner" });
          return "owner";
        },
        resetServer: async () => {
          await desktop.connection.reset();
          dispatch({ type: "server_input", value: "" });
        },
        createOwner: async () => {
          const { state: current, options: now } = latest.current;
          const needsCode =
            current.server.state === "reachable" && current.server.setupCodeRequired;
          const problem = ownerFormProblem(current, needsCode);
          if (problem !== null) {
            dispatch({ type: "owner_refused", error: problem });
            return;
          }
          dispatch({ type: "busy", busy: true });
          // On this Mac the owner may finish B1 before the embedded control plane is up: wait
          // for it (the button shows it is starting), unless it failed.
          if (current.where === "this_mac" && !(await embeddedUp(now.controlPlane))) {
            dispatch({
              type: "owner_refused",
              error: { field: "form", key: "firstRun.owner.notReady" },
            });
            return;
          }
          const outcome = await desktop.session.createOwner({
            fullName: current.owner.fullName.trim(),
            preferredName: current.owner.preferredName.trim(),
            email: current.owner.email.trim(),
            password: current.owner.password,
            timezone: current.about.timezone,
            setupCode: needsCode ? current.owner.setupCode : null,
          });
          if (outcome.ok) {
            dispatch({ type: "owner_created", recoveryCodes: outcome.recoveryCodes });
            // The main process recorded "created here" before answering (R3-1).
            if (!(await platformAuthenticatorAvailable())) {
              dispatch({ type: "touch_id", state: "unavailable" });
            }
            return;
          }
          const { error, breached } = ownerRefusal(outcome, current.where);
          dispatch({ type: "owner_refused", error, breached });
        },
        setUpTouchId: async () => {
          dispatch({ type: "touch_id", state: "waiting" });
          const options = await desktop.session.passkeyRegistrationOptions();
          if (!options.ok && options.code === "reauth_required") {
            // More than 10 minutes since the owner last signed in (docs/14 §3 step-up).
            dispatch({ type: "touch_id", state: "offer" });
            dispatch({ type: "reauth", for: "passkey" });
            return;
          }
          if (!options.ok) {
            dispatch({ type: "touch_id", state: "cancelled" });
            dispatch({ type: "error", key: `error.${options.code}` });
            return;
          }
          const created = await createPasskey(options.options);
          if (!created.ok) {
            dispatch({
              type: "touch_id",
              state: created.failure === "unavailable" ? "unavailable" : "cancelled",
            });
            return;
          }
          const added = await desktop.session.addPasskey(created.value);
          if (!added.ok) {
            dispatch({ type: "touch_id", state: "cancelled" });
            dispatch({ type: "error", key: `error.${added.code}` });
            return;
          }
          // Written before the flow moves on: a quit right after cannot lose it (R3-1).
          await recordProgress({ touchIdDecided: true });
          dispatch({ type: "error", key: null });
          dispatch({ type: "touch_id", state: "added" });
        },
        skipTouchId: async () => {
          await recordProgress({ touchIdDecided: true });
          dispatch({ type: "error", key: null });
          dispatch({ type: "touch_id", state: "skipped" });
        },
        confirmCodes: async () => {
          await recordProgress({ codesSaved: true });
          dispatch({ type: "go", step: "about" });
        },
        loadCodes: async () => {
          dispatch({ type: "busy", busy: true });
          const fresh = await desktop.session.regenerateRecoveryCodes();
          if (fresh.ok) {
            dispatch({ type: "codes", codes: fresh.codes });
            return;
          }
          if (fresh.code === "reauth_required") {
            dispatch({ type: "reauth", for: "codes" });
            return;
          }
          dispatch({ type: "error", key: `error.${fresh.code}` });
        },
        reauthenticate: async (password) => {
          const pending = latest.current.state.reauth;
          if (pending === null) return;
          dispatch({ type: "busy", busy: true });
          const outcome = await desktop.session.signInWithPassword(password);
          if (!outcome.ok) {
            dispatch({
              type: "reauth",
              for: pending.for,
              error:
                outcome.code === "unauthorized" ? "signIn.wrongPassword" : `error.${outcome.code}`,
            });
            return;
          }
          dispatch({ type: "reauth", for: null });
          if (pending.for === "passkey") await actionsRef.current?.setUpTouchId();
          else await actionsRef.current?.loadCodes();
        },
        downloadCodes: async (fileName, text) => {
          await desktop.dialog.saveText(fileName, text);
        },
        copyCodes: async (text) => {
          await desktop.dialog.copyText(text);
        },
        saveAbout: async (change) => {
          if (change !== undefined) dispatch({ type: "about", change });
          const about = { ...latest.current.state.about, ...change };
          dispatch({ type: "busy", busy: true });
          try {
            await api.updateOwner({
              timezone: about.timezone,
              workingHours: { days: workingDays(about), start: about.start, end: about.end },
              updatePreference: about.hear,
            });
          } catch (error) {
            dispatch({ type: "error", key: callErrorKey(error) });
            return;
          }
          dispatch({ type: "busy", busy: false });
          dispatch({ type: "go", step: "workspace" });
        },
        createWorkspace: async () => {
          const { workspace } = latest.current.state;
          dispatch({ type: "busy", busy: true });
          try {
            const created = await api.createWorkspace({
              name: workspace.name.trim(),
              color: workspace.color,
              icon: workspace.icon,
              defaultPresetId: workspace.preset,
            });
            dispatch({ type: "go", step: "done" });
            await recordProgress(null);
            latest.current.options.onWorkspace(created);
          } catch (error) {
            // A retry after an answer that was lost (S5): the workspace this flow asked for is
            // there already. The owner has no other workspace during first run.
            if (error instanceof CallError && error.error.code === "workspace_exists") {
              const mine = sameWorkspace(await api.listWorkspaces(), workspace.name);
              if (mine !== null) {
                dispatch({ type: "go", step: "done" });
                await recordProgress(null);
                latest.current.options.onWorkspace(mine);
                return;
              }
            }
            dispatch({ type: "error", key: callErrorKey(error) });
          }
        },
        retryControlPlane: async () => {
          await desktop.controlPlane.retry();
        },
        back: () => {
          const previous = BACK[latest.current.state.step];
          if (previous !== undefined) dispatch({ type: "go", step: previous });
        },
      }),
    [checkServer, recordProgress],
  );
  actionsRef.current = actions;
  return [state, actions];
}

/**
 * Every action that crosses the bridge, wrapped so a failure the bridge throws (a refused call,
 * the main process gone) never leaves the flow busy or waiting: it shows a general error and
 * the owner can try again. Refusals the API answers are handled inside each action.
 */
function withFailures(
  dispatch: (action: Action) => void,
  actions: FirstRunActions,
): FirstRunActions {
  const wrapped = { ...actions };
  for (const name of Object.keys(actions) as (keyof FirstRunActions)[]) {
    if (name === "dispatch") continue;
    const action = actions[name] as (...args: unknown[]) => unknown;
    (wrapped as Record<string, unknown>)[name] = (...args: unknown[]) => {
      let result: unknown;
      try {
        result = action(...args);
      } catch (error) {
        fail(dispatch, error);
        return undefined;
      }
      if (result instanceof Promise) {
        return result.catch((error: unknown) => {
          fail(dispatch, error);
          return name === "useServer" ? "refused" : undefined;
        });
      }
      return result;
    };
  }
  return wrapped;
}

function fail(dispatch: (action: Action) => void, error: unknown): void {
  console.error("first-run action failed", error);
  dispatch({ type: "touch_id_settle" });
  dispatch({ type: "error", key: "error.internal" });
}

/** Resolves true once the embedded control plane is ready, false if it fails first. */
function embeddedUp(status: ControlPlaneStatus | null): Promise<boolean> {
  const settled = (each: ControlPlaneStatus | null): boolean | null => {
    if (each === null) return null;
    if (each.phase === "ready" || each.phase === "degraded") return true;
    if (each.phase === "failed") return false;
    return null;
  };
  const now = settled(status);
  if (now !== null) return Promise.resolve(now);
  return new Promise((resolve) => {
    const off = desktop.controlPlane.onStatus((next) => {
      const result = settled(next);
      if (result === null) return;
      off();
      resolve(result);
    });
    // A status that changed between the render and the subscription.
    void desktop.controlPlane.getStatus().then((current) => {
      const result = settled(current);
      if (result === null) return;
      off();
      resolve(result);
    });
  });
}

/** The workspace in `list` with `name`, compared as the server does (NFC, ignoring case). */
export function sameWorkspace(list: readonly Workspace[], name: string): Workspace | null {
  const key = (value: string) => value.trim().normalize("NFC").toLowerCase();
  return list.find((each) => key(each.name) === key(name)) ?? null;
}

/** The i18n key for a failed owner call. */
function callErrorKey(error: unknown): string {
  if (error instanceof CallError) {
    const issue = error.error.issues[0]?.message;
    return issue ?? `error.${error.error.code}`;
  }
  throw error;
}

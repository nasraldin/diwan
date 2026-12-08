import type { Workspace } from "@diwan/contracts";
import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";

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
  /** Quick personal start: uses this Mac + defaults + the owner's display name. */
  quickStart: (displayName: string, workspaceName: string) => Promise<void>;
  back: () => void;
  /** Jumps back to a revisitable earlier step (e.g. clicking a completed sidebar item). */
  goToStep: (step: Step) => void;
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

/** Where Back goes from each step that has one. */
export const BACK: Partial<Record<Step, Step>> = {
  where: "welcome",
  owner: "where",
  about: "owner",
  workspace: "about",
  freedom: "workspace",
};

/** Whether the owner account has already been persisted on the server. */
export function ownerPersistedOnServer(state: FlowState): boolean {
  return !state.ownerDeferred && (state.recoveryCodes.length > 0 || state.codesElsewhere);
}

/**
 * The step Back navigates to from the current state, or undefined when Back is unavailable.
 * While the owner creation is deferred in the background, going back from B2 returns to B1 so
 * every field can still be edited.
 */
export function backTarget(state: FlowState): Step | undefined {
  if (state.step === "about") {
    if (state.ownerDeferred) return "owner";
    return state.recoveryCodes.length > 0 ? "recovery" : undefined;
  }
  if (state.step === "owner" && ownerPersistedOnServer(state)) return undefined;
  return BACK[state.step];
}

/** Whether a completed sidebar step can be clicked to jump back and edit. */
export function canJumpToStep(state: FlowState, target: Step): boolean {
  if (state.busy || state.step === target || state.step === "done") return false;
  switch (target) {
    case "where":
      return !ownerPersistedOnServer(state) && state.step !== "welcome";
    case "owner":
      return state.ownerDeferred;
    case "about":
      return state.step === "workspace" || state.step === "freedom";
    case "workspace":
      return state.step === "freedom";
    case "welcome":
    case "touch_id":
    case "recovery":
    case "freedom":
    case "done":
      return false;
  }
}

/** Cryptographically random 32-char local-only passphrase for quick personal setup. */
function generateLocalPassphrase(): string {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return globalThis.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/u, "");
}

/** Local personal email identifier derived from the display name (passes strict email validation). */
function localEmailFor(displayName: string): string {
  const slug = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "")
    .slice(0, 24);
  return `${slug === "" ? "owner" : slug}@diwan.local`;
}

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
  /** Workspace already created while Touch ID / Recovery codes are finished at the end. */
  const pendingWorkspace = useRef<Workspace | null>(null);
  /** In-flight background owner creation started as soon as the local node became ready. */
  const backgroundOwner = useRef<Promise<readonly string[] | null> | null>(null);

  const runCreateOwner = useCallback(
    async (
      current: FlowState,
      mode: "foreground" | "background",
    ): Promise<readonly string[] | null> => {
      const needsCode = current.server.state === "reachable" && current.server.setupCodeRequired;
      const outcome = await desktop.session.createOwner({
        fullName: current.owner.fullName.trim(),
        preferredName: current.owner.preferredName.trim(),
        email: current.owner.email.trim(),
        password: current.owner.password,
        timezone: current.about.timezone,
        setupCode: needsCode ? current.owner.setupCode : null,
      });
      if (outcome.ok) {
        dispatch({
          type: mode === "foreground" ? "owner_created" : "owner_created_background",
          recoveryCodes: outcome.recoveryCodes,
        });
        // The main process recorded "created here" before answering (R3-1).
        if (!(await platformAuthenticatorAvailable())) {
          dispatch({ type: "touch_id", state: "unavailable" });
        }
        return outcome.recoveryCodes;
      }
      const { error, breached } = ownerRefusal(outcome, current.where);
      dispatch({ type: "owner_refused", error, breached });
      return null;
    },
    [],
  );

  // If the owner moved ahead while this Mac's local service was starting, create the owner (and
  // sync B2 if already answered) silently as soon as the service is ready — unless the owner went
  // back to B1 to edit their details.
  const controlPhase = options.controlPlane?.phase;
  useEffect(() => {
    if (
      !state.ownerDeferred ||
      state.step === "owner" ||
      !isReadyPhase(controlPhase) ||
      backgroundOwner.current !== null
    ) {
      return;
    }
    const snapshot = latest.current.state;
    const task = runCreateOwner(snapshot, "background")
      .then(async (codes) => {
        if (codes === null) return null;
        const after = latest.current.state;
        if (after.aboutDeferred) {
          try {
            await api.updateOwner({
              timezone: after.about.timezone,
              workingHours: {
                days: workingDays(after.about),
                start: after.about.start,
                end: after.about.end,
              },
              updatePreference: after.about.hear,
            });
            dispatch({ type: "about_synced" });
          } catch {
            // Will be retried when finishing the workspace step.
          }
        }
        return codes;
      })
      .finally(() => {
        backgroundOwner.current = null;
      });
    backgroundOwner.current = task;
  }, [state.ownerDeferred, state.step, controlPhase, runCreateOwner]);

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
          // On this Mac, never block the owner at B1 while the local service is still starting:
          // let them finish B2/B3 seamlessly while the sidebar tracks progress in the background.
          if (current.where === "this_mac" && !isReadyPhase(now.controlPlane?.phase)) {
            if (now.controlPlane?.phase === "failed") {
              void desktop.controlPlane.retry();
            }
            dispatch({ type: "defer_owner" });
            return;
          }
          dispatch({ type: "busy", busy: true });
          await runCreateOwner(current, "foreground");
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
          if (pendingWorkspace.current !== null) {
            const created = pendingWorkspace.current;
            pendingWorkspace.current = null;
            dispatch({ type: "go", step: "done" });
            await recordProgress(null);
            latest.current.options.onWorkspace(created);
            return;
          }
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
          const current = latest.current.state;
          const about = { ...current.about, ...change };
          // If the owner is still waiting on background startup, keep the answers locally and
          // let them continue to workspace setup without blocking.
          if (current.ownerDeferred || backgroundOwner.current !== null) {
            dispatch({ type: "defer_about" });
            return;
          }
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
          const { state: initialCurrent, options: now } = latest.current;
          const { workspace } = initialCurrent;
          dispatch({ type: "busy", busy: true });
          // Finish any deferred owner/about writes first if the owner reached the end before
          // background startup finished.
          let createdCodes: readonly string[] | null = null;
          if (backgroundOwner.current !== null) {
            createdCodes = await backgroundOwner.current;
            if (createdCodes === null) return;
          } else if (latest.current.state.ownerDeferred) {
            if (!(await embeddedUp(now.controlPlane))) {
              dispatch({ type: "error", key: "firstRun.owner.notReady" });
              return;
            }
            createdCodes = await runCreateOwner(latest.current.state, "background");
            if (createdCodes === null) return;
          }
          if (latest.current.state.aboutDeferred) {
            const { about } = latest.current.state;
            try {
              await api.updateOwner({
                timezone: about.timezone,
                workingHours: { days: workingDays(about), start: about.start, end: about.end },
                updatePreference: about.hear,
              });
              dispatch({ type: "about_synced" });
            } catch (error) {
              dispatch({ type: "error", key: callErrorKey(error) });
              return;
            }
          }
          const finishWorkspace = async (created: Workspace) => {
            const after = latest.current.state;
            const codes = createdCodes ?? after.recoveryCodes;
            if (!after.codesSaved && codes.length > 0) {
              pendingWorkspace.current = created;
              dispatch({ type: "busy", busy: false });
              dispatch({ type: "go", step: "touch_id" });
              return;
            }
            dispatch({ type: "go", step: "done" });
            await recordProgress(null);
            latest.current.options.onWorkspace(created);
          };
          try {
            const created = await api.createWorkspace({
              name: workspace.name.trim(),
              color: workspace.color,
              icon: workspace.icon,
              defaultPresetId: workspace.preset,
            });
            await finishWorkspace(created);
          } catch (error) {
            // A retry after an answer that was lost (S5): the workspace this flow asked for is
            // there already. The owner has no other workspace during first run.
            if (error instanceof CallError && error.error.code === "workspace_exists") {
              const mine = sameWorkspace(await api.listWorkspaces(), workspace.name);
              if (mine !== null) {
                await finishWorkspace(mine);
                return;
              }
            }
            dispatch({ type: "error", key: callErrorKey(error) });
          }
        },
        quickStart: async (displayName, workspaceName) => {
          const cleanName = displayName.trim();
          if (cleanName === "") return;
          dispatch({ type: "busy", busy: true });
          dispatch({ type: "error", key: null });

          const snapshot = latest.current.state;
          if (snapshot.where !== "this_mac") {
            dispatch({ type: "choose_where", where: "this_mac" });
            await desktop.connection.useThisMac();
          }

          if (latest.current.options.controlPlane?.phase === "failed") {
            await desktop.controlPlane.retry();
          }
          if (!(await embeddedUp(latest.current.options.controlPlane))) {
            dispatch({ type: "error", key: "firstRun.owner.notReady" });
            return;
          }

          // Create a local personal owner if not already created on the server.
          if (backgroundOwner.current !== null) {
            const codes = await backgroundOwner.current;
            if (codes === null) return;
          } else if (!ownerPersistedOnServer(latest.current.state)) {
            const current = latest.current.state;
            const fullName = current.owner.fullName.trim() || cleanName;
            const preferredName = current.owner.preferredName.trim() || cleanName;
            const email = current.owner.email.trim() || localEmailFor(cleanName);
            const chosePassword = current.owner.password.length >= 12;
            const password = chosePassword ? current.owner.password : generateLocalPassphrase();
            const outcome = await desktop.session.createOwner({
              fullName,
              preferredName,
              email,
              password,
              timezone: current.about.timezone,
              setupCode: null,
              // Generated passphrase: keep it for Continue after Sign out (owner never saw it).
              ...(chosePassword ? {} : { rememberLocalUnlock: true }),
            });
            if (!outcome.ok && outcome.code !== "owner_exists") {
              dispatch({ type: "error", key: `error.${outcome.code}` });
              return;
            }
          }

          const about = latest.current.state.about;
          try {
            await api.updateOwner({
              timezone: about.timezone,
              workingHours: { days: workingDays(about), start: about.start, end: about.end },
              updatePreference: about.hear,
            });
          } catch {
            // Non-fatal: defaults already exist on the server.
          }

          const finalWorkspaceName =
            latest.current.state.workspace.name.trim() || workspaceName.trim() || "Home";
          try {
            const created = await api.createWorkspace({
              name: finalWorkspaceName,
              color: latest.current.state.workspace.color,
              icon: latest.current.state.workspace.icon,
              defaultPresetId: latest.current.state.workspace.preset,
            });
            dispatch({ type: "go", step: "done" });
            await recordProgress(null);
            latest.current.options.onWorkspace(created);
          } catch (error) {
            if (error instanceof CallError && error.error.code === "workspace_exists") {
              const mine = sameWorkspace(await api.listWorkspaces(), finalWorkspaceName);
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
          const previous = backTarget(latest.current.state);
          if (previous !== undefined) dispatch({ type: "go", step: previous });
        },
        goToStep: (step) => {
          if (canJumpToStep(latest.current.state, step)) {
            dispatch({ type: "go", step });
          }
        },
      }),
    [checkServer, recordProgress, runCreateOwner],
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

/** Whether the local control plane is ready to accept API calls. */
function isReadyPhase(phase: ControlPlaneStatus["phase"] | undefined): boolean {
  return phase === "ready" || phase === "degraded";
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

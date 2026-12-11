import type { PresetId, UpdatePreference, WorkspaceColor, WorkspaceIcon } from "@diwan/contracts";

import type { ServerCheckErrorCode } from "../../main/api-shapes.js";

/**
 * First run S12 (A1 → B3b, docs/17 §3–4) as plain data: the step the owner is on and every
 * answer so far. Both layouts (Conversation and Step by step) render the same state, so the
 * owner can switch layouts at any point without losing anything (S12 v2). The reducer is pure;
 * the bridge calls live in `use-first-run.ts`. Nothing here talks to an AI (P2, docs/17 L1–L2):
 * the conversation is scripted from this state.
 */

export type Step =
  | "welcome" // A1
  | "where" // A2
  | "owner" // B1
  | "touch_id" // B1b
  | "recovery" // B1c
  | "about" // B2
  | "workspace" // B3
  | "freedom" // B3b
  | "done";

/** The setup steps in order (A1 → B3b → done). */
export const STEP_ORDER: readonly Step[] = [
  "welcome",
  "where",
  "owner",
  "touch_id",
  "recovery",
  "about",
  "workspace",
  "freedom",
  "done",
];

/** Position of `step` in the flow (`0` = welcome … `8` = done). */
export const stepIndex = (step: Step): number => STEP_ORDER.indexOf(step);

const further = (a: Step, b: Step): Step => (stepIndex(b) > stepIndex(a) ? b : a);

/** "Step N of 4" (A1 is not counted; B1–B1c are one step). */
export const STEP_NUMBER: Readonly<Record<Step, number>> = {
  welcome: 0,
  where: 1,
  owner: 2,
  touch_id: 2,
  recovery: 2,
  about: 3,
  workspace: 4,
  freedom: 4,
  done: 4,
};

export type ServerStatus =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "reachable"; url: string; setupCodeRequired: boolean }
  | { state: "taken"; url: string }
  | { state: "unreachable"; code: ServerCheckErrorCode };

export type PasswordStrength = "Weak" | "Fair" | "Strong";

/** Working days presets (ISO weekdays, 7 = Sunday) and custom. */
export type DaysPreset = "sun_thu" | "mon_fri" | "custom";
export const DAYS: Readonly<Record<Exclude<DaysPreset, "custom">, readonly number[]>> = {
  sun_thu: [7, 1, 2, 3, 4],
  mon_fri: [1, 2, 3, 4, 5],
};

export type TouchIdState = "offer" | "waiting" | "cancelled" | "unavailable" | "added" | "skipped";

export interface OwnerForm {
  fullName: string;
  preferredName: string;
  email: string;
  password: string;
  confirm: string;
  /** Only on a server that asks for it (the embedded one is filled in by the app). */
  setupCode: string;
}

/** A refusal shown on a field: the field and the i18n key of its message. */
export interface FieldError {
  field: keyof OwnerForm | "form";
  key: string;
}

export interface FlowState {
  step: Step;
  /**
   * The furthest setup step reached so far. Step by step can move Back to inspect earlier pages;
   * switching back to Conversation resumes here (unless an earlier choice was changed) so the
   * full chat history stays intact up to where the owner stopped.
   */
  furthestStep: Step;
  /** Conversation: B1 asks the name in chat before opening the form. */
  nameGiven: boolean;
  where: "this_mac" | "server" | null;
  serverInput: string;
  server: ServerStatus;
  owner: OwnerForm;
  ownerError: FieldError | null;
  /** The last password the server called breached (cleared when the password changes). */
  breachedPassword: string | null;
  /**
   * True when the owner finished B1 while this Mac's local service was still starting, so setup
   * moved ahead to B2/B3 without blocking and creates the owner as soon as the service is ready.
   */
  ownerDeferred: boolean;
  /** True when B2 finished while `ownerDeferred` was still pending (synced once owner exists). */
  aboutDeferred: boolean;
  busy: boolean;
  touchId: TouchIdState;
  recoveryCodes: readonly string[];
  codesSaved: boolean;
  about: {
    timezone: string;
    days: DaysPreset;
    customDays: number[];
    start: string;
    end: string;
    hear: UpdatePreference;
  };
  /** Conversation B2 asks hours first, then how much to hear. */
  hoursAnswered: boolean;
  workspace: { name: string; color: WorkspaceColor; icon: WorkspaceIcon; preset: PresetId };
  workspaceNamed: boolean;
  /** i18n key of the last refusal outside the owner form (about, workspace). */
  error: string | null;
  /** Waiting for the password before retrying a step-up action (see the `reauth` action). */
  reauth: { for: "passkey" | "codes"; error: string | null } | null;
  /**
   * The step a flow resumed at after a restart (signed in, no workspace yet), or null. What
   * happened before it is not known here (A2, B1, and whether Touch ID was added before a
   * resume at B1c), so nothing is said about it.
   */
  resumedAt: Step | null;
  /** Resumed with no progress kept on this Mac: the recovery codes were set up elsewhere. */
  codesElsewhere: boolean;
}

export function initialState(timezone: string): FlowState {
  return {
    step: "welcome",
    furthestStep: "welcome",
    nameGiven: false,
    where: null,
    serverInput: "",
    server: { state: "idle" },
    owner: { fullName: "", preferredName: "", email: "", password: "", confirm: "", setupCode: "" },
    ownerError: null,
    breachedPassword: null,
    ownerDeferred: false,
    aboutDeferred: false,
    busy: false,
    touchId: "offer",
    recoveryCodes: [],
    codesSaved: false,
    about: {
      timezone,
      days: "sun_thu",
      customDays: [7, 1, 2, 3, 4],
      start: "09:00",
      end: "18:00",
      hear: "balanced",
    },
    hoursAnswered: false,
    workspace: { name: "Home", color: "tile/indigo", icon: "Home", preset: "balanced" },
    workspaceNamed: false,
    error: null,
    reauth: null,
    resumedAt: null,
    codesElsewhere: false,
  };
}

/**
 * Where to resume after a restart (docs/17 §4 Resuming). Signed out with no owner: B1 on the
 * chosen place. Signed in without a workspace: B1b when Touch ID was neither added nor
 * skipped, else B1c when the codes were never confirmed saved (new codes replace them: the
 * old ones were shown once), else B2. `progress` is what this Mac recorded (null: nothing, so
 * everything is offered again).
 */
export function resumeState(
  timezone: string,
  at: {
    signedIn: boolean;
    where: "this_mac" | "server" | null;
    ownerName?: string;
    progress?: { codesSaved: boolean; touchIdDecided: boolean } | null;
  },
): FlowState {
  const state = initialState(timezone);
  if (at.signedIn && (at.progress ?? null) === null) {
    // Nothing recorded on this Mac for this place: the owner was set up elsewhere (or before
    // this Mac kept progress), and its codes may be saved there. Never replace them (UI-N3):
    // continue at B2 and say where the codes are. Touch ID can be added later.
    return {
      ...state,
      step: "about",
      furthestStep: "about",
      resumedAt: "about",
      codesElsewhere: true,
      where: at.where,
      nameGiven: true,
      touchId: "skipped",
      codesSaved: true,
      owner: { ...state.owner, preferredName: at.ownerName ?? "" },
    };
  }
  if (at.signedIn) {
    const progress = at.progress ?? { codesSaved: false, touchIdDecided: false };
    let step: Step;
    if (!progress.touchIdDecided) step = "touch_id";
    else if (!progress.codesSaved) step = "recovery";
    else step = "about";
    return {
      ...state,
      step,
      furthestStep: step,
      resumedAt: step,
      where: at.where,
      nameGiven: true,
      touchId: progress.touchIdDecided ? "skipped" : "offer",
      codesSaved: progress.codesSaved,
      owner: { ...state.owner, preferredName: at.ownerName ?? "" },
    };
  }
  if (at.where !== null) {
    return { ...state, step: "owner", furthestStep: "owner", where: at.where };
  }
  return state;
}

const codePoints = (value: string): number => Array.from(value.normalize("NFC")).length;

/**
 * A hint while typing (the server decides: at least 12 characters and not in the breached list,
 * docs/14 §3). Weak below 12; Strong from 16, or from 12 with three kinds of character; Fair
 * otherwise. A password the server called breached shows Fair, as in the Figma frame.
 */
export function passwordStrength(password: string, breached: boolean): PasswordStrength {
  const length = codePoints(password);
  if (length < 12) return "Weak";
  if (breached) return "Fair";
  const kinds = [/[a-z]/u, /[A-Z]/u, /\d/u, /[^\p{L}\p{N}]/u].filter((kind) =>
    kind.test(password),
  ).length;
  return length >= 16 || kinds >= 3 ? "Strong" : "Fair";
}

/**
 * A local shape check for the owner email field (one `@`, a dot in the domain, no white space). The
 * server still validates the address; this only keeps Continue off for an obvious mistype.
 */
export function looksLikeEmail(value: string): boolean {
  if (/\s/u.test(value)) return false;
  const at = value.indexOf("@");
  if (at <= 0 || at !== value.lastIndexOf("@")) return false;
  // The domain has a dot with something on both sides of it.
  return value.slice(at + 2, -1).includes(".");
}

/** Why B1's Continue is off, or null when the form can be sent. */
export function ownerFormProblem(state: FlowState, needsSetupCode: boolean): FieldError | null {
  const { owner } = state;
  if (owner.fullName.trim() === "") return { field: "fullName", key: "firstRun.owner.required" };
  if (owner.preferredName.trim() === "") {
    return { field: "preferredName", key: "firstRun.owner.required" };
  }
  if (!looksLikeEmail(owner.email.trim())) {
    return { field: "email", key: "firstRun.owner.emailInvalid" };
  }
  if (codePoints(owner.password) < 12) {
    return { field: "password", key: "firstRun.owner.passwordShort" };
  }
  if (state.breachedPassword === owner.password) {
    return { field: "password", key: "firstRun.owner.passwordBreached" };
  }
  if (owner.confirm !== owner.password) {
    return { field: "confirm", key: "firstRun.owner.passwordMismatch" };
  }
  if (needsSetupCode && !/^[\s-]*([0-9A-Za-z][\s-]*){12}$/u.test(owner.setupCode)) {
    return { field: "setupCode", key: "firstRun.owner.setupCodeNeeded" };
  }
  return null;
}

/** The password error to show on the field now (typed too short, or breached). */
export function passwordError(state: FlowState): string | null {
  const { password } = state.owner;
  if (password === "") return null;
  if (state.breachedPassword === password) return "firstRun.owner.passwordBreached";
  if (state.ownerError?.field === "password") return state.ownerError.key;
  return null;
}

/** The working days the B2 answers stand for (ISO weekdays). */
export function workingDays(about: FlowState["about"]): number[] {
  return about.days === "custom" ? [...about.customDays].sort(isoOrder) : [...DAYS[about.days]];
}

/** Sunday first, as the Gulf work week reads. */
const isoOrder = (a: number, b: number) => (a % 7) - (b % 7);

export type Action =
  | { type: "start" }
  | { type: "go"; step: Step }
  | { type: "resume_furthest" }
  | { type: "choose_where"; where: "this_mac" | "server" }
  | { type: "server_input"; value: string }
  | { type: "server_checking" }
  | { type: "server_checked"; status: ServerStatus }
  | { type: "server_probe_finished"; input: string; status: ServerStatus }
  | { type: "give_name"; fullName: string }
  | { type: "owner_field"; field: keyof OwnerForm; value: string }
  | { type: "busy"; busy: boolean }
  | { type: "owner_refused"; error: FieldError; breached?: boolean }
  | { type: "defer_owner" }
  | { type: "owner_created"; recoveryCodes: readonly string[] }
  | { type: "owner_created_background"; recoveryCodes: readonly string[] }
  | { type: "touch_id"; state: TouchIdState }
  | { type: "codes_saved"; saved: boolean }
  /** New recovery codes (after a resume, or a recovered create). */
  | { type: "codes"; codes: readonly string[] }
  /**
   * A step-up action (adding a passkey, new recovery codes) needs a fresh sign-in: the owner
   * types the password again (`reauth` holds what to retry), or null when done.
   */
  | { type: "reauth"; for: "passkey" | "codes" | null; error?: string | null }
  | { type: "about"; change: Partial<FlowState["about"]> }
  | { type: "hours_answered" }
  | { type: "defer_about" }
  | { type: "about_synced" }
  | { type: "workspace"; change: Partial<FlowState["workspace"]> }
  | { type: "workspace_named" }
  | { type: "error"; key: string | null }
  /** A bridge call failed: nothing is left waiting (Touch ID, a server check). */
  | { type: "touch_id_settle" };

/** The next step after `step` in the order of docs/17 (B1b/B1c follow B1). */
export function nextStep(step: Step): Step {
  return STEP_ORDER[Math.min(stepIndex(step) + 1, STEP_ORDER.length - 1)] ?? "done";
}

type ActionHandler<T extends Action["type"]> = (
  state: FlowState,
  action: Extract<Action, { type: T }>,
) => FlowState;

const reduceHandlers: { [K in Action["type"]]: ActionHandler<K> } = {
  start: (state) => ({
    ...state,
    step: "where",
    furthestStep: further(state.furthestStep, "where"),
  }),
  go: (state, action) => ({
    ...state,
    step: action.step,
    furthestStep: further(state.furthestStep, action.step),
    error: null,
  }),
  resume_furthest: (state) => ({
    ...state,
    step: state.furthestStep,
    error: null,
  }),
  choose_where: (state, action) => ({
    ...state,
    where: action.where,
    server: action.where === "server" ? state.server : { state: "idle" },
    furthestStep:
      action.where === state.where && state.step !== "welcome" ? state.furthestStep : "where",
  }),
  server_input: (state, action) => ({
    ...state,
    serverInput: action.value,
    server: { state: "idle" },
    furthestStep: action.value === state.serverInput ? state.furthestStep : "where",
  }),
  server_checking: (state) => ({ ...state, server: { state: "checking" } }),
  server_checked: (state, action) => ({ ...state, server: action.status }),
  server_probe_finished: (state, action) => {
    if (state.server.state !== "checking" || state.serverInput.trim() !== action.input) {
      return state;
    }
    return { ...state, server: action.status };
  },
  give_name: (state, action) => {
    const fullName = action.fullName.trim();
    if (fullName === "") return state;
    // "Nasr Aldin" → "Nasr": the owner can change it in the form.
    const first = fullName.split(/\s+/u)[0] ?? fullName;
    return {
      ...state,
      nameGiven: true,
      owner: {
        ...state.owner,
        fullName,
        preferredName: state.owner.preferredName === "" ? first : state.owner.preferredName,
      },
    };
  },
  owner_field: (state, action) => {
    const owner = { ...state.owner, [action.field]: action.value };
    const clears =
      state.ownerError !== null &&
      (state.ownerError.field === action.field || state.ownerError.field === "form");
    const nameGiven =
      state.nameGiven || (action.field === "fullName" && action.value.trim() !== "");
    return { ...state, owner, nameGiven, ownerError: clears ? null : state.ownerError };
  },
  busy: (state, action) => ({ ...state, busy: action.busy }),
  owner_refused: (state, action) => ({
    ...state,
    busy: false,
    ownerDeferred: false,
    step: state.ownerDeferred ? "owner" : state.step,
    furthestStep: state.ownerDeferred ? "owner" : state.furthestStep,
    ownerError: action.error,
    breachedPassword: action.breached === true ? state.owner.password : state.breachedPassword,
  }),
  defer_owner: (state) => ({
    ...state,
    busy: false,
    ownerError: null,
    ownerDeferred: true,
    step: "about",
    furthestStep: further(state.furthestStep, "about"),
  }),
  owner_created: (state, action) => ({
    ...state,
    busy: false,
    ownerDeferred: false,
    ownerError: null,
    recoveryCodes: action.recoveryCodes,
    // The password is not kept once the owner exists.
    owner: { ...state.owner, password: "", confirm: "", setupCode: "" },
    breachedPassword: null,
    step: "touch_id",
    furthestStep: further(state.furthestStep, "touch_id"),
  }),
  owner_created_background: (state, action) => ({
    ...state,
    ownerDeferred: false,
    ownerError: null,
    recoveryCodes: action.recoveryCodes,
    // The password is not kept once the owner exists.
    owner: { ...state.owner, password: "", confirm: "", setupCode: "" },
    breachedPassword: null,
  }),
  touch_id: (state, action) => {
    const step = action.state === "added" || action.state === "skipped" ? "recovery" : state.step;
    return {
      ...state,
      touchId: action.state,
      step,
      furthestStep: further(state.furthestStep, step),
    };
  },
  codes: (state, action) => ({
    ...state,
    recoveryCodes: action.codes,
    codesSaved: false,
    busy: false,
  }),
  reauth: (state, action) => ({
    ...state,
    busy: false,
    reauth: action.for === null ? null : { for: action.for, error: action.error ?? null },
  }),
  codes_saved: (state, action) => ({ ...state, codesSaved: action.saved }),
  about: (state, action) => ({
    ...state,
    about: { ...state.about, ...action.change },
    furthestStep: state.step === "about" ? "about" : state.furthestStep,
  }),
  hours_answered: (state) => ({ ...state, hoursAnswered: true }),
  defer_about: (state) => ({
    ...state,
    busy: false,
    aboutDeferred: true,
    step: "workspace",
    furthestStep: further(state.furthestStep, "workspace"),
  }),
  about_synced: (state) => ({ ...state, aboutDeferred: false }),
  workspace: (state, action) => ({
    ...state,
    workspace: { ...state.workspace, ...action.change },
    error: null,
  }),
  workspace_named: (state) => ({ ...state, workspaceNamed: true }),
  error: (state, action) => ({ ...state, error: action.key, busy: false }),
  touch_id_settle: (state) => ({
    ...state,
    busy: false,
    touchId: state.touchId === "waiting" ? "cancelled" : state.touchId,
    server: state.server.state === "checking" ? { state: "idle" } : state.server,
  }),
};

export function reduce(state: FlowState, action: Action): FlowState {
  return (reduceHandlers[action.type] as (s: FlowState, a: Action) => FlowState)(state, action);
}

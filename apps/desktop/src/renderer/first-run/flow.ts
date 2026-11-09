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
  /** Conversation: B1 asks the name in chat before opening the form. */
  nameGiven: boolean;
  where: "this_mac" | "server" | null;
  serverInput: string;
  server: ServerStatus;
  owner: OwnerForm;
  ownerError: FieldError | null;
  /** The last password the server called breached (cleared when the password changes). */
  breachedPassword: string | null;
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
    nameGiven: false,
    where: null,
    serverInput: "",
    server: { state: "idle" },
    owner: { fullName: "", preferredName: "", email: "", password: "", confirm: "", setupCode: "" },
    ownerError: null,
    breachedPassword: null,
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
    const step: Step = !progress.touchIdDecided
      ? "touch_id"
      : !progress.codesSaved
        ? "recovery"
        : "about";
    return {
      ...state,
      step,
      resumedAt: step,
      where: at.where,
      nameGiven: true,
      touchId: progress.touchIdDecided ? "skipped" : "offer",
      codesSaved: progress.codesSaved,
      owner: { ...state.owner, preferredName: at.ownerName ?? "" },
    };
  }
  if (at.where !== null) return { ...state, step: "owner", where: at.where };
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

/** Why B1's Continue is off, or null when the form can be sent. */
export function ownerFormProblem(state: FlowState, needsSetupCode: boolean): FieldError | null {
  const { owner } = state;
  if (owner.fullName.trim() === "") return { field: "fullName", key: "firstRun.owner.required" };
  if (owner.preferredName.trim() === "") {
    return { field: "preferredName", key: "firstRun.owner.required" };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(owner.email.trim())) {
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
  | { type: "choose_where"; where: "this_mac" | "server" }
  | { type: "server_input"; value: string }
  | { type: "server_checking" }
  | { type: "server_checked"; status: ServerStatus }
  | { type: "give_name"; fullName: string }
  | { type: "owner_field"; field: keyof OwnerForm; value: string }
  | { type: "busy"; busy: boolean }
  | { type: "owner_refused"; error: FieldError; breached?: boolean }
  | { type: "owner_created"; recoveryCodes: readonly string[] }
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
  | { type: "workspace"; change: Partial<FlowState["workspace"]> }
  | { type: "workspace_named" }
  | { type: "error"; key: string | null }
  /** A bridge call failed: nothing is left waiting (Touch ID, a server check). */
  | { type: "touch_id_settle" };

/** The next step after `step` in the order of docs/17 (B1b/B1c follow B1). */
export function nextStep(step: Step): Step {
  const order: Step[] = [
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
  return order[Math.min(order.indexOf(step) + 1, order.length - 1)] ?? "done";
}

export function reduce(state: FlowState, action: Action): FlowState {
  switch (action.type) {
    case "start":
      return { ...state, step: "where" };
    case "go":
      return { ...state, step: action.step, error: null };
    case "choose_where":
      return {
        ...state,
        where: action.where,
        server: action.where === "server" ? state.server : { state: "idle" },
      };
    case "server_input":
      return { ...state, serverInput: action.value, server: { state: "idle" } };
    case "server_checking":
      return { ...state, server: { state: "checking" } };
    case "server_checked":
      return { ...state, server: action.status };
    case "give_name": {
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
    }
    case "owner_field": {
      const owner = { ...state.owner, [action.field]: action.value };
      const clears =
        state.ownerError !== null &&
        (state.ownerError.field === action.field || state.ownerError.field === "form");
      return { ...state, owner, ownerError: clears ? null : state.ownerError };
    }
    case "busy":
      return { ...state, busy: action.busy };
    case "owner_refused":
      return {
        ...state,
        busy: false,
        ownerError: action.error,
        breachedPassword: action.breached === true ? state.owner.password : state.breachedPassword,
      };
    case "owner_created":
      return {
        ...state,
        busy: false,
        ownerError: null,
        recoveryCodes: action.recoveryCodes,
        // The password is not kept once the owner exists.
        owner: { ...state.owner, password: "", confirm: "", setupCode: "" },
        breachedPassword: null,
        step: "touch_id",
      };
    case "touch_id":
      return {
        ...state,
        touchId: action.state,
        step: action.state === "added" || action.state === "skipped" ? "recovery" : state.step,
      };
    case "codes":
      return { ...state, recoveryCodes: action.codes, codesSaved: false, busy: false };
    case "reauth":
      return {
        ...state,
        busy: false,
        reauth: action.for === null ? null : { for: action.for, error: action.error ?? null },
      };
    case "codes_saved":
      return { ...state, codesSaved: action.saved };
    case "about":
      return { ...state, about: { ...state.about, ...action.change } };
    case "hours_answered":
      return { ...state, hoursAnswered: true };
    case "workspace":
      return { ...state, workspace: { ...state.workspace, ...action.change }, error: null };
    case "workspace_named":
      return { ...state, workspaceNamed: true };
    case "error":
      return { ...state, error: action.key, busy: false };
    case "touch_id_settle":
      return {
        ...state,
        busy: false,
        touchId: state.touchId === "waiting" ? "cancelled" : state.touchId,
        server: state.server.state === "checking" ? { state: "idle" } : state.server,
      };
  }
}

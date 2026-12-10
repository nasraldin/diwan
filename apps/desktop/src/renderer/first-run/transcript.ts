import type { PresetId, UpdatePreference } from "@diwan/contracts";

import {
  type FlowState,
  type Step,
  passwordError,
  passwordStrength,
  stepIndex,
  workingDays,
} from "./flow.js";

/**
 * The Conversation layout's script (S12 v2, Figma 47:2226 … 53:18269). Everything Diwan says and
 * every answer shown is derived from the flow state, so the conversation is deterministic and
 * switching layouts mid-flow keeps it (P2, docs/17 L1–L2: no AI, nothing typed is sent anywhere).
 * Pure: no React, no i18n instance; texts are i18n keys the layout resolves.
 */

/** A text to show: an i18n key (arguments may be texts too), what the owner typed, or weekdays. */
export type Text =
  | { readonly key: string; readonly values?: Readonly<Record<string, Text>> }
  | { readonly literal: string }
  /** ISO weekdays (7 = Sunday), shown as the locale's short day names. */
  | { readonly days: readonly number[] };

const k = (key: string, values?: Record<string, Text>): Text =>
  values === undefined ? { key } : { key, values };
const lit = (literal: string): Text => ({ literal });

/** Copy shared with the Step-by-step layout (same Figma text in both). */
export const SHARED = {
  thisMac: "firstRun.where.thisMac",
  thisMacDescription: "firstRun.where.thisMacDescription",
  recommended: "firstRun.where.recommended",
  server: "firstRun.where.server",
  serverDescription: "firstRun.where.serverDescription",
  checking: "firstRun.server.statusChecking",
  connected: "firstRun.server.statusReachable",
  taken: "firstRun.server.statusTaken",
  continue: "firstRun.steps.continue",
  useThisMac: "firstRun.server.useThisMac",
  checkAgain: "firstRun.server.checkAgain",
  signInInstead: "firstRun.server.signInInstead",
  useDifferent: "firstRun.server.useDifferent",
  setUpTouchId: "firstRun.touchId.setUp",
  skipTouchId: "firstRun.touchId.skip",
  tryAgain: "firstRun.touchId.tryAgain",
  codesSaved: "firstRun.recovery.saved",
  sunThu: "firstRun.about.sunThu",
  monFri: "firstRun.about.monFri",
  hear: {
    needs_me_only: "firstRun.about.hear.needs_me_only",
    balanced: "firstRun.about.hear.balanced",
    everything: "firstRun.about.hear.everything",
  } satisfies Record<UpdatePreference, string>,
  preset: {
    supervised: "preset.supervised",
    balanced: "preset.balanced",
    autopilot: "preset.autopilot",
  } satisfies Record<PresetId, string>,
} as const;

/** The server check's error line (Field Status) for each failure code. */
export const serverErrorKey = (code: string): string => `firstRun.server.error.${code}`;

export type ReplyId =
  | "this_mac"
  | "server"
  | "continue_server"
  | "use_this_mac"
  | "check_again"
  | "sign_in"
  | "different_server"
  | "touch_id"
  | "skip_touch_id"
  | "hours_sun_thu"
  | "hours_mon_fri"
  | "hours_custom"
  | "hear_balanced"
  | "hear_needs_me_only"
  | "hear_everything"
  | "name_home"
  | "name_work"
  | "name_personal"
  | "go_with"
  | "explain"
  | "stricter";

/** A quick reply (or an A2 choice card): what picking it does, and its label. */
export interface Reply {
  readonly id: ReplyId;
  readonly text: Text;
}

export type FieldStatusTone = "Checking" | "Success" | "Error" | "Taken";

export type Message =
  | { readonly kind: "time" }
  | { readonly kind: "assistant"; readonly text: Text; readonly avatar: boolean }
  | { readonly kind: "you"; readonly text: Text }
  /** A2: the two choice cards, inline; `active` while they can still be picked. */
  | {
      readonly kind: "where";
      readonly selected: "this_mac" | "server" | null;
      readonly active: boolean;
      readonly replies: readonly Reply[];
    }
  | { readonly kind: "status"; readonly tone: FieldStatusTone; readonly text: Text }
  /** The answers Diwan offers now; always the last message. The first is the default (↵). */
  | { readonly kind: "replies"; readonly replies: readonly Reply[]; readonly disabled: boolean };

/**
 * Something said that the state does not hold: a scripted answer to “Explain the presets”, or to
 * text Diwan cannot take. Shown at the end of its step, before that step's answers. `you` is
 * null when what the owner typed is not shown (see `interpret`).
 */
export interface Aside {
  readonly step: Step;
  readonly you: Text | null;
  readonly assistant: readonly Text[];
}

const index = stepIndex;

/** The workspace name suggestions (B3) and the answer that names each. */
export const NAME_REPLIES = {
  name_home: "firstRun.workspace.suggestHome",
  name_work: "firstRun.workspace.suggestWork",
  name_personal: "firstRun.workspace.suggestPersonal",
} as const;

const HEAR_REPLY: Readonly<Record<UpdatePreference, ReplyId>> = {
  balanced: "hear_balanced",
  needs_me_only: "hear_needs_me_only",
  everything: "hear_everything",
};

/** A flow resumed after a restart with the owner signed in: the earlier answers are gone. */
const isResumed = (state: FlowState): boolean => state.resumedAt !== null;

/** Whether the steps before `step` happened in this window (not before a restart). */
const seenBefore = (state: FlowState, step: Step): boolean =>
  state.resumedAt === null || index(state.resumedAt) < index(step);

type Draft =
  Exclude<Message, { kind: "assistant" }> | { readonly kind: "assistant"; readonly text: Text };

interface TranscriptCtx {
  readonly state: FlowState;
  readonly out: Draft[];
  readonly reached: (step: Step) => boolean;
  readonly past: (step: Step) => boolean;
  readonly current: (step: Step) => boolean;
  readonly resumed: boolean;
  readonly say: (key: string, values?: Record<string, Text>) => void;
  readonly you: (text: Text) => void;
  readonly end: (step: Step, replies: readonly Reply[] | null, disabled?: boolean) => void;
  readonly reply: (id: ReplyId, key: string, values?: Record<string, Text>) => Reply;
}

function appendServerBranch(ctx: TranscriptCtx): Reply[] | null {
  const { state, past, say, you, reply, out } = ctx;
  you(k(SHARED.server));
  say("firstRun.chat.server.ask");
  const { server } = state;
  const address = state.serverInput.trim();
  if (address !== "" && (server.state !== "idle" || past("where"))) you(lit(address));
  let replies: Reply[] | null = null;
  switch (server.state) {
    case "checking":
      say("firstRun.chat.server.checking");
      out.push({ kind: "status", tone: "Checking", text: k(SHARED.checking) });
      break;
    case "reachable":
      say("firstRun.chat.server.found");
      out.push({ kind: "status", tone: "Success", text: k(SHARED.connected) });
      replies = [
        reply("continue_server", SHARED.continue),
        reply("use_this_mac", SHARED.useThisMac),
      ];
      break;
    case "unreachable":
      say(
        server.code === "unreachable"
          ? "firstRun.chat.server.unreachable"
          : "firstRun.chat.server.refused",
      );
      out.push({ kind: "status", tone: "Error", text: k(serverErrorKey(server.code)) });
      replies = [reply("check_again", SHARED.checkAgain), reply("use_this_mac", SHARED.useThisMac)];
      break;
    case "taken":
      say("firstRun.chat.server.taken");
      out.push({ kind: "status", tone: "Taken", text: k(SHARED.taken) });
      replies = [
        reply("sign_in", SHARED.signInInstead),
        reply("different_server", SHARED.useDifferent),
      ];
      break;
    case "idle":
      break;
  }
  if (past("where") && server.state === "reachable") you(k(SHARED.continue));
  return replies;
}

/** A2 · Where Diwan runs (and the server branch, 48:3675). */
function appendWhere(ctx: TranscriptCtx): void {
  if (ctx.resumed || !ctx.reached("where")) return;
  const { state, current, past, say, you, end, reply, out } = ctx;
  let replies: Reply[] | null = null;
  const macConfirmed = state.where === "this_mac" && (past("where") || state.busy);
  say("firstRun.chat.where.ask");
  say("firstRun.chat.where.explain");
  out.push({
    kind: "where",
    selected: state.where === "this_mac" && !macConfirmed ? null : state.where,
    active: current("where") && !state.busy && state.server.state !== "checking",
    replies: [reply("this_mac", SHARED.thisMac), reply("server", SHARED.server)],
  });
  if (macConfirmed) {
    you(k(SHARED.thisMac));
    if (past("where")) say("firstRun.chat.where.done");
  } else if (state.where === "server") {
    replies = appendServerBranch(ctx);
  }
  end("where", replies);
}

function ownerPasswordHints(ctx: TranscriptCtx): void {
  const { state, say } = ctx;
  // As in the panel: refused or breached, or too short once the owner has moved on to
  // the confirmation (the field itself turns red when it loses focus).
  const { password, confirm } = state.owner;
  const error =
    passwordError(state) ??
    (password !== "" && confirm !== "" && passwordStrength(password, false) === "Weak"
      ? "firstRun.owner.passwordShort"
      : null);
  if (error === "firstRun.owner.passwordShort") say("firstRun.chat.owner.passwordShort");
  if (error === "firstRun.owner.passwordBreached") {
    say("firstRun.chat.owner.passwordBreached");
  }
}

/** B1 · Owner account (49:7805): the name in chat, then the form in the panel. */
function appendOwner(ctx: TranscriptCtx): void {
  if (ctx.resumed || !ctx.reached("owner")) return;
  const { state, current, past, say, you, end } = ctx;
  say("firstRun.chat.owner.askName");
  if (state.nameGiven || past("owner")) {
    const name = state.owner.fullName.trim() || state.owner.preferredName.trim();
    if (name !== "") {
      you(lit(name));
      say("firstRun.chat.owner.niceToMeet", { name: lit(name) });
    }
    say("firstRun.chat.owner.panelOpened");
    if (current("owner")) ownerPasswordHints(ctx);
  }
  end("owner", null);
}

/** B1b · Touch ID (50:10848); offered again after a restart unless it was added or skipped. */
function appendTouchId(ctx: TranscriptCtx): void {
  if (!ctx.reached("touch_id") || (ctx.resumed && ctx.state.resumedAt !== "touch_id")) return;
  const { state, resumed, current, say, you, end, reply } = ctx;
  // When the owner moved ahead while the local service was starting, Touch ID hasn't been shown yet.
  if (!current("touch_id") && state.touchId !== "added" && state.touchId !== "skipped") return;
  let replies: Reply[] | null = null;
  if (!resumed) say("firstRun.chat.touchId.created");
  switch (state.touchId) {
    case "offer":
      say("firstRun.chat.touchId.offer");
      replies = [
        reply("touch_id", SHARED.setUpTouchId),
        reply("skip_touch_id", SHARED.skipTouchId),
      ];
      break;
    case "waiting":
    case "added":
      say("firstRun.chat.touchId.offer");
      you(k(SHARED.setUpTouchId));
      break;
    case "cancelled":
      say("firstRun.chat.touchId.offer");
      you(k(SHARED.setUpTouchId));
      say("firstRun.chat.touchId.cancelled");
      replies = [reply("touch_id", SHARED.tryAgain), reply("skip_touch_id", SHARED.skipTouchId)];
      break;
    case "unavailable":
      say("firstRun.chat.touchId.unavailable");
      replies = [reply("skip_touch_id", SHARED.continue)];
      break;
    case "skipped":
      say("firstRun.chat.touchId.offer");
      you(k(SHARED.skipTouchId));
      break;
  }
  end("touch_id", replies, state.busy);
}

/**
 * B1c · Recovery codes (50:16645). After a restart the codes are new ones (the first were never
 * confirmed saved), and whether Touch ID was added before it is not known here.
 */
function appendRecovery(ctx: TranscriptCtx): void {
  if (
    !ctx.reached("recovery") ||
    (ctx.resumed && index(ctx.state.resumedAt ?? "recovery") > index("recovery"))
  ) {
    return;
  }
  const { state, resumed, current, say, you, end } = ctx;
  if (!current("recovery") && !state.codesSaved) return;
  if (seenBefore(state, "recovery")) {
    say(
      state.touchId === "added"
        ? "firstRun.chat.recovery.touchIdOn"
        : "firstRun.chat.recovery.passwordOnly",
    );
  }
  say("firstRun.chat.recovery.save");
  if (resumed) say("firstRun.chat.recovery.newCodes");
  if (state.codesSaved) {
    you(k(SHARED.codesSaved));
    say("firstRun.chat.recovery.ready");
  }
  end("recovery", null);
}

function appendHoursAnswered(ctx: TranscriptCtx): Reply[] | null {
  const { state, past, say, you, reply } = ctx;
  const { about } = state;
  const hours = lit(`${about.start}–${about.end}`);
  if (about.days === "custom") {
    you(k("firstRun.chat.about.customHours"));
    say("firstRun.chat.about.customSet");
  } else if (about.days === "sun_thu") {
    you(k("firstRun.chat.about.sunThuAnswer"));
    say("firstRun.chat.about.sunThuSet", { hours });
  } else {
    you(k("firstRun.chat.about.monFriAnswer"));
    say("firstRun.chat.about.monFriSet", { hours });
  }
  say("firstRun.chat.about.askHear");
  if (past("about")) {
    you(k(SHARED.hear[about.hear]));
    say(`firstRun.chat.about.heard.${about.hear}`);
    return null;
  }
  const order: UpdatePreference[] = ["balanced", "needs_me_only", "everything"];
  return order.map((hear) => reply(HEAR_REPLY[hear], SHARED.hear[hear]));
}

/** B2 · About you (51:15276): working hours, then how much to hear. */
function appendAbout(ctx: TranscriptCtx): void {
  if (!ctx.reached("about")) return;
  const { state, past, say, end, reply } = ctx;
  if (state.codesElsewhere) say("firstRun.chat.codesElsewhere");
  const name = state.owner.preferredName.trim();
  if (name === "") say("firstRun.chat.about.askHoursUnnamed");
  else say("firstRun.chat.about.askHours", { name: lit(name) });
  const replies: Reply[] | null =
    state.hoursAnswered || past("about")
      ? appendHoursAnswered(ctx)
      : [
          reply("hours_sun_thu", "firstRun.chat.about.sunThuReply"),
          reply("hours_mon_fri", "firstRun.chat.about.monFriReply"),
          reply("hours_custom", "firstRun.chat.about.customHours"),
        ];
  end("about", replies, state.busy);
}

/** B3 · First workspace (52:17024): the name in chat, colour and icon in the panel. */
function appendWorkspace(ctx: TranscriptCtx): void {
  if (!ctx.reached("workspace")) return;
  const { state, past, say, you, end, reply } = ctx;
  let replies: Reply[] | null = null;
  say("firstRun.chat.workspace.ask");
  if (state.workspaceNamed || past("workspace")) {
    const name = lit(state.workspace.name.trim());
    you(name);
    say("firstRun.chat.workspace.named", { name });
  } else {
    replies = (Object.keys(NAME_REPLIES) as (keyof typeof NAME_REPLIES)[]).map((id) =>
      reply(id, NAME_REPLIES[id]),
    );
  }
  end("workspace", replies);
}

/** B3b · Agent freedom (53:18269). */
function appendFreedom(ctx: TranscriptCtx): void {
  if (!ctx.reached("freedom")) return;
  const { state, current, past, say, you, end, reply } = ctx;
  const name = lit(state.workspace.name.trim());
  const preset = k(SHARED.preset[state.workspace.preset]);
  say("firstRun.chat.freedom.ask", { name });
  const creating = current("freedom") && state.busy;
  const replies: Reply[] = [
    reply("go_with", "firstRun.chat.freedom.goWith", { preset }),
    reply("explain", "firstRun.chat.freedom.explain"),
  ];
  if (state.workspace.preset !== "supervised") {
    replies.push(reply("stricter", "firstRun.chat.freedom.stricter"));
  }
  end("freedom", creating ? null : replies);
  if (creating || past("freedom")) {
    you(k("firstRun.chat.freedom.goWith", { preset }));
    say("firstRun.chat.freedom.creating", { name });
  }
}

/** The conversation for this state, oldest first. */
export function transcript(state: FlowState, asides: readonly Aside[] = []): Message[] {
  const at = index(state.step);
  const reached = (step: Step) => at >= index(step);
  const past = (step: Step) => at > index(step);
  const current = (step: Step) => state.step === step;
  const resumed = isResumed(state);

  const out: Draft[] = [{ kind: "time" }];
  const say = (key: string, values?: Record<string, Text>) => {
    out.push({ kind: "assistant", text: k(key, values) });
  };
  const you = (text: Text) => {
    out.push({ kind: "you", text });
  };
  /** Closes a step: its asides, then (on the current step) the answers it offers. */
  const end = (step: Step, replies: readonly Reply[] | null, disabled = false) => {
    for (const aside of asides) {
      if (aside.step !== step) continue;
      if (aside.you !== null) you(aside.you);
      for (const text of aside.assistant) out.push({ kind: "assistant", text });
    }
    if (current(step) && replies !== null) out.push({ kind: "replies", replies, disabled });
  };
  const reply = (id: ReplyId, key: string, values?: Record<string, Text>): Reply => ({
    id,
    text: k(key, values),
  });

  const ctx: TranscriptCtx = {
    state,
    out,
    reached,
    past,
    current,
    resumed,
    say,
    you,
    end,
    reply,
  };

  // After a restart only what this window knows is said: no answers from before it.
  if (resumed) say("firstRun.chat.resumed");
  appendWhere(ctx);
  appendOwner(ctx);
  appendTouchId(ctx);
  appendRecovery(ctx);
  appendAbout(ctx);
  appendWorkspace(ctx);
  appendFreedom(ctx);

  // The avatar shows on the first bubble of each run of Diwan messages.
  return out.map((message, i): Message => {
    if (message.kind !== "assistant") return message;
    return { kind: "assistant", text: message.text, avatar: out[i - 1]?.kind !== "assistant" };
  });
}

/** What digits 1–9 (and a typed label) can pick now: the answers, or the A2 cards. */
export function pickable(messages: readonly Message[]): readonly Reply[] {
  const last = messages.at(-1);
  if (last?.kind === "replies") return last.disabled ? [] : last.replies;
  const where = messages.find((message) => message.kind === "where");
  return where?.kind === "where" && where.active ? where.replies : [];
}

/**
 * What a typed message means, given the labels of the answers on offer. `unknown` says whether
 * the text may be shown back as the owner's message: never during the account steps (B1–B1c),
 * where it could be a password typed in the wrong box (L2: secrets go in forms only).
 */
export type Intent =
  | { readonly kind: "reply"; readonly id: ReplyId }
  | { readonly kind: "name" | "server" | "workspace"; readonly value: string }
  | { readonly kind: "unknown"; readonly echo: boolean };

/** The account steps: what is typed in the chat then is never shown or kept. */
const SECURE: ReadonlySet<Step> = new Set<Step>(["owner", "touch_id", "recovery"]);

/** The question that takes free text now, if any (B1 name, A2 server address, B3 name). */
export function freeTextSlot(state: FlowState): "name" | "server" | "workspace" | null {
  if (state.busy) return null;
  if (state.step === "owner" && !state.nameGiven) return "name";
  if (state.step === "where" && state.where === "server" && state.server.state !== "checking") {
    return "server";
  }
  if (state.step === "workspace") return "workspace";
  return null;
}

const ARABIC_DIGITS: Readonly<Record<string, string>> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

/**
 * Normalises typed English or Arabic text for local intent matching: ASCII digits, lower case,
 * unified Arabic letter forms (no diacritics, أ/إ/آ→ا, ى→ي, ة→ه), punctuation collapsed to spaces.
 */
function normalizeForMatch(value: string): string {
  return value
    .replace(/[٠-٩۰-۹]/gu, (digit) => ARABIC_DIGITS[digit] ?? digit)
    .toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/gu, "")
    .replace(/[أإآٱ]/gu, "ا")
    .replaceAll("ى", "ي")
    .replaceAll("ة", "ه")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Splits normalised text into tokens and adds Arabic stems without leading "ال" (الماك → ماك). */
function tokenSet(normalised: string): Set<string> {
  const tokens = new Set<string>();
  for (const token of normalised.split(" ")) {
    if (token === "") continue;
    tokens.add(token);
    if (token.startsWith("ال") && token.length >= 4) tokens.add(token.slice(2));
  }
  return tokens;
}

/** Stop words ignored when matching a typed sentence against an offered reply's label. */
const STOP_WORDS: ReadonlySet<string> = new Set([
  "a",
  "an",
  "and",
  "at",
  "be",
  "by",
  "can",
  "do",
  "for",
  "from",
  "i",
  "in",
  "is",
  "it",
  "just",
  "let",
  "lets",
  "me",
  "my",
  "of",
  "on",
  "or",
  "please",
  "run",
  "should",
  "that",
  "the",
  "this",
  "to",
  "use",
  "want",
  "we",
  "with",
  "you",
  "your",
  "ان",
  "انا",
  "اريد",
  "علي",
  "في",
  "من",
  "هذا",
  "هذه",
  "مع",
  "الي",
  "او",
  "هو",
  "هي",
  "شغله",
  "تشغيل",
  "استخدم",
  "استخدام",
  "فضلك",
]);

/**
 * Natural English and normalised Arabic phrases for each scripted choice during setup (before any
 * AI model is configured). Free-text workspace suggestions (`name_*`) are intentionally omitted so
 * custom workspace names like "Home Lab" or "My work apps" are never hijacked.
 */
const REPLY_PHRASES: Readonly<Partial<Record<ReplyId, readonly string[]>>> = {
  this_mac: [
    "mac",
    "macbook",
    "this mac",
    "on mac",
    "my mac",
    "local",
    "locally",
    "here",
    "this machine",
    "this computer",
    "this device",
    "my computer",
    "my machine",
    "my device",
    "laptop",
    "desktop",
    "recommended",
    "ماك",
    "جهاز ماك",
    "جهازي",
    "هذا الجهاز",
    "الجهاز",
    "محلي",
    "محليا",
    "هنا",
    "الكمبيوتر",
    "الحاسوب",
    "كمبيوتري",
    "حاسوبي",
    "الموصي",
  ],
  server: [
    "server",
    "my server",
    "on server",
    "remote",
    "vps",
    "linux",
    "docker",
    "cloud",
    "self host",
    "selfhost",
    "tailscale",
    "host",
    "external",
    "خادم",
    "خادمي",
    "سيرفر",
    "سيرفري",
    "عن بعد",
    "بعيد",
    "سحابي",
    "استضافه",
  ],
  continue_server: [
    "continue",
    "next",
    "proceed",
    "go",
    "go ahead",
    "connect",
    "use it",
    "looks good",
    "confirm",
    "yes",
    "yep",
    "yeah",
    "ok",
    "okay",
    "sure",
    "متابعه",
    "تابع",
    "استمر",
    "استمرار",
    "التالي",
    "نعم",
    "اجل",
    "تمام",
    "موافق",
    "حسنا",
    "كمل",
    "اتصل",
  ],
  use_this_mac: [
    "mac",
    "macbook",
    "this mac",
    "on mac",
    "use mac",
    "local",
    "locally",
    "instead",
    "here",
    "switch to mac",
    "ماك",
    "جهازي",
    "هذا الجهاز",
    "محلي",
    "بدلا",
    "استخدم ماك",
  ],
  check_again: [
    "check",
    "check again",
    "retry",
    "try again",
    "again",
    "recheck",
    "test",
    "refresh",
    "تحقق",
    "اعاده",
    "حاول",
    "مجددا",
    "مره اخري",
    "فحص",
  ],
  sign_in: ["sign in", "signin", "login", "log in", "تسجيل الدخول", "سجل الدخول", "دخول", "ادخل"],
  different_server: [
    "different",
    "another",
    "other",
    "change",
    "new server",
    "change server",
    "اخر",
    "مختلف",
    "غيره",
    "تغيير",
    "خادم اخر",
    "سيرفر اخر",
  ],
  touch_id: [
    "touch id",
    "touchid",
    "fingerprint",
    "biometric",
    "set up",
    "setup",
    "enable",
    "turn on",
    "yes",
    "yep",
    "yeah",
    "sure",
    "ok",
    "okay",
    "try again",
    "retry",
    "بصمه",
    "تفعيل",
    "فعل",
    "اعداد",
    "نعم",
    "اجل",
    "تمام",
    "موافق",
    "حاول",
    "مجددا",
  ],
  skip_touch_id: [
    "skip",
    "not now",
    "later",
    "no",
    "nope",
    "nah",
    "password",
    "use password",
    "continue",
    "next",
    "تخطي",
    "تخط",
    "ليس الان",
    "لاحقا",
    "لا",
    "كلمه المرور",
    "بكلمه المرور",
    "متابعه",
    "التالي",
    "بدون",
  ],
  hours_sun_thu: [
    "sun",
    "sunday",
    "thu",
    "thursday",
    "sun thu",
    "sunday to thursday",
    "gulf",
    "middle east",
    "احد",
    "خميس",
    "خليج",
  ],
  hours_mon_fri: [
    "mon",
    "monday",
    "fri",
    "friday",
    "mon fri",
    "monday to friday",
    "weekdays",
    "western",
    "اثنين",
    "جمعه",
  ],
  hours_custom: [
    "custom",
    "other",
    "different",
    "choose",
    "change",
    "my own",
    "pick",
    "edit",
    "flexible",
    "night",
    "evening",
    "مخصص",
    "اخري",
    "غير",
    "تغيير",
    "اختيار",
    "ساعات اخري",
    "مختلفه",
  ],
  hear_balanced: [
    "balanced",
    "balance",
    "normal",
    "medium",
    "moderate",
    "default",
    "recommended",
    "middle",
    "standard",
    "متوازن",
    "متوسط",
    "عادي",
    "افتراضي",
    "وسط",
    "معتدل",
    "موصي",
  ],
  hear_needs_me_only: [
    "only",
    "needs me",
    "minimal",
    "quiet",
    "less",
    "urgent",
    "important",
    "approvals",
    "critical",
    "low",
    "rarely",
    "silent",
    "فقط",
    "تدخلي",
    "يحتاجني",
    "ضروري",
    "مهم",
    "قليل",
    "هادي",
    "حرج",
    "موافقات",
  ],
  hear_everything: [
    "everything",
    "all",
    "every",
    "full",
    "verbose",
    "loud",
    "always",
    "max",
    "كل",
    "كل شيء",
    "جميع",
    "دائما",
    "كامل",
  ],
  go_with: [
    "go",
    "go with",
    "balanced",
    "create",
    "ok",
    "okay",
    "yes",
    "yep",
    "yeah",
    "sure",
    "looks good",
    "sounds good",
    "good",
    "fine",
    "proceed",
    "continue",
    "done",
    "finish",
    "start",
    "approve",
    "default",
    "keep",
    "اعتماد",
    "اعتمد",
    "موافق",
    "نعم",
    "اجل",
    "تمام",
    "حسنا",
    "متوازن",
    "انشاء",
    "متابعه",
    "تابع",
    "ابدا",
    "جيد",
    "ممتاز",
    "افتراضي",
  ],
  explain: [
    "explain",
    "details",
    "info",
    "more",
    "help",
    "tell me",
    "presets",
    "options",
    "difference",
    "compare",
    "meaning",
    "what are",
    "what is",
    "اشرح",
    "شرح",
    "وضح",
    "تفاصيل",
    "ما هي",
    "ما الفرق",
    "خيارات",
    "مساعده",
    "اخبرني",
  ],
  stricter: [
    "strict",
    "stricter",
    "supervised",
    "safer",
    "safe",
    "careful",
    "more control",
    "ask me",
    "tighter",
    "lock",
    "restrict",
    "cautious",
    "تشديد",
    "اشد",
    "اكثر",
    "صارم",
    "مراقب",
    "رقابه",
    "امن",
    "حذر",
    "تحكم",
    "اسالني",
  ],
};

function looksLikeServerAddress(text: string): boolean {
  if (/\s/u.test(text)) return false;
  return (
    text.includes("://") ||
    /^localhost(?::\d+)?(?:\/.*)?$/iu.test(text) ||
    /^[^\s/]+\.[^\s/]+/u.test(text) ||
    /^[^\s:]+:\d+(?:\/.*)?$/u.test(text)
  );
}

function matchesPhrase(normalised: string, tokens: ReadonlySet<string>, phrase: string): boolean {
  if (!phrase.includes(" ")) return tokens.has(phrase);
  return ` ${normalised} `.includes(` ${phrase} `);
}

function matchesOption(
  normalised: string,
  tokens: ReadonlySet<string>,
  option: { readonly id: ReplyId; readonly label: string },
): boolean {
  const phrases = REPLY_PHRASES[option.id];
  if (phrases?.some((phrase) => matchesPhrase(normalised, tokens, phrase)) === true) return true;
  const labelTokens = [...tokenSet(normalizeForMatch(option.label))].filter(
    (token) => token.length >= 2 && !STOP_WORDS.has(token),
  );
  return labelTokens.some((token) => tokens.has(token));
}

function matchNaturalReply(
  normalised: string,
  options: readonly { readonly id: ReplyId; readonly label: string }[],
): ReplyId | null {
  if (normalised === "" || options.length === 0) return null;
  const tokens = tokenSet(normalised);
  const hits = options.filter((option) => matchesOption(normalised, tokens, option));
  return hits.length === 1 ? (hits[0]?.id ?? null) : null;
}

/**
 * Reads what the owner typed: a digit (1–9 / ١–٩) picks that answer, an answer's label or natural
 * English/Arabic phrasing matching a single offered answer picks it, an open free-text question
 * takes manual input (names, server addresses, workspace names), and anything else is unrecognised.
 */
export function interpret(
  state: FlowState,
  typed: string,
  options: readonly { readonly id: ReplyId; readonly label: string }[],
): Intent {
  const text = typed.trim();
  const slot = freeTextSlot(state);
  const asciiDigit = text.replace(/[٠-٩۰-۹]/gu, (digit) => ARABIC_DIGITS[digit] ?? digit);
  if (/^[1-9]$/u.test(asciiDigit)) {
    const option = options[Number(asciiDigit) - 1];
    if (option !== undefined) return { kind: "reply", id: option.id };
    if (slot === null) return { kind: "unknown", echo: !SECURE.has(state.step) };
  }
  const normalised = normalizeForMatch(text);
  const exact = options.find((option) => normalizeForMatch(option.label) === normalised);
  if (exact !== undefined && normalised !== "") return { kind: "reply", id: exact.id };
  if (slot === "name" || slot === "workspace") {
    return text !== ""
      ? { kind: slot, value: text }
      : { kind: "unknown", echo: !SECURE.has(state.step) };
  }
  if (slot === "server" && looksLikeServerAddress(text)) return { kind: "server", value: text };
  const natural = matchNaturalReply(normalised, options);
  if (natural !== null) return { kind: "reply", id: natural };
  if (slot !== null && text !== "") return { kind: slot, value: text };
  return { kind: "unknown", echo: !SECURE.has(state.step) };
}

// "Your setup so far" (So-far Items).

export type SoFarState = "Done" | "Current" | "Upcoming";
export interface SoFar {
  readonly label: string;
  readonly state: SoFarState;
  readonly value: Text;
}

/** The dash of an item not reached yet. A mark, not words: the same in every language. */
export const NO_VALUE = "—";

function daysText(about: FlowState["about"]): Text {
  if (about.days === "sun_thu") return k(SHARED.sunThu);
  if (about.days === "mon_fri") return k(SHARED.monFri);
  return { days: workingDays(about) };
}

/**
 * The four So-far Items of the sidebar, in both layouts (Figma S12: Runs on, Your account, About
 * you, First workspace). A step's value shows as soon as the owner gives it; a step not reached
 * shows the dash.
 */
export function soFar(state: FlowState): SoFar[] {
  const at = index(state.step);
  const stage = (from: Step, to: Step = from): SoFarState => {
    if (at > index(to)) return "Done";
    if (at >= index(from)) return "Current";
    return "Upcoming";
  };
  const item = (label: string, itemState: SoFarState, value: () => Text): SoFar => ({
    label: `firstRun.sidebar.${label}`,
    state: itemState,
    value: itemState === "Upcoming" ? lit(NO_VALUE) : value(),
  });
  const v = (key: string) => k(`firstRun.chat.soFar.${key}`);
  const waiting = v("waiting");
  const answer = (itemState: SoFarState, text: string): Text => {
    if (text !== "") return lit(text);
    return itemState === "Current" ? waiting : lit(NO_VALUE);
  };

  const runsOn = item("runsOn", stage("where"), () => {
    if (state.where === "this_mac") return k("firstRun.sidebar.thisMac");
    if (state.where !== "server") return isResumed(state) ? lit(NO_VALUE) : waiting;
    if (at > index("where")) return k("firstRun.sidebar.myServer");
    switch (state.server.state) {
      case "idle":
        return waiting;
      case "checking":
        return v("serverChecking");
      case "reachable":
        return v("serverConnected");
      case "unreachable":
        return v("serverUnreachable");
      case "taken":
        return v("serverTaken");
    }
  });

  // The account step is done once the recovery codes are saved (B1c), not only when B2 starts.
  let accountState = stage("owner", "recovery");
  if (state.step === "recovery" && state.codesSaved) accountState = "Done";
  const account = item("account", accountState, () =>
    answer(accountState, state.owner.fullName.trim() || state.owner.preferredName.trim()),
  );

  const aboutState = stage("about");
  const about = item("about", aboutState, () => {
    if (aboutState === "Current" && !state.hoursAnswered) return waiting;
    return k("firstRun.sidebar.aboutValue", {
      days: daysText(state.about),
      hours: lit(`${state.about.start}–${state.about.end}`),
    });
  });

  const workspaceState = stage("workspace", "freedom");
  const workspace = item("workspace", workspaceState, () =>
    answer(
      workspaceState,
      state.workspaceNamed || at > index("workspace") ? state.workspace.name.trim() : "",
    ),
  );

  return [runsOn, account, about, workspace];
}

/** Short day names in the locale's list form ("Sun, Mon and Tue"). */
export function formatDays(days: readonly number[], intl: string): string {
  const weekday = new Intl.DateTimeFormat(intl, { weekday: "short", timeZone: "UTC" });
  // 1 January 2024 was a Monday: ISO weekday d falls on 2024-01-0d.
  const names = days.map((day) => weekday.format(Date.UTC(2024, 0, day)));
  return new Intl.ListFormat(intl, { style: "short", type: "conjunction" }).format(names);
}

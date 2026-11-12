import {
  type ActionContext,
  type PolicyConditions,
  type Risk,
  type WeeklyWindow,
  normaliseRepoPath,
} from "@diwan/contracts";

/** A condition fact a rule can test (docs/07 §5). */
export type Fact = keyof PolicyConditions;

/** Whether a rule's conditions hold: `unknown` when a fact is missing or only partly matches. */
export type Match = "yes" | "no" | "unknown";

export interface ConditionResult {
  readonly match: Match;
  /** Facts that left the result `unknown`, in condition order. */
  readonly unsure: readonly Fact[];
}

const SPECIAL = /[.+^${}()|[\]\\]/g;

/**
 * A glob as a regular expression: `*` matches within one path segment, `**` across segments
 * (any character, line breaks included; a leading `**` segment also matches no segment), `?` one
 * character. Everything else is literal.
 */
export function globToRegExp(glob: string): RegExp {
  let source = "";
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob.charAt(index);
    if (char === "*") {
      if (glob.charAt(index + 1) === "*") {
        const segmentStart = index === 0 || glob.charAt(index - 1) === "/";
        if (segmentStart && glob.charAt(index + 2) === "/") {
          source += String.raw`(?:[\s\S]*/)?`;
          index += 2;
        } else {
          source += String.raw`[\s\S]*`;
          index += 1;
        }
      } else {
        source += "[^/]*";
      }
    } else if (char === "?") {
      source += "[^/]";
    } else {
      source += char.replace(SPECIAL, String.raw`\$&`);
    }
  }
  return new RegExp(`^${source}$`);
}

const testGlob = (glob: string, path: string, flags: string): boolean => {
  const pattern = new RegExp(globToRegExp(glob).source, flags);
  if (pattern.test(path)) return true;
  if (glob.includes("/")) return false;
  return pattern.test(path.slice(path.lastIndexOf("/") + 1));
};

/**
 * Whether `path` matches `glob`, after both are normalised (`./`, `//`, `..`, `\\`). As in
 * `.gitignore`, a glob without `/` also matches the last segment at any depth, so `*.env*`
 * matches `apps/server/.env`. A path that matches only when case is ignored (macOS file systems
 * ignore case by default) or can't be normalised is `unknown`: it tightens, never loosens.
 */
export function pathMatches(glob: string, path: string): Match {
  const normalPath = normaliseRepoPath(path);
  if (normalPath === null) return "unknown";
  const normalGlob = normaliseRepoPath(glob) ?? glob;
  if (testGlob(normalGlob, normalPath, "")) return "yes";
  return testGlob(normalGlob, normalPath, "i") ? "unknown" : "no";
}

const COMPARISON = /^(<=|>=|<|>|=)?(\d+(?:\.\d+)?)$/;

/** Whether `value` satisfies a comparison written as in config: `<50`, `>=3`, `10`. */
export function compares(comparison: string, value: number): boolean {
  const parsed = COMPARISON.exec(comparison);
  if (parsed === null) return false; // NumericComparison refuses this before it gets here.
  const limit = Number(parsed[2]);
  const operator = parsed[1] ?? "=";
  switch (operator) {
    case "<":
      return value < limit;
    case "<=":
      return value <= limit;
    case ">":
      return value > limit;
    case ">=":
      return value >= limit;
    default: // "=" or no operator
      return value === limit;
  }
}

const WEEKDAYS: Readonly<Record<string, number>> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

const minutes = (clock: string): number =>
  Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/** ISO weekday (1 = Monday) and minutes since midnight of `instant` in `timeZone`. */
export function localTime(instant: string, timeZone: string): { day: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const part = (type: string): string => parts.find((item) => item.type === type)?.value ?? "";
  return {
    day: WEEKDAYS[part("weekday")] ?? 0,
    minute: Number(part("hour")) * 60 + Number(part("minute")),
  };
}

/** The calendar date (`YYYY-MM-DD`) of `instant` in `timeZone`. */
export function localDate(instant: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(instant));
  const part = (type: string): string => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * Whether `instant` falls in the weekly window, read in `timeZone`. A window whose end is before
 * its start crosses midnight and belongs to the day it starts on; equal ends mean the whole day.
 */
export function inTimeWindow(window: WeeklyWindow, instant: string, timeZone: string): boolean {
  const { day, minute } = localTime(instant, timeZone);
  const start = minutes(window.start);
  const end = minutes(window.end);
  if (start === end) return window.days.includes(day);
  if (start < end) return window.days.includes(day) && minute >= start && minute < end;
  const previous = day === 1 ? 7 : day - 1;
  return (
    (window.days.includes(day) && minute >= start) ||
    (window.days.includes(previous) && minute < end)
  );
}

/**
 * Evaluates every condition of a rule; all must hold. A missing fact makes its condition
 * `unknown`, and so does a `paths` condition that only some of the touched paths match.
 * `risk` is the action's effective risk.
 */
const known = <T>(value: T | null, test: (value: T) => boolean): Match => {
  if (value === null) return "unknown";
  return test(value) ? "yes" : "no";
};

function matchPaths(globs: readonly string[], touched: readonly string[] | null): Match {
  if (touched === null) return "unknown";
  // Each path matches if any glob matches it; unsure paths and partial matches are unknown.
  const perPath = touched.map((path): Match => {
    const results = new Set(globs.map((glob) => pathMatches(glob, path)));
    if (results.has("yes")) return "yes";
    return results.has("unknown") ? "unknown" : "no";
  });
  const all = (value: Match): boolean => perPath.every((result) => result === value);
  if (all("no")) return "no";
  if (all("yes")) return "yes";
  return "unknown";
}

function collectConditionResults(
  conditions: PolicyConditions,
  context: ActionContext,
  risk: Risk,
): [Fact, Match][] {
  const results: [Fact, Match][] = [];
  const check = (fact: Fact, result: Match): void => {
    results.push([fact, result]);
  };

  if (conditions.branch !== undefined) {
    const pattern = globToRegExp(conditions.branch);
    check(
      "branch",
      known(context.branch, (branch) => pattern.test(branch)),
    );
  }
  if (conditions.paths !== undefined) check("paths", matchPaths(conditions.paths, context.paths));
  if (conditions.labels !== undefined) {
    const wanted = conditions.labels;
    check(
      "labels",
      known(context.labels, (labels) => wanted.every((label) => labels.includes(label))),
    );
  }
  if (conditions.diffLines !== undefined) {
    const comparison = conditions.diffLines;
    check(
      "diffLines",
      known(context.diffLines, (value) => compares(comparison, value)),
    );
  }
  if (conditions.filesChanged !== undefined) {
    const comparison = conditions.filesChanged;
    check(
      "filesChanged",
      known(context.filesChanged, (value) => compares(comparison, value)),
    );
  }
  if (conditions.costUsd !== undefined) {
    const comparison = conditions.costUsd;
    check(
      "costUsd",
      known(context.costUsd, (value) => compares(comparison, value)),
    );
  }
  if (conditions.provider !== undefined) {
    const provider = conditions.provider;
    check(
      "provider",
      known(context.provider, (value) => value === provider),
    );
  }
  if (conditions.profile !== undefined) {
    const profile = conditions.profile;
    check(
      "profile",
      known(context.profile, (value) => value === profile),
    );
  }
  if (conditions.timeWindow !== undefined) {
    check(
      "timeWindow",
      inTimeWindow(conditions.timeWindow, context.now, context.timeZone) ? "yes" : "no",
    );
  }
  if (conditions.risk !== undefined) {
    check("risk", conditions.risk === risk ? "yes" : "no");
  }
  return results;
}

export function evaluateConditions(
  conditions: PolicyConditions,
  context: ActionContext,
  risk: Risk,
): ConditionResult {
  const results = collectConditionResults(conditions, context, risk);
  if (results.some(([, result]) => result === "no")) return { match: "no", unsure: [] };
  const unsure = results.filter(([, result]) => result === "unknown").map(([fact]) => fact);
  return unsure.length > 0 ? { match: "unknown", unsure } : { match: "yes", unsure: [] };
}

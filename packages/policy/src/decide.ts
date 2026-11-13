import {
  type ActionCatalogEntry,
  ActionContext,
  ActionId,
  type AgentRole,
  type AutonomyMode,
  MODE_STRICTNESS,
  type PolicyRule,
  PolicyRuleSet,
  type Risk,
  Risk as RiskSchema,
  type Scope,
  type ScopeLevel,
  catalogEntry,
} from "@diwan/contracts";
import { type MessageKey, validationMessageKey } from "@diwan/i18n";

import { type Fact, evaluateConditions, localDate } from "./conditions.js";

/** Scope levels, most general first (docs/07 §2). */
export const SCOPE_LEVELS: readonly ScopeLevel[] = Object.freeze([
  "global",
  "workspace",
  "project",
  "agentProfile",
  "workItem",
  "run",
]);

const RISK_ORDER: Readonly<Record<Risk, number>> = { low: 0, medium: 1, high: 2 };

/** Why `decide` refused to evaluate: the engine fails closed (docs/07 §6). */
export type RefusalCode = "unknown_action" | "invalid_context" | "invalid_policy" | "undecidable";

/**
 * Most rules whose conditions hang on unknown facts that one decision weighs. Each combination is
 * checked (2^n), so beyond this the engine refuses (`undecidable`) rather than guess.
 */
export const MAX_UNSURE_RULES = 12;

/** One problem in the input, as a dotted path and the i18n key of what is wrong. */
export interface RefusalIssue {
  readonly path: string;
  readonly messageKey: MessageKey;
}

/** A typed, actionable refusal: what is wrong and how to fix it, as i18n keys. */
export interface Refusal {
  readonly code: RefusalCode;
  readonly messageKey: MessageKey;
  readonly params: Readonly<Record<string, string>>;
  readonly issues: readonly RefusalIssue[];
}

/** Where a lock comes from: the action catalog's default, or a rule you locked. */
export interface Lock {
  readonly scope: Scope;
  readonly source: "catalog" | "rule";
  readonly ruleId: string | null;
  /** When the locking rule was made; `null` for a catalog lock. */
  readonly lockedAt: string | null;
  /** `lockedAt` as a calendar date in the owner's time zone (`YYYY-MM-DD`). */
  readonly lockedOn: string | null;
}

/** How one row of the resolution chain counted. */
export type RowStatus =
  "effective" | "overridden" | "none" | "ignoredLocked" | "ignoredFloor" | "ignoredOwnerOnly";

/** One row of the resolution chain: a scope level and the value set there, if any. */
export interface ChainRow {
  readonly scope: Scope;
  readonly mode: AutonomyMode | null;
  readonly ruleId: string | null;
  readonly locked: boolean;
  /** `catalog` for the Global default, `rule` for a policy rule, `null` when nothing is set. */
  readonly source: "catalog" | "rule" | null;
  readonly status: RowStatus;
  /** Facts the rule needed but the context did not settle: it applied to be safe. */
  readonly assumed: readonly Fact[];
}

/**
 * The policy engine's answer for one action (docs/07 §6). Plain data, so it can be stored,
 * returned from a Temporal activity and explained later.
 */
export interface Decision {
  /** The action as asked, even when it is not a catalogued id. */
  readonly action: string;
  readonly mode: AutonomyMode;
  readonly risk: Risk;
  /** The rule that set the mode; `null` when the catalog default or a refusal did. */
  readonly ruleId: string | null;
  /** The scope the mode comes from. */
  readonly scope: Scope;
  readonly lock: Lock | null;
  readonly requireReview: readonly AgentRole[];
  readonly perTaskUsd: number | null;
  readonly requiresTypedConfirmation: boolean;
  /** Every scope level of the context, Global first, plus rows for rules that were ignored. */
  readonly chain: readonly ChainRow[];
  /** Set when the engine refused to evaluate; `mode` is then `off`. */
  readonly refusal: Refusal | null;
}

const GLOBAL: Scope = Object.freeze({ level: "global", refId: null });

const strictness = (mode: AutonomyMode): number => MODE_STRICTNESS[mode];

interface IssueInput {
  readonly path: readonly PropertyKey[];
  readonly code: string;
  readonly message: string;
}

const issuePath = (prefix: string, path: readonly PropertyKey[]): string =>
  path.reduce<string>(
    (text, part) =>
      typeof part === "number" ? `${text}[${String(part)}]` : `${text}.${String(part)}`,
    prefix,
  );

const toIssues = (prefix: string, issues: readonly IssueInput[]): RefusalIssue[] =>
  issues.map((issue) => ({
    path: issuePath(prefix, issue.path),
    messageKey: validationMessageKey(issue),
  }));

/** A printable form of whatever was passed as the action, without ever throwing. */
const describeAction = (action: unknown): string => {
  if (typeof action === "string") return action;
  if (typeof action === "number" || typeof action === "boolean") return String(action);
  return action === null ? "null" : typeof action;
};

/** The higher of two risks. */
const raise = (a: Risk, b: Risk | null): Risk =>
  b !== null && RISK_ORDER[b] > RISK_ORDER[a] ? b : a;

/**
 * The risk of a refused action: `known` when the engine already worked it out; otherwise the
 * highest the catalog gives it (any row), raised by the context if it could be read; `high` for an
 * uncatalogued action.
 */
function refusalRisk(entry: ActionCatalogEntry | undefined, contextRisk: Risk | null): Risk {
  if (entry === undefined) return "high";
  return raise(raise(entry.risk, entry.onDefaultBranch?.risk ?? null), contextRisk);
}

/** The context's `risk` if that one field reads as a risk, even when the rest doesn't. */
function readableRisk(context: unknown): Risk | null {
  if (typeof context !== "object" || context === null || !("risk" in context)) return null;
  const parsed = RiskSchema.safeParse(context.risk);
  return parsed.success ? parsed.data : null;
}

function refuse(
  action: unknown,
  code: RefusalCode,
  messageKey: MessageKey,
  issues: RefusalIssue[],
  risk?: Risk,
): Decision {
  const name = describeAction(action);
  const known = catalogEntry(name);
  return {
    action: name,
    mode: "off",
    risk: risk ?? refusalRisk(known, null),
    ruleId: null,
    scope: GLOBAL,
    lock: null,
    requireReview: [],
    perTaskUsd: null,
    requiresTypedConfirmation: known?.requiresTypedConfirmation ?? false,
    chain: [],
    refusal: { code, messageKey, params: { action: name }, issues },
  };
}

/** A rule that applies to this action in this context, with how its conditions matched. */
interface Candidate {
  readonly rule: PolicyRule;
  readonly certain: boolean;
  readonly unsure: readonly Fact[];
  /** Locked as far as the engine is concerned (a floor or catalog lock may add one). */
  readonly locked: boolean;
}

interface Ignored {
  readonly candidate: Candidate;
  readonly status: "ignoredFloor" | "ignoredOwnerOnly";
}

/** The value at one level after picking among its candidates. */
interface LevelValue {
  readonly mode: AutonomyMode;
  readonly locked: boolean;
  readonly candidate: Candidate | null;
}

interface Baseline {
  readonly mode: AutonomyMode;
  readonly locked: boolean;
}

function compareRuleIds(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Locked rules beat unlocked ones; then the strictest mode; then the lowest rule id. */
function pick(candidates: readonly Candidate[]): Candidate | undefined {
  const locked = candidates.filter((candidate) => candidate.locked);
  const pool = locked.length > 0 ? locked : candidates;
  return [...pool].sort(
    (a, b) =>
      strictness(b.rule.mode) - strictness(a.rule.mode) || compareRuleIds(a.rule.id, b.rule.id),
  )[0];
}

interface Resolution {
  readonly values: ReadonlyMap<ScopeLevel, LevelValue>;
  /** The level the mode comes from. */
  readonly effective: ScopeLevel;
  /** The most general locked level, if any. */
  readonly lockedLevel: ScopeLevel | null;
}

function resolve(
  levels: readonly ScopeLevel[],
  baseline: Baseline,
  candidates: readonly Candidate[],
): Resolution {
  const values = new Map<ScopeLevel, LevelValue>();
  for (const level of levels) {
    const chosen = pick(candidates.filter((candidate) => candidate.rule.scope.level === level));
    if (chosen !== undefined) {
      values.set(level, { mode: chosen.rule.mode, locked: chosen.locked, candidate: chosen });
    } else if (level === "global") {
      values.set(level, { mode: baseline.mode, locked: baseline.locked, candidate: null });
    }
  }
  const lockedLevel = levels.find((level) => values.get(level)?.locked === true) ?? null;
  const effective =
    lockedLevel ?? [...levels].reverse().find((level) => values.has(level)) ?? "global";
  return { values, effective, lockedLevel };
}

const levelIndex = (level: ScopeLevel): number => SCOPE_LEVELS.indexOf(level);

/** The ids of each scope level present in the context, Global first. */
function contextLevels(context: ActionContext): Map<ScopeLevel, string | null> {
  const { scope } = context;
  const present = new Map<ScopeLevel, string | null>([["global", null]]);
  const ids: [ScopeLevel, string | null][] = [
    ["workspace", scope.workspaceId],
    ["project", scope.projectId],
    ["agentProfile", scope.agentProfileId],
    ["workItem", scope.workItemId],
    ["run", scope.runId],
  ];
  for (const [level, id] of ids) if (id !== null) present.set(level, id);
  return present;
}

/** The catalog default that applies to this context (the default-branch row of `git.merge`). */
function catalogBaseline(
  entry: ActionCatalogEntry,
  context: ActionContext,
): Baseline & { risk: Risk } {
  // Unknown counts as the default branch: the stricter row applies when the context can't say.
  const onDefaultBranch = context.isDefaultBranch !== false;
  const chosen =
    onDefaultBranch && entry.onDefaultBranch !== undefined ? entry.onDefaultBranch : entry;
  return { mode: chosen.mode, locked: chosen.lockedAtGlobal, risk: chosen.risk };
}

/**
 * Decides the mode of one action (docs/07 §2–§6). Pure, total and deterministic: the time is
 * `context.now`, nothing is read from outside, and any input that does not validate against the
 * contracts' schemas gives `off` with a typed refusal instead of an exception.
 *
 * Resolution:
 * 1. Global starts at the catalog default (its default-branch row for `git.merge`).
 * 2. Rules for the action whose scope is in the context's chain apply when their conditions
 *    hold. A rule whose condition needs a fact the context leaves unknown (or a `paths`
 *    condition only some paths match) applies only when that makes the result stricter.
 * 3. At one level, locked rules beat unlocked ones, then the strictest mode wins.
 * 4. The most specific level wins, unless a more general level is locked.
 * 5. A catalog lock can be loosened only by a Global rule you made yourself, never by one made
 *    from an approval ("Always allow here").
 * 6. An action with a floor (`policy.change`, `language.change`) is Ask or Off, locked at Global.
 */
export function decide(action: unknown, context: unknown, rules: unknown): Decision {
  const actionId = ActionId.safeParse(action);
  if (!actionId.success) {
    return refuse(action, "unknown_action", "policy.refusal.unknownAction", []);
  }
  const parsedContext = ActionContext.safeParse(context);
  if (!parsedContext.success) {
    return refuse(
      action,
      "invalid_context",
      "policy.refusal.invalidContext",
      toIssues("context", parsedContext.error.issues),
      refusalRisk(catalogEntry(actionId.data), readableRisk(context)),
    );
  }
  const entry = catalogEntry(actionId.data);
  // ActionId and the catalog are kept equal by a contracts test; refuse rather than assume.
  if (entry === undefined) {
    return refuse(action, "unknown_action", "policy.refusal.unknownAction", []);
  }
  const parsedRules = PolicyRuleSet.safeParse(rules);
  if (!parsedRules.success) {
    const context = parsedContext.data;
    return refuse(
      action,
      "invalid_policy",
      "policy.refusal.invalidPolicy",
      toIssues("rules", parsedRules.error.issues),
      raise(catalogBaseline(entry, context).risk, context.risk),
    );
  }
  return evaluate(entry, parsedContext.data, parsedRules.data);
}

function collectCandidates(
  action: string,
  rules: readonly PolicyRule[],
  present: ReadonlyMap<ScopeLevel, string | null>,
  context: ActionContext,
  risk: Risk,
  base: Baseline,
  floor: AutonomyMode | undefined,
): { candidates: Candidate[]; ignored: Ignored[] } {
  const candidates: Candidate[] = [];
  const ignored: Ignored[] = [];
  for (const rule of rules) {
    if (rule.action !== action) continue;
    if (!present.has(rule.scope.level) || present.get(rule.scope.level) !== rule.scope.refId)
      continue;
    const result = evaluateConditions(rule.conditions, context, risk);
    if (result.match === "no") continue;
    const global = rule.scope.level === "global";
    const keepsCatalogLock = global && base.locked && rule.createdBy !== "user";
    const candidate: Candidate = {
      rule,
      certain: result.match === "yes",
      unsure: result.unsure,
      locked: rule.locked || keepsCatalogLock || (floor !== undefined && global),
    };
    if (floor !== undefined && strictness(rule.mode) < strictness(floor)) {
      ignored.push({ candidate, status: "ignoredFloor" });
    } else if (keepsCatalogLock && strictness(rule.mode) < strictness(base.mode)) {
      ignored.push({ candidate, status: "ignoredOwnerOnly" });
    } else {
      candidates.push(candidate);
    }
  }
  return { candidates, ignored };
}

/**
 * Unknown facts never loosen: every combination of unsure rules is resolved and the strictest
 * wins (ties: fewest assumed). Checking impossible combinations only errs on the strict side.
 */
function resolveStrictest(
  levels: readonly ScopeLevel[],
  base: Baseline,
  candidates: readonly Candidate[],
): Resolution | "undecidable" {
  const certain = candidates.filter((candidate) => candidate.certain);
  const unsure = candidates
    .filter((candidate) => !candidate.certain)
    .sort((a, b) => compareRuleIds(a.rule.id, b.rule.id));
  if (unsure.length > MAX_UNSURE_RULES) return "undecidable";
  let final = resolve(levels, base, certain);
  let finalStrictness = strictness(final.values.get(final.effective)?.mode ?? base.mode);
  let finalAssumed = 0;
  for (let mask = 1; mask < 2 ** unsure.length; mask += 1) {
    const assumed = unsure.filter((_, i) => (mask & (1 << i)) !== 0);
    const option = resolve(levels, base, [...certain, ...assumed]);
    const optionStrictness = strictness(option.values.get(option.effective)?.mode ?? base.mode);
    if (
      optionStrictness > finalStrictness ||
      (optionStrictness === finalStrictness && assumed.length < finalAssumed)
    ) {
      final = option;
      finalStrictness = optionStrictness;
      finalAssumed = assumed.length;
    }
  }
  return final;
}

function rowStatus(level: ScopeLevel, value: LevelValue | undefined, final: Resolution): RowStatus {
  if (value === undefined) return "none";
  if (level === final.effective) return "effective";
  if (final.lockedLevel !== null && levelIndex(level) > levelIndex(final.lockedLevel)) {
    return "ignoredLocked";
  }
  return "overridden";
}

function buildChain(
  levels: readonly ScopeLevel[],
  final: Resolution,
  ignored: readonly Ignored[],
  scopeOf: (level: ScopeLevel) => Scope,
): ChainRow[] {
  const chain: ChainRow[] = [];
  for (const level of levels) {
    const value = final.values.get(level);
    const status = rowStatus(level, value, final);
    const skipped = ignored
      .filter((item) => item.candidate.rule.scope.level === level)
      .sort((a, b) => (a.candidate.rule.id < b.candidate.rule.id ? -1 : 1));
    // A level whose only rules were ignored shows them instead of an empty row.
    if (value !== undefined || skipped.length === 0) {
      let source: "catalog" | "rule" | null = null;
      if (value !== undefined) source = value.candidate === null ? "catalog" : "rule";
      chain.push({
        scope: scopeOf(level),
        mode: value?.mode ?? null,
        ruleId: value?.candidate?.rule.id ?? null,
        locked: value?.locked ?? false,
        source,
        status,
        assumed: value?.candidate?.certain === false ? value.candidate.unsure : [],
      });
    }
    for (const item of skipped) {
      chain.push({
        scope: scopeOf(level),
        mode: item.candidate.rule.mode,
        ruleId: item.candidate.rule.id,
        locked: item.candidate.rule.locked,
        source: "rule",
        status: item.status,
        assumed: [],
      });
    }
  }
  return chain;
}

function buildLock(
  final: Resolution,
  scopeOf: (level: ScopeLevel) => Scope,
  timeZone: string,
): Lock | null {
  if (final.lockedLevel === null) return null;
  const locking = final.values.get(final.lockedLevel)?.candidate?.rule;
  // A lock kept from the catalog (a stricter rule from an approval) is still the catalog's.
  const lockingRule = locking?.locked === true ? locking : null;
  return {
    scope: scopeOf(final.lockedLevel),
    source: lockingRule === null ? "catalog" : "rule",
    ruleId: lockingRule?.id ?? null,
    lockedAt: lockingRule?.createdAt ?? null,
    lockedOn: lockingRule === null ? null : localDate(lockingRule.createdAt, timeZone),
  };
}

function evaluate(
  entry: ActionCatalogEntry,
  context: ActionContext,
  rules: readonly PolicyRule[],
): Decision {
  const action = entry.id;
  const base = catalogBaseline(entry, context);
  const risk = raise(base.risk, context.risk);
  const floor = entry.minimumMode;
  const present = contextLevels(context);
  const levels = SCOPE_LEVELS.filter((level) => present.has(level));

  const { candidates, ignored } = collectCandidates(
    action,
    rules,
    present,
    context,
    risk,
    base,
    floor,
  );
  const final = resolveStrictest(levels, base, candidates);
  if (final === "undecidable") {
    return refuse(entry.id, "undecidable", "policy.refusal.undecidable", [], risk);
  }

  const effectiveValue = final.values.get(final.effective) ?? {
    mode: base.mode,
    locked: base.locked,
    candidate: null,
  };
  const scopeOf = (level: ScopeLevel): Scope => ({ level, refId: present.get(level) ?? null });
  const chain = buildChain(levels, final, ignored, scopeOf);
  const lock = buildLock(final, scopeOf, context.timeZone);

  const effectiveRule = effectiveValue.candidate?.rule ?? null;
  return {
    action,
    mode: effectiveValue.mode,
    risk,
    ruleId: effectiveRule?.id ?? null,
    scope: scopeOf(final.effective),
    lock,
    requireReview: effectiveRule?.requireReview ?? [],
    perTaskUsd: effectiveRule?.perTaskUsd ?? null,
    requiresTypedConfirmation: entry.requiresTypedConfirmation ?? false,
    chain,
    refusal: null,
  };
}

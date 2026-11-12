import {
  type ActionCatalogEntry,
  ActionContext,
  type AutonomyMode,
  MODE_STRICTNESS,
  PolicyChange,
  type PolicyRule,
  PolicyRuleSet,
  type Scope,
  type ScopeChain,
  type ScopeLevel,
  catalogEntry,
} from "@diwan/contracts";
import { type MessageKey, validationMessageKey } from "@diwan/i18n";

import { type Decision, type RefusalIssue, SCOPE_LEVELS, decide } from "./decide.js";
import { SCOPE_LABEL, type Translate } from "./explain.js";

/** Why a policy change cannot go ahead. */
export type ChangeRefusalCode =
  | "invalid"
  | "unknown_rule"
  | "scope_mismatch"
  | "locked_above"
  | "owner_only"
  | "floor"
  | "undecidable";

export type PolicyChangeVerdict =
  /**
   * You made the change yourself and nothing forbids it: apply it (and audit it). `rule` is the
   * rule to store, with its provenance and version set here; `null` for a removal.
   */
  | { readonly outcome: "apply"; readonly rule: PolicyRule | null }
  /**
   * An agent or the Assistant proposed it: it is a `policy.change` action, decided like any
   * other. That action is Ask or Off and locked at Global, so this is an approval or a refusal.
   */
  | {
      readonly outcome: "decide";
      readonly decision: Decision;
      /** The rule to store if the approval is granted; `null` for a removal. */
      readonly rule: PolicyRule | null;
    }
  | {
      readonly outcome: "refused";
      readonly code: ChangeRefusalCode;
      readonly messageKey: MessageKey;
      /** The scope of the lock, for `locked_above`. */
      readonly scope: Scope | null;
      readonly issues: readonly RefusalIssue[];
    };

const refused = (
  code: ChangeRefusalCode,
  messageKey: MessageKey,
  options: { scope?: Scope; issues?: RefusalIssue[] } = {},
): PolicyChangeVerdict => ({
  outcome: "refused",
  code,
  messageKey,
  scope: options.scope ?? null,
  issues: options.issues ?? [],
});

const CHAIN_FIELD: Readonly<Record<Exclude<ScopeLevel, "global">, keyof ScopeChain>> = {
  workspace: "workspaceId",
  project: "projectId",
  agentProfile: "agentProfileId",
  workItem: "workItemId",
  run: "runId",
};

/** The context's id at `level`; `null` at Global. */
const idAt = (chain: ScopeChain, level: ScopeLevel): string | null =>
  level === "global" ? null : chain[CHAIN_FIELD[level]];

/** The context cut down to `scope`: the rule's level and the levels above it. */
function contextAt(context: ActionContext, scope: Scope): ActionContext {
  const depth = SCOPE_LEVELS.indexOf(scope.level);
  const chain = { ...context.scope };
  for (const level of SCOPE_LEVELS.slice(depth + 1)) {
    if (level !== "global") chain[CHAIN_FIELD[level]] = null;
  }
  return { ...context, scope: chain };
}

/**
 * Checks a proposed change to the policy rules (docs/07 §2, §10, P4).
 *
 * - A rule below a lock is refused (`locked_above`): a narrower scope can never change it.
 * - Floors hold (`floor`): `policy.change` and `language.change` are Ask or Off, locked at Global.
 * - An agent or the Assistant can never loosen a lock (`owner_only`), not even through an
 *   approval: you do that yourself in Settings › Policies. This is judged against every lock that
 *   could cover the rule, whatever its conditions, not just under `context`. They can't lock a
 *   rule either, or remove or loosen one you locked.
 * - `createdBy`, `createdAt` and `version` are set here from who is asking: `user` for you,
 *   `approval:proposal` for an approved proposal (which, like any non-`user` rule, can never
 *   loosen a catalog lock).
 * - Anything else from an agent or the Assistant is a `policy.change` action, decided by the
 *   engine (Ask, locked at Global). Your own change applies directly.
 *
 * `context` is where the change is made: the scope chain down to the rule's level and the facts
 * its conditions name. Pure and total like {@link decide}.
 */
function invalidChangeIssues(
  change: ReturnType<typeof PolicyChange.safeParse>,
  context: ReturnType<typeof ActionContext.safeParse>,
  rules: ReturnType<typeof PolicyRuleSet.safeParse>,
): PolicyChangeVerdict {
  const issues = [
    ["change", change.error?.issues ?? []] as const,
    ["context", context.error?.issues ?? []] as const,
    ["rules", rules.error?.issues ?? []] as const,
  ].flatMap(([prefix, list]) =>
    list.map((issue) => ({
      path: [prefix, ...issue.path.map(String)].join("."),
      messageKey: validationMessageKey(issue),
    })),
  );
  return refused("invalid", "policy.changeRefusal.invalid", { issues });
}

function resolveChangeTarget(
  proposal: PolicyChange,
  ctx: ActionContext,
  current: readonly PolicyRule[],
  owner: boolean,
): { target: PolicyRule; existing: PolicyRule | undefined } | PolicyChangeVerdict {
  const existing = current.find(
    (rule) => rule.id === (proposal.kind === "set" ? proposal.rule.id : proposal.ruleId),
  );
  if (proposal.kind === "set") {
    // Provenance and version are the server's: from who is asking, never from the proposal.
    return {
      existing,
      target: {
        ...proposal.rule,
        createdBy: owner ? "user" : "approval:proposal",
        createdAt: ctx.now,
        version: (existing?.version ?? 0) + 1,
      },
    };
  }
  if (existing === undefined) {
    return refused("unknown_rule", "policy.changeRefusal.unknownRule");
  }
  return { target: existing, existing };
}

function checkSetProposal(
  target: PolicyRule,
  entry: ActionCatalogEntry | undefined,
  ctx: ActionContext,
  others: readonly PolicyRule[],
  owner: boolean,
): PolicyChangeVerdict | null {
  if (
    entry?.minimumMode !== undefined &&
    target.scope.level === "global" &&
    (MODE_STRICTNESS[target.mode] < MODE_STRICTNESS[entry.minimumMode] || !target.locked)
  ) {
    return refused(
      owner ? "floor" : "owner_only",
      owner ? "policy.changeRefusal.floor" : "policy.changeRefusal.ownerOnly",
    );
  }
  const above = decide(target.action, contextAt(ctx, target.scope), others);
  // A refused decision (too many unsure rules to check every case) says nothing about locks:
  // never read its `lock: null` as "unlocked".
  if (above.refusal !== null) {
    return refused("undecidable", "policy.refusal.undecidable");
  }
  if (
    above.lock !== null &&
    SCOPE_LEVELS.indexOf(above.lock.scope.level) < SCOPE_LEVELS.indexOf(target.scope.level)
  ) {
    return refused("locked_above", "policy.changeRefusal.lockedAbove", {
      scope: above.lock.scope,
    });
  }
  // A proposal is judged against every lock that could cover the rule, whatever their
  // conditions and whatever this context says: if any context could make it loosen a lock,
  // only you can make it.
  if (!owner && MODE_STRICTNESS[target.mode] < strictestLock(target, entry, ctx, others)) {
    return refused("owner_only", "policy.changeRefusal.ownerOnly");
  }
  return null;
}

export function checkPolicyChange(
  change: unknown,
  context: unknown,
  rules: unknown,
): PolicyChangeVerdict {
  const parsedChange = PolicyChange.safeParse(change);
  const parsedContext = ActionContext.safeParse(context);
  const parsedRules = PolicyRuleSet.safeParse(rules);
  if (!parsedChange.success || !parsedContext.success || !parsedRules.success) {
    return invalidChangeIssues(parsedChange, parsedContext, parsedRules);
  }
  const proposal = parsedChange.data;
  const ctx = parsedContext.data;
  const current = parsedRules.data;
  const owner = proposal.proposedBy === "owner";

  const resolved = resolveChangeTarget(proposal, ctx, current, owner);
  if ("outcome" in resolved) return resolved;
  const { target, existing } = resolved;
  const others = current.filter((rule) => rule.id !== target.id);

  // The rule must sit in the context's chain, and a replaced rule keeps its action and scope.
  const sameTarget =
    existing === undefined ||
    (existing.action === target.action &&
      existing.scope.level === target.scope.level &&
      existing.scope.refId === target.scope.refId);
  if (idAt(ctx.scope, target.scope.level) !== target.scope.refId || !sameTarget) {
    return refused("scope_mismatch", "policy.changeRefusal.scopeMismatch");
  }

  // Only you lock rules, and only you change or remove a rule you locked.
  if (!owner && ((proposal.kind === "set" && target.locked) || existing?.locked === true)) {
    return refused("owner_only", "policy.changeRefusal.ownerOnly");
  }

  const entry = catalogEntry(target.action);
  if (proposal.kind === "set") {
    const blocked = checkSetProposal(target, entry, ctx, others, owner);
    if (blocked !== null) return blocked;
  }

  const stored = proposal.kind === "set" ? target : null;
  if (!owner) {
    return { outcome: "decide", decision: decide("policy.change", ctx, current), rule: stored };
  }
  return { outcome: "apply", rule: stored };
}

/**
 * The strictness of the strictest lock that could ever cover `target`: catalog locks of the
 * action (every row, the default-branch one included) and locked rules for the action at the
 * rule's level or above in the context's chain, ignoring their conditions. -1 when none.
 */
function strictestLock(
  target: PolicyRule,
  entry: ActionCatalogEntry | undefined,
  ctx: ActionContext,
  others: readonly PolicyRule[],
): number {
  const modes: AutonomyMode[] = [];
  if (entry?.lockedAtGlobal === true) modes.push(entry.mode);
  if (entry?.onDefaultBranch?.lockedAtGlobal === true) modes.push(entry.onDefaultBranch.mode);
  const depth = SCOPE_LEVELS.indexOf(target.scope.level);
  for (const rule of others) {
    if (
      rule.action === target.action &&
      rule.locked &&
      SCOPE_LEVELS.indexOf(rule.scope.level) <= depth &&
      idAt(ctx.scope, rule.scope.level) === rule.scope.refId
    ) {
      modes.push(rule.mode);
    }
  }
  return Math.max(-1, ...modes.map((mode) => MODE_STRICTNESS[mode]));
}

/** The text of a refused change in one language, with the lock's scope named. */
export function changeRefusalText(
  verdict: Extract<PolicyChangeVerdict, { outcome: "refused" }>,
  t: Translate,
): string {
  if (verdict.scope === null) return t(verdict.messageKey);
  return t(verdict.messageKey, { scope: t(SCOPE_LABEL[verdict.scope.level]) });
}

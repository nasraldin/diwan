import {
  ActionContext,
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
  "invalid" | "unknown_rule" | "scope_mismatch" | "locked_above" | "owner_only" | "floor";

export type PolicyChangeVerdict =
  /** You made the change yourself and nothing forbids it: apply it (and audit it). */
  | { readonly outcome: "apply" }
  /**
   * An agent or the Assistant proposed it: it is a `policy.change` action, decided like any
   * other. That action is Ask or Off and locked at Global, so this is an approval or a refusal.
   */
  | { readonly outcome: "decide"; readonly decision: Decision }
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

const looser = (after: Decision, before: Decision): boolean =>
  MODE_STRICTNESS[after.mode] < MODE_STRICTNESS[before.mode];

/**
 * Checks a proposed change to the policy rules (docs/07 §2, §10, P4).
 *
 * - A rule below a lock is refused (`locked_above`): a narrower scope can never change it.
 * - Floors hold (`floor`): `policy.change` and `language.change` are Ask or Off, locked at Global.
 * - An agent or the Assistant can never loosen a lock (`owner_only`), not even through an
 *   approval: you do that yourself in Settings › Policies.
 * - Anything else from an agent or the Assistant is a `policy.change` action, decided by the
 *   engine (Ask, locked at Global). Your own change applies directly.
 *
 * `context` is where the change is made: the scope chain down to the rule's level and the facts
 * its conditions name. Pure and total like {@link decide}.
 */
export function checkPolicyChange(
  change: unknown,
  context: unknown,
  rules: unknown,
): PolicyChangeVerdict {
  const parsedChange = PolicyChange.safeParse(change);
  const parsedContext = ActionContext.safeParse(context);
  const parsedRules = PolicyRuleSet.safeParse(rules);
  if (!parsedChange.success || !parsedContext.success || !parsedRules.success) {
    const issues = [
      ["change", parsedChange.error?.issues ?? []] as const,
      ["context", parsedContext.error?.issues ?? []] as const,
      ["rules", parsedRules.error?.issues ?? []] as const,
    ].flatMap(([prefix, list]) =>
      list.map((issue) => ({
        path: [prefix, ...issue.path.map(String)].join("."),
        messageKey: validationMessageKey(issue),
      })),
    );
    return refused("invalid", "policy.changeRefusal.invalid", { issues });
  }
  const proposal = parsedChange.data;
  const ctx = parsedContext.data;
  const current = parsedRules.data;

  const existing = current.find(
    (rule) => rule.id === (proposal.kind === "set" ? proposal.rule.id : proposal.ruleId),
  );
  let target: PolicyRule;
  if (proposal.kind === "set") target = proposal.rule;
  else if (existing === undefined)
    return refused("unknown_rule", "policy.changeRefusal.unknownRule");
  else target = existing;
  const after: PolicyRule[] =
    proposal.kind === "set"
      ? [...current.filter((rule) => rule.id !== target.id), proposal.rule]
      : current.filter((rule) => rule.id !== target.id);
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

  const entry = catalogEntry(target.action);
  if (
    proposal.kind === "set" &&
    entry?.minimumMode !== undefined &&
    target.scope.level === "global" &&
    (MODE_STRICTNESS[target.mode] < MODE_STRICTNESS[entry.minimumMode] || !target.locked)
  ) {
    return refused("floor", "policy.changeRefusal.floor");
  }

  const at = contextAt(ctx, target.scope);
  if (proposal.kind === "set") {
    const above = decide(target.action, at, others);
    if (
      above.lock !== null &&
      SCOPE_LEVELS.indexOf(above.lock.scope.level) < SCOPE_LEVELS.indexOf(target.scope.level)
    ) {
      return refused("locked_above", "policy.changeRefusal.lockedAbove", {
        scope: above.lock.scope,
      });
    }
  }

  if (proposal.proposedBy !== "owner") {
    const before = decide(target.action, at, current);
    const next = decide(target.action, at, after);
    const unlocksRule =
      existing?.locked === true &&
      (proposal.kind === "remove" ||
        !target.locked ||
        MODE_STRICTNESS[target.mode] < MODE_STRICTNESS[existing.mode]);
    const loosensLock = before.lock !== null && (next.lock === null || looser(next, before));
    if (unlocksRule || loosensLock) {
      return refused("owner_only", "policy.changeRefusal.ownerOnly");
    }
    return { outcome: "decide", decision: decide("policy.change", ctx, current) };
  }
  return { outcome: "apply" };
}

/** The text of a refused change in one language, with the lock's scope named. */
export function changeRefusalText(
  verdict: Extract<PolicyChangeVerdict, { outcome: "refused" }>,
  t: Translate,
): string {
  if (verdict.scope === null) return t(verdict.messageKey);
  return t(verdict.messageKey, { scope: t(SCOPE_LABEL[verdict.scope.level]) });
}

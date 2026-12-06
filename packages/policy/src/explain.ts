import type { AutonomyMode, ScopeLevel } from "@diwan/contracts";
import type { MessageKey } from "@diwan/i18n";

import type { ChainRow, Decision } from "./decide.js";

/**
 * Looks up and formats one message, as `i18n.t` from `createI18n(locale)` in @diwan/i18n does.
 * Passing it in keeps `explain` synchronous and free of any language state.
 */
export type Translate = (key: MessageKey, values?: Readonly<Record<string, string>>) => string;

/** The i18n key of each scope level's label. */
export const SCOPE_LABEL: Readonly<Record<ScopeLevel, MessageKey>> = {
  global: "scope.global",
  workspace: "scope.workspace",
  project: "scope.project",
  agentProfile: "scope.agentProfile",
  workItem: "scope.workItem",
  run: "scope.run",
};

const LOCK = "🔒";
const NOTHING = "—";

function rowNote(row: ChainRow, t: Translate): string | null {
  switch (row.status) {
    case "ignoredLocked":
      return t("policy.explain.ignoredLocked");
    case "ignoredFloor":
      return t("policy.explain.ignoredFloor");
    case "ignoredOwnerOnly":
      return t("policy.explain.ignoredOwnerOnly");
    case "effective":
    case "overridden":
    case "none":
      if (row.assumed.length > 0) {
        return t("policy.explain.assumed", { facts: row.assumed.join(", ") });
      }
      return row.source === "catalog" ? t("policy.explain.default") : null;
  }
}

function headerNote(decision: Decision, t: Translate): string {
  if (decision.refusal !== null) {
    return t("policy.explain.refused", {
      reason: t(decision.refusal.messageKey, decision.refusal.params),
    });
  }
  const { lock } = decision;
  if (lock !== null) {
    const scope = t(SCOPE_LABEL[lock.scope.level]);
    return lock.source === "rule" && lock.lockedOn !== null
      ? t("policy.explain.lockedByOwner", { scope, date: lock.lockedOn })
      : t("policy.explain.lockedByDefault", { scope });
  }
  return decision.ruleId === null
    ? t("policy.explain.default")
    : t("policy.explain.setAt", { scope: t(SCOPE_LABEL[decision.scope.level]) });
}

/**
 * Renders a decision as `diwan config explain` prints it (docs/07 §2): the mode in force and
 * where it comes from, then one row per scope level with the value set there.
 *
 * ```
 * mode: ask   (locked at Global by you on 2026-10-29)
 *   Global      ask   🔒
 *   Workspace   —
 *   Project     auto  (ignored: locked above)
 * ```
 *
 * A refusal prints its reason and one line per problem in the input instead of the rows.
 */
export function explain(decision: Decision, t: Translate): string {
  const modeName = (mode: AutonomyMode): string => t("policy.explain.modeName", { mode });
  const header = `${t("policy.explain.mode", { mode: modeName(decision.mode) })}   (${headerNote(decision, t)})`;

  if (decision.refusal !== null) {
    const issues = decision.refusal.issues.map(
      (issue) => `  ${issue.path}  ${t(issue.messageKey)}`,
    );
    return [header, ...issues].join("\n");
  }

  const labels = decision.chain.map((row) => t(SCOPE_LABEL[row.scope.level]));
  const modes = decision.chain.map((row) => (row.mode === null ? null : modeName(row.mode)));
  const labelWidth = Math.max(...labels.map((label) => label.length)) + 3;
  const modeWidth = Math.max(0, ...modes.map((mode) => (mode === null ? 0 : mode.length))) + 2;

  const rows = decision.chain.map((row, index) => {
    const label = (labels[index] ?? "").padEnd(labelWidth);
    const mode = modes[index] ?? null;
    if (mode === null) return `  ${label}${NOTHING}`;
    const ignored = row.status.startsWith("ignored");
    const note = rowNote(row, t);
    const suffix = [row.locked && !ignored ? LOCK : null, note === null ? null : `(${note})`]
      .filter((part) => part !== null)
      .join(" ");
    return `  ${label}${mode.padEnd(modeWidth)}${suffix}`.trimEnd();
  });
  return [header, ...rows].join("\n");
}

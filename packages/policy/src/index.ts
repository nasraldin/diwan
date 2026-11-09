/**
 * @diwan/policy: the policy engine (docs/07, ADR-0005). Pure functions that decide Off, Ask,
 * Notify or Auto for each catalogued action, explain the decision, and check proposed policy
 * changes. Workflows call `decide` before every step; runner-side controls are compiled from it.
 */
export {
  type ChainRow,
  type Decision,
  type Lock,
  type Refusal,
  type RefusalCode,
  type RefusalIssue,
  type RowStatus,
  MAX_UNSURE_RULES,
  SCOPE_LEVELS,
  decide,
} from "./decide.js";
export { SCOPE_LABEL, type Translate, explain } from "./explain.js";
export {
  type ChangeRefusalCode,
  type PolicyChangeVerdict,
  changeRefusalText,
  checkPolicyChange,
} from "./change.js";
export {
  type ConditionResult,
  type Fact,
  type Match,
  compares,
  evaluateConditions,
  globToRegExp,
  inTimeWindow,
  localDate,
  pathMatches,
} from "./conditions.js";

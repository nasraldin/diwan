# HANDOFF · DIW-401 Policy engine (`decide`) + action catalog + scopes/locks + explain

Branch `diwan/DIW-401-policy-engine` (from `main` 27194ff).

AC (docs/15): unit tests for every catalog action; explain output as in docs/07.

## Plan

### Files
- `packages/contracts/src/actions.ts` — add `language.change` (docs/07 §4, Ask floor, Global 🔒), the
  per-action floor (`minimumMode`) and baseline `risk`; regenerate `openapi/openapi.json`.
- `packages/contracts/src/entities/policy.ts` — `ActionContext` (input of `decide`): scope chain ids,
  `now` + `timeZone` (time is an input), condition facts (`branch`, `isDefaultBranch`, `paths`, `labels`,
  `diffLines`, `filesChanged`, `costUsd`, `provider`, `profile`, `risk`), `actor`. `PolicyChange` (a proposed
  rule + who proposes it).
- `packages/policy/src/` — `conditions.ts` (glob, numeric comparison, time window, tri-state match),
  `decide.ts` (resolution), `change.ts` (`checkPolicyChange`), `explain.ts` (render), `catalog.ts`
  (re-export + helpers), `index.ts`.
- `packages/i18n/src/locales/{en,ar}.json` + `context.json` — `scope.*` labels and `policy.*` explain
  and refusal text (docs/19 §6).
- Docs: docs/07 §2/§4/§6 (resolution rules, floor, risk, fail-closed, explain), docs/03 §2.3 signature,
  docs/04 PolicyRule note if needed.

### Public interface (`@diwan/policy`)
- `decide(action: unknown, context: unknown, rules: unknown): Decision` — pure, total, deterministic.
  Validates with contracts Zod schemas; fails closed (mode `off`) with `refusal { code, messageKey,
  params, issues[] }` for `unknown_action`, `invalid_context`, `invalid_policy`.
- `Decision { action, mode, risk, ruleId, scope, lock, requireReview, perTaskUsd,
  requiresTypedConfirmation, chain[], assumed[], refusal }` — plain data (Temporal activity result).
- `explain(decision, t): string` — renders the docs/07 §2 block through i18n messages.
- `checkPolicyChange(change, context, rules): PolicyChangeVerdict` — narrower scope can't touch a lock,
  agent/Assistant can't loosen a lock, floors hold; otherwise returns the `policy.change` decision.

### Resolution (docs/07 §2)
1. Baseline at Global = catalog default (default-branch variant for `git.merge`), locked if the catalog says.
2. For each level Global → Run present in the context: rules for this action whose scope ref matches.
   Conditions are tri-state (match / no / unknown). Unknown (missing fact, or only some paths match) rules
   apply only when they tighten the result (fail-safe).
3. At one level the strictest matching rule wins (tie → rule id); locked rules beat unlocked ones.
4. Most specific level wins, unless a higher level is locked: lower levels are then "ignored: locked above".
5. A Global rule by the owner (`createdBy: user`) may override a catalog lock; one from "Always allow here"
   may not loosen it.
6. Floors (`policy.change`, `language.change`): mode is Ask or Off, always locked at Global.

### Tests (Vitest, `packages/policy/src/*.test.ts`)
- Table generated from `actionCatalog`: every action × default decision; a missing row fails.
- Precedence matrix (levels × presence), lock matrix (lock level × override level), floors, conditions,
  tri-state fail-safe, risk, fail-closed cases, determinism, `checkPolicyChange` cases.
- Golden explain: exact docs/07 §2 text in English, plus Arabic golden.

## Done
- Plan.

## Next
- Implement per plan.

## Decisions
(recorded as made)

## Open questions
None yet.

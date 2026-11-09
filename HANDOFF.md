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
- `packages/contracts`: `language.change` (Ask floor, Global 🔒), per-action `risk` and `minimumMode`,
  `MODE_STRICTNESS`, `catalogEntry`, `ActionContext` / `ScopeChain` (strict, no skipped levels),
  `RepoPath` + `normaliseRepoPath`, `PolicyRuleSet` (unique ids), `PolicyRuleDraft`, `PolicyChange`,
  `createdBy: approval:proposal`; OpenAPI regenerated.
- `packages/i18n`: `scope.*`, `policy.explain.*`, `policy.refusal.*`, `policy.changeRefusal.*`,
  `validation.scopeChain|ruleIdsUnique|repoPath` (en + ar, validateCatalog clean, fixture regenerated).
- `packages/policy`: `decide`, `explain`, `checkPolicyChange`, `changeRefusalText`, conditions.
- Tests: `decide.test.ts` (table per catalog action — a missing row fails; precedence matrix; lock
  matrix; conditions; unknown facts; risk; fail-closed; purity), `conditions.test.ts`,
  `change.test.ts`, `explain.test.ts` (docs/07 golden, Arabic golden).
- Review fixes (coordinator): context-independent lock check for proposals; server-assigned
  provenance; path normalisation. Each has regression tests (seen failing before the fix).
- Docs: 07 §2/§4/§6/§10, 03 §2.3, 04 PolicyRule.

## Next
- PR review, then coordinator removes HANDOFF.md and merges.
- Follow-ups for other tasks: DIW-402 compiles `decide` into runner controls; DIW-403 stores
  `checkPolicyChange` rules (verdict `rule`) and Approval.lockedAt from `decision.lock.lockedAt`;
  DIW-407 can reuse `scope.*` labels; DIW-408 presets (not in this engine yet).

## Decisions
1. **Unknown action → Off (refused)**, not Ask. docs/07 "new actions default to ask" is read as "a newly
   catalogued action defaults to ask"; an id outside the catalog can't be evaluated. Cost if wrong: an
   uncatalogued action is blocked until catalogued (safe).
2. **Same-level tie: strictest mode wins** (locked beats unlocked, then lowest id). Rules have no order
   field; strictest is fail-safe. Cost if wrong: a narrower loosening rule must sit at a deeper level.
3. **Unknown facts tighten only.** A rule needing a missing fact (or a partial/case-only `paths`
   match) applies only if stricter; the row says "applied to be safe". `git.merge` with unknown
   `isDefaultBranch` uses the default-branch row.
4. **Global owner rule may unlock a catalog lock** (docs/19 "Only you can unlock them in Settings ›
   Policies"); rules from "Always allow here" or approved proposals never loosen one.
5. **Floors:** `policy.change`, `language.change` are Ask or Off, always locked at Global.
6. **`language.change` added to `ActionId`** (it is in the docs/07 §4 table, marked planned).
7. **Baseline risk per action** (docs/07 §4 note): locked + `files.write.sensitive` high; a list low;
   rest medium; context may raise it.
8. **Explain in i18n:** EN prints modes as CLI words (`ask`), matching docs/07 byte for byte; AR prints
   mode names. Date is `YYYY-MM-DD` in the owner's time zone (CLI data, docs/07 example), isolated in AR.
9. **Proposals (review fix 1):** an agent/Assistant proposal is refused if looser than any lock that
   could cover it (catalog rows incl. default-branch, locked rules at or above its level in the chain,
   conditions ignored). Non-lock loosening still becomes a `policy.change` approval (docs/07 §10 lets
   agents propose e.g. `pnpm install`). Cost if wrong: some legitimate agent proposals (e.g. a
   feature-branch merge rule) must be made by the owner.
10. **Provenance (review fix 2):** proposals are `PolicyRuleDraft` (no createdBy/createdAt/version,
    strict → refused if present); non-owners can't set `locked`; server stamps `user` or
    `approval:proposal` (new enum value).
11. **Paths (review fix 3):** `ActionContext.paths` are `RepoPath` (no absolute/escaping); matched
    after normalisation; case-only match → unknown (tightens).
12. `ActionContext` is unpublished (internal workflow/activity contract, no HTTP route yet).
13. **R1 (PR #36 review):** the engine validates rules with `StrictPolicyRule` / `PolicyRuleSet`
    (unknown keys at any depth → `invalid_policy`, Off). Published `PolicyRule`, `PolicyConditions`,
    `Scope`, `WeeklyWindow` and `Setting` stay open (openapi.test "keeps objects open" for older
    clients). `ActionContext`, `ScopeChain`, `PolicyChange`, `PolicyRuleDraft` were already strict.
    Follow-up for DIW-407: read stored `Setting`s strictly in the resolver.
14. **R2:** unknown facts are resolved over every combination of unsure rules (strictest wins, ties →
    fewest assumed). Sound but may be stricter than any real combination (facts can be correlated).
    More than `MAX_UNSURE_RULES` (12) unsure rules → refused `undecidable` (new i18n text). Cost if
    wrong: an over-strict Ask/Off when callers omit facts; fix by sending the facts.
15. **R3:** `**` uses `[\s\S]`; `RepoPath` refuses C0 controls and DEL (preferred option). The
    reviewer probe's `ActionContext.safeParse(... "infra/\nmain.tf").success === true` assertion
    therefore fails by design; `decide` gives Off (`invalid_context`).
16. **R4 (round 2):** the R2 property test now uses 60 seeded policies on three adjacent levels with
    `git.push` (default Auto, so unsure rules conflict): 660 decisions, ~25–45 ms locally, no timeout
    change. It asserts the fact changes the answer in > 40 rounds, and it fails against the pre-R2
    `decide.ts` (checked by restoring 1d2efc0's file). Failure message is built only on failure.
17. **R5:** `checkPolicyChange` refuses (`undecidable`) when the lock check's decision is refused;
    a refusal's `lock: null` is never read as unlocked. Agent proposals were already covered by the
    structural `strictestLock`.
18. **R6:** every refusal keeps the effective risk: `undecidable` and `invalid_policy` use the
    computed/baseline risk raised by the context; `invalid_context` uses the highest catalog row, raised by the context's `risk` when that field alone reads as a risk (round 3).

## Open questions
None blocking.

## Verification
`pnpm verify --force` after PR #36 round 2 (origin/main up to date): Tasks: 49 successful, 49 total. @diwan/policy 401 tests.

## Final state (coordinator, 2026-11-09)
- Codex review r1 (R1–R3) → r2 (R4–R6) → r3 APPROVE at d02e313; last minor (invalid_context keeps readable risk) fixed at d4c23d9. Main 9df047c (PR #33) merged in cleanly. Coordinator uncached on merged result: format, build/lint/typecheck pass; policy 403, contracts 343, i18n 3778, runner 130.
- Follow-ups: DIW-407 settings resolver should read stored Settings strictly; presets are DIW-408.

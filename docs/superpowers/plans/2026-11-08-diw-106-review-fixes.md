# DIW-106 review fixes

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md), task by task in order. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** make credential/device mutations respect concurrent revoke and session expiry, and bound anonymous passkey challenge writes.

**Architecture:** keep the early request guard; recheck the same access rule in the database transaction before protected writes. Use the existing owner → device → session → passkey → event head lock order. Persist the challenge issuance budget in existing challenge rows and serialize budget checks with a transaction advisory lock.

**Scope:** security fixes to #24; passkey deletion stays in S09 per the owner. No dependencies, migrations, infra or CI configuration changes. EN/AR text follows docs/19. Contracts, OpenAPI and Swift remain aligned.

## Why this approach
- A second unprotected check still races revocation. Authorization and writes must share the locks held until commit.
- Wrapping every request in a transaction would hold locks during reads and crypto and nest existing transactions. Restrict the transaction guard to credential/device mutations and authenticated challenge creation.
- An in-memory challenge limit resets on restart and can be bypassed across server processes. Existing challenge creation timestamps provide a persistent rolling budget without a new table.

## Task 1 — current base and durable regression coverage
- [x] Merge main after #21 and #23, preserving the security override.
- [x] Verify baseline: pnpm verify, 49/49 tasks, server 292.
- [x] Write HTTP tests that queue real protected requests behind a database owner lock, commit revocation/expiry first, and verify denied writes and unchanged records/events.
- [x] Watch the tests fail for the expected security behaviour.

## Task 2 — transactional authorization
- [x] Add a shared transaction guard using the existing decideAccess rule and current access token hash.
- [x] Apply it to registration/options, unlock/options, TOTP changes, recovery codes, revoke and confirm; keep public sign-in and refresh semantics.
- [x] Verify revoked, signed-out, expired, idle-locked and stale step-up sessions are rejected without side effects; test self-revoke and concurrent refresh/sign-in.
- [x] Update docs/03 and docs/14; commit with HANDOFF updated.

## Task 3 — anonymous challenge budget
- [x] Add real HTTP/database tests for budget exhaustion, Retry-After, rolling expiry, concurrent callers, and independent server instances sharing a database.
- [x] Add a global rolling limit of 60 anonymous sign-in challenges per 60 seconds; reject before insertion, retaining at most 300 recent anonymous rows with the existing 5-minute TTL. Keep authenticated unlock independent of anonymous exhaustion.
- [x] Return 429 challenge_rate_limited with retryAfterSeconds and Retry-After. Add native EN/AR text, contract and OpenAPI documentation.
- [x] Verify existing failed-password locks still permit passkey sign-in; commit with HANDOFF updated.

Evidence: the permanent route suites add 14 transaction-boundary tests and 2 challenge-budget tests. All were observed failing before their fix; `pnpm verify` passes all 49 tasks (server 308, contracts 310, i18n 2,915). TOTP confirmation also samples its clock under the owner lock, with a regression for an expired code that waited behind another transaction. The independent whole-branch review found stale refresh time: expiry and grace are now checked after the relevant session-row lock, with 2 further RED→GREEN tests. No other security blockers were found.

## Task 4 — review and merge
- [x] Run pnpm verify and pnpm --filter @diwan/contracts swift.
- [x] Review the full diff, lock ordering, rollback, event publication and secret logging; fix findings.
- [x] Push to #24, verify updated CI, resolve the review discussion with evidence.
- [ ] Remove root HANDOFF in a final commit, push, wait for CI, squash-merge #24 against its verified head.

## Review focus
- Session token rotation while a protected request is waiting.
- Revoking the caller versus revoking a different target; no deadlock or post-revoke credential.
- Transaction rollback leaves no changed credentials, events or closed streams.
- Rate budgets survive process restart and cannot overflow through concurrent issuance.
- Anonymous exhaustion cannot block an already authenticated session from unlocking.

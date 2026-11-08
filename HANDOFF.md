# DIW-106 — review fixes

## Done
- Reviewed and merged #21, then #23; both had green verify and Swift CI.
- Merged current main (74832f9) into the DIW-106 branch, retaining the esbuild override.
- Baseline with main included: pnpm verify, 49/49 tasks; server 292 tests.
- Confirmed a credential persistence race after device revoke; posted review 5818342950 on #24.

- Added a shared transaction guard to all credential/device mutations and authenticated challenge creation.
- Permanent concurrency tests use real HTTP and Postgres row locks: 11 regressions RED→GREEN.
- Found and reproduced stale-time TOTP confirmation; now samples time under the owner lock.
- Anonymous challenge budget tests RED→GREEN (60/minute across 2 instances, restart persistence, retry time, cleanup, unlock independence).

- Independent reviewer found a stale refresh clock across session-row waits. Two permanent HTTP/Postgres tests reproduced expiry/grace extension (200 instead of 401); clock now sampled after the locking reads.
- Final verification: pnpm verify, 49/49 tasks; server 308, contracts 310, i18n 2,915 tests. Typecheck, lint and formatting passed.
- Swift generation/build/tests passed: DiwanAPI up to date, 14 tests.
- Independent whole-branch security review completed; its sole P2 refresh-clock finding is fixed with 2 permanent RED→GREEN tests.

## Final state
- All identified security issues fixed; no unresolved review threads or product questions.
- PR #24 contains current main after #21 and #23; esbuild override retained.
- CI on a299638 passed verify and swift client: https://github.com/nasraldin/diwan/actions/runs/42493919536
- Ready for final HANDOFF removal, exact-head CI and authorised squash merge.
- Remaining scoped follow-ups: passkey deletion in S09; Electron passkey feasibility spike in DIW-111. Renovate installation/required-check configuration are separate owner administration tasks.

## Decisions
- User requested security fixes and updating PRs from main after earlier merges.
- User explicitly keeps passkey deletion in S09.
- No new dependencies, infrastructure changes or migrations are needed.

## Open
- DIW-111 still owns the Electron Associated Domains/HTTPS renderer feasibility spike.

## Review decisions
- Global anonymous issuance cap is intentional: it bounds storage across processes/restarts; sustained API-reachable flooding can temporarily delay new passkey options. Documented this cost and removed an overly broad availability claim. Authenticated unlock and issued assertions remain available.
- Existing streams intentionally outlive access-token expiry and check session/idle state at pings; same-process revoke/sign-out closes streams immediately after commit. No change to this existing contract.
- Synced-passkey retention and S09 deletion deferral remain as explicitly requested.

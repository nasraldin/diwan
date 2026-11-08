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

- Full verification after fixes: pnpm verify, 49/49 tasks; server 306, contracts 310, i18n 2,915 tests. Typecheck, lint and formatting passed.

## Next
- Finish the local Swift client build/tests (running).
- Independent review of the full DIW-106 branch and fix any findings.
- Push updates, wait for green CI, resolve review discussion, remove HANDOFF in final commit, squash-merge #24.

## Decisions
- User requested security fixes and updating PRs from main after earlier merges.
- User explicitly keeps passkey deletion in S09.
- No new dependencies, infrastructure changes or migrations are needed.

## Open
- DIW-111 still owns the Electron Associated Domains/HTTPS renderer feasibility spike.

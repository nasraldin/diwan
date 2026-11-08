# DIW-106 — review fixes

## Done
- Reviewed and merged #21, then #23; both had green verify and Swift CI.
- Merged current main (74832f9) into the DIW-106 branch, retaining the esbuild override.
- Baseline with main included: pnpm verify, 49/49 tasks; server 292 tests.
- Confirmed a credential persistence race after device revoke; posted review 5818342950 on #24.

## Next
- Add permanent HTTP/Postgres concurrency tests for authorization at commit time.
- Revalidate sensitive changes under owner → device → session locks; preserve unlock and self-revoke semantics.
- Bound public WebAuthn challenge issuance across processes; document contract, EN/AR errors and retry semantics.
- Run full verification, Swift tests, independent review, push updates, wait for green CI, remove HANDOFF in final commit, squash-merge #24.

## Decisions
- User requested security fixes and updating PRs from main after earlier merges.
- User explicitly keeps passkey deletion in S09.
- No new dependencies, infrastructure changes or migrations are needed.

## Open
- DIW-111 still owns the Electron Associated Domains/HTTPS renderer feasibility spike.

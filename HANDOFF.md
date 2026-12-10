# Handoff

## PR #158 review follow-up (DIW-105, DIW-746)

- The TypeScript server uses separate budgets for clients behind proxies listed in `APP_TRUSTED_PROXY_ADDRESSES`. Direct requests use their socket address. The request-wide 429 uses `rate_limited` and preserves the same retry delay in the body and header.
- Targeted server tests cover hook order, distinct client budgets behind a trusted proxy, ignored forwarded addresses on direct requests, and the 429 response. The sign-in regression covers the generic error notice. With Node 26.14.0, the targeted build, lint, type-check and test run completed all 20 tasks. Server: 418 tests. Desktop: 548 tests passed, 13 skipped. Contracts and i18n suites also passed.
- The macOS warm runner checks the new pnpm path. A fresh-home bootstrap smoke test went from exit 127 to exit 0.
- The hash-checked Semgrep installer resolves dependencies with two explicit overrides for vulnerable upstream pins. The local scan completed with 0 findings.
- Full `pnpm verify` passed formatting, governance, Mermaid, tools, Go build and Go lint. Go integration test `TestExternalNodeMigratesAndKeepsItsOwnerAcrossRestart` hit the client deadline at `CreateFirstAccount`. An isolated rerun with the race detector hit the same deadline. Go code and Go check scripts match the PR head.
- [Windows x64 E2E](https://github.com/nasraldin/diwan/actions/runs/48543332064/job/149145916888) timed out waiting for the A2 connection status. The Conversation test now waits for the second address to appear before accepting the repeated unreachable message. This prevents the first result from advancing the test while the second probe is still checking. The transcript and Conversation suites passed all 29 tests. Desktop type-check, lint and governance passed. Windows x64 CI needs the new commit.
- Merged `main` at `79ea9685`. The sole conflict was this handoff. Kept the active PR #158 notes and honoured the removal of the inherited notes. All 21 CI change-detector checks and 32 governance tests passed after the merge.
- `pnpm e2e --os linux` passed in a fresh Linux ARM64 VM with 23 tests passed and 1 skipped. Both A2 layouts passed, including the Conversation case that timed out in Windows CI.
- Merged `main` again at `695a14a1` with no conflicts. All 14 runner-recovery tests and 32 governance tests passed. GitHub recorded cancellation of both Windows x64 attempts on `9e5cca0a` before the test step.
- The maintainer authorised one push to [PR #158](https://github.com/nasraldin/diwan/pull/158) with their GitHub account. Verify Windows x64 E2E on the resulting PR head.

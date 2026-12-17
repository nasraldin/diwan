# DIW-965 and DIW-975

## Completed

- `ccabe7f` validates desktop starts before dispatch and keeps safe runner refusal details. Regression tests cover failed starts, R6 controls, R9 retries and R12 stop recovery.
- `082bf4f` and `99abac3` record [run and desktop acceptance](docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-965-runs). Both tasks are Verified. The next client task is DIW-976.
- Focused Go race tests passed on macOS arm64. Linux arm64 E2E passed 137 tests with three skips. The native AppImage test passed separately. The other two skips are macOS-only. The [six-target release matrix](https://github.com/nasraldin/diwan/actions/runs/49788511889) predates this branch.
- The packaged Linux node and a separate Go runner passed a manual Git checkpoint, resume and cancellation check with a scripted CLI. The Electron suite still uses the TypeScript runner.
- [Security scanners](https://github.com/nasraldin/diwan/actions/runs/50005263641) passed on `082bf4f`. Local governance, Mermaid and Semgrep passed.
- `pnpm verify` passed on 17 December 2026, including Go race tests, govulncheck, schema checks and 53 of 53 workspace tasks (38 cached). The additional R6 assertions passed in a focused race run. Self-review and `git diff --check main` passed.

## Remaining checks and decisions

- The manual quality workflow skips SonarQube. The local private comparison project `SWF-pr-diw-965-local-d5088c7dc404-1797426320` returned HTTP 403 on the Browse check. The scanner account needs project access before the baseline and branch scan can run. No permissions were changed.
- Do not open a PR until the Quality Gate is clear. When a PR exists, replace the branch search in the changelog with its numbered link. No user guide source changed.
- No product decisions are open. The HTTP client remains in place until DIW-976. Run policy wiring stays with DIW-703, DIW-402 and DIW-403.

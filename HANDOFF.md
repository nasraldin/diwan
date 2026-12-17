# DIW-976 desktop generated client

## Completed

- This branch starts at `ab5650d` on `codex/diw-965-run-parity`. DIW-965 and DIW-975 passed their private SonarQube comparison against `d5088c7`. Their branch records the result in `8f29cd6`.
- `75dee05` moved sessions, refresh, validated operations and event replay to the generated client. `eaa82a8` covers passkey challenges, the selected server, remote response encoding and suspend/resume.
- [Acceptance evidence](docs/superpowers/plans/2026-11-21-go-node-migration.md#diw-976-the-desktop-main-process-uses-the-generated-client) includes the separate Go runner, generated service calls and real socket test. The API client passed 132 tests. The desktop workspace passed 551 tests with 13 skipped.
- Runner registration stays outside the renderer. Compatibility endpoints remain for other clients. No user guide steps or screenshots changed.
- `9a411a8` passed the 119 Linux Electron shell tests, including the suspend and resume case with a real node update. The private SonarQube comparison against `ab5650d` passed with 86.1% coverage, zero duplication, no violations and no security hotspots on new code.
- The [security workflow](https://github.com/nasraldin/diwan/actions/runs/50012643523) passed on `bdd1959`. Local Semgrep and the production dependency audit found no issues.
- `pnpm verify` passed on 17 December 2026, including Go race tests, govulncheck, generated schema checks and 53 of 53 workspace tasks (45 cached). The final governance and Mermaid checks passed for 93 diagrams. Self-review and `git diff --check main` passed.
- Linux arm64 Electron passed 138 tests with three skips (two macOS-only and the separate package check). The Linux arm64 AppImage passed onboarding and single-window relaunch in a separate Ubuntu VM. The remote sign-in cases passed after the client began requesting identity encoding.

## Next

- Platform CI needs an open PR. The manual security workflow skips hosted SonarQube and platform jobs. Docker was unavailable for Compose and there was no macOS test VM. The Electron sleep test uses power events in a VM.
- No open product decisions. Replace the changelog branch search with the PR link when one exists. Keep this file until review and merge readiness.

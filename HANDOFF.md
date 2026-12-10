# Handoff

## PR #158 review follow-up (DIW-105, DIW-746)

- The TypeScript server uses separate budgets for clients behind proxies listed in `APP_TRUSTED_PROXY_ADDRESSES`. Direct requests use their socket address. The request-wide 429 uses `rate_limited` and preserves the same retry delay in the body and header.
- Targeted server tests cover hook order, distinct client budgets behind a trusted proxy, ignored forwarded addresses on direct requests, and the 429 response. The sign-in regression covers the generic error notice. With Node 26.14.0, the targeted build, lint, type-check and test run completed all 20 tasks. Server: 418 tests. Desktop: 548 tests passed, 13 skipped. Contracts and i18n suites also passed.
- The macOS warm runner checks the new pnpm path. A fresh-home bootstrap smoke test went from exit 127 to exit 0.
- The hash-checked Semgrep installer resolves dependencies with two explicit overrides for vulnerable upstream pins. The local scan completed with 0 findings.
- Full `pnpm verify` passed formatting, governance, Mermaid, tools, Go build and Go lint. Go integration test `TestExternalNodeMigratesAndKeepsItsOwnerAcrossRestart` hit the client deadline at `CreateFirstAccount`. An isolated rerun with the race detector hit the same deadline. Go code and Go check scripts match the PR head.
- [Windows x64 E2E](https://github.com/nasraldin/diwan/actions/runs/48543332064/job/149145916888) timed out waiting for the A2 connection status. The Conversation test now waits for the second address to appear before accepting the repeated unreachable message. This prevents the first result from advancing the test while the second probe is still checking. The transcript and Conversation suites passed all 29 tests. Desktop type-check, lint and governance passed. Windows x64 CI needs the new commit.
- The review fixes are on `codex/pr-158-review-fixes`. Pushing to [PR #158](https://github.com/nasraldin/diwan/pull/158) needs a separate agent GitHub identity under [agent governance](docs/engineering/agent-governance.md#51-nothing-reaches-main-without-the-maintainer-diw-748). The configured GitHub login belongs to the maintainer.

## Desktop production build warnings (DIW-113)

- Rolldown splits the desktop renderer by package and feature. The largest minified chunk fell from 2,314.85 kB to 436.21 kB with Vite's 500 kB warning threshold.
- The desktop build removes the React Server Components directive from Framer Motion and Radix UI modules while keeping source offsets. The Electron renderer runs entirely on the client.
- The production build passed without warnings on macOS and Linux arm64. The build regression test reproduced both warnings against the original configuration and passed with the fixes. The desktop suite passed 546 tests, and desktop lint and type-check passed.
- `pnpm verify` passed locally with 53 successful workspace tasks.
- The local macOS E2E attempt timed out waiting for the Tart guest to start. The app tests did not start in that guest.
- The Linux VM passed all nine enabled desktop E2E tests. The host command returned an error after testing because the guest had no screenshots directory to archive.

## Before merge

- Check Platform CI and the SonarQube Quality Gate for the new head of [PR #149](https://github.com/nasraldin/diwan/pull/149).

## PR #149 review follow-up (DIW-111, DIW-112, DIW-113)

- Removed Quick Start's generated password and passwordless Continue. Guided setup asks for a password, offers a passkey, and keeps workspace creation behind recovery-code confirmation. Deferred setup and the workspace submission share the in-flight owner creation.
- Home and Overview show waiting runs and recent failures. Overview reports inventory errors and keeps later checklist cards closed until their prerequisite is met. Bulk run controls keep the original operation and report failed requests while refreshing current run state.
- Packaged About uses the bundled app icon on macOS and Windows as well as Linux. The scanner job now resumes slow Semgrep wheel transfers within a bounded budget and verifies the pinned checksum.
- Restored first-run passkey, restart, revocation, Arabic, remote connection and password-lock scenarios, plus renderer access denial, run failure, pause and resume, and reconnect coverage.
- Preview data created using the removed Quick Start path may lack a usable sign-in method. In the earlier preview, a freshly authenticated owner can generate recovery codes in Settings before upgrading. There is no automatic credential migration.
- The local macOS Tart guest did not boot within 180 seconds. Use Platform CI to verify macOS and Windows after pushing the follow-up.
- Linux VM verification passed all 20 enabled tests, with the packaged-only test skipped. Evidence includes deferred recovery-code confirmation, setup progress across an app restart, run stop after relaunch, terminal output, Usage figures, runner restart, and resuming after an account limit resets.
- The local Semgrep installer resumed the wheel after two transfer timeouts, verified its SHA-256, and ran four rules on 517 files with zero findings. Bash syntax, ShellCheck, actionlint, and repository governance checks passed.
- The first Platform run passed the macOS, Linux, and Windows desktop jobs. SonarQube reported 70.6% new-code coverage against the 80% gate and seven findings. The follow-up resolves the reported assertion, status element, and conditional expression findings without changing the gate.
- The Linux coverage run passed all 21 first-run and shell E2E tests. New cases cover deferred owner startup failure and retry, a rejected pause from Overview, and a partial bulk pause followed by retry and resume. The bulk retry waits for refreshed run state. Overview and inventory unit tests cover pending and failed requests, empty inventory prerequisites, late responses after reconnect, and stream updates received during a list request.
- Platform CI reported a Windows timeout in the Overview pause test, followed by three run-start conflicts. The test now waits for the named run's activity before clicking Pause, verifies the fixture received the request, and stops runs it started even after a failed assertion. The complete local Linux suite passed all 23 enabled tests with the revised fixture, and desktop lint and type-check passed.
- The next Windows E2E run returned HTTP 502 on run creation after the node restart. The reconnect test now checks for a fresh heartbeat from the runner before continuing. The complete Linux suite passed all 23 enabled tests with this check.
- SonarQube passed on `05846e72` with 87.0% new-code coverage, 84.8% line coverage, 89.3% branch coverage, and zero open new-code issues. The Windows reconnect follow-up changes only the E2E test and these notes. [SonarQube CI job](https://github.com/nasraldin/diwan/actions/runs/48373193621/job/148572172940)
- Windows x64 cleared the run-start failures after the heartbeat check. It received the individual Overview pause request but did not show the refusal alert in the test. The Overview E2E case now checks a real pause, checkpoint, and resume by keyboard. The separate bulk E2E case still checks rejection, the error alert, and retry. Windows ARM64 packaging is queued because its dedicated runner is offline.
- Windows x64 also timed out waiting for the Overview Resume control after a successful-path pause. The run controls now refresh the active and recent run lists independently of the setup inventory. The Overview test confirms the node recorded the checkpoint before checking Resume. Desktop lint, type-check, formatting, and all 23 enabled Linux E2E tests passed with this follow-up.

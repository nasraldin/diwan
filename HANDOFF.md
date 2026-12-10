# Handoff

## PR test builds as workflow artifacts (branch `ci/pr-desktop-test-artifacts`)

- `.github/workflows/build.yml` uploads the desktop packages of same-repository pull requests for seven days. Artifact names include the workflow attempt so a rerun can keep its own downloads. The macOS app is zipped with `ditto` and ad-hoc signed. The Linux download includes a tar archive that preserves AppImage executable permissions and the `.deb` packages alongside it. Extraction instructions are in [CI conventions](docs/16-conventions.md#8-ci).
- Nothing is published as a GitHub Release or tag, and no signing secret is used. Fork pull requests get no artifacts.
- A change to `build.yml` now counts as a workflow change in `.github/scripts/ci-changes.sh`, so every CI job runs, including the desktop build that makes the uploads. Before this, the first PR run skipped the build, so the uploads were never exercised. Covered by `ci-changes.test.sh` (21 of 21, with two new cases).
- The [initial Platform CI run](https://github.com/nasraldin/diwan/actions/runs/48540768358) passed and published all three artifacts before the review fixes. The review regression check reproduced the colliding names on the original workflow and confirmed distinct names for attempts 1 and 2 on all three platforms after the fix. It also ran the Linux archive step on two sample AppImages and confirmed both could execute after ZIP and tar extraction.
- Next: confirm all three revised uploads on Platform CI for [PR #159](https://github.com/nasraldin/diwan/pull/159).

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

# Handoff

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

## CI runner recovery (DIW-1012)

- PR #149 at `dcaed806` passed all 19 checks after the stale Windows ARM64 listener was restarted inside its interactive guest.
- The separate watchdog checks GitHub independently of the workers and only recovers configured offline, idle registrations. It rechecks status immediately before each attempt, and the local recovery commands refuse to signal a listener while a worker is present.
- Host power logs and the runner's OAuth rejection showed that the guest clock was 23 minutes behind after sleep. Windows Time resync restored a valid clock, and GitHub reported all 12 persistent runners online. The watchdog checks the guest clock before recovery and holds a macOS keep-awake assertion while the Mac is on AC.
- Installed the watchdog as `local.diwan.runner-watchdog` on the Mac. It can recover Windows ARM64, the warm Tart macOS guest, and three local Linux containers.
- The Mac's SSH aliases now load the existing key passphrase from Keychain in batch mode. Enabled watchdog recovery for all seven Proxmox runners and verified their idle checks. Fedora uses its existing direct SSH login because its SELinux-confined guest agent cannot inspect desktop runner processes. A disposable worker in the offline Debian container made the live recovery guard refuse with exit 2. The listener and worker both stayed running.
- The watchdog observes per-job registrations and leaves their recovery to their launchers.
- Verification passed with Go 1.27.4: `pnpm verify --concurrency=2` completed all 53 workspace tasks. Four watchdog tests passed. The five local recovery commands passed their access checks, and the Windows guest clock was within two seconds of the host after synchronization.
- Proxmox rollout evidence: the Windows guard refused with a worker fixture. The installed watchdog recovered the genuinely offline `ci-linux-02` after three minutes, Docker restarted its supervisor, and GitHub reported the same registration online. The six healthy Proxmox runners passed non-mutating checks.
- Rebased DIW-1012 on `40eaec51`, preserving the existing main handoff. Full local verification passed all 53 tasks. The watchdog tests measured 93.55% line coverage and 95.31% branch coverage. The runbook records the remaining race if a runner reconnects and accepts a job during recovery. [PR #160](https://github.com/nasraldin/diwan/pull/160)

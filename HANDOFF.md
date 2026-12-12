# Main CI follow-up

## Done

- Confirmed PR #161 landed as `a262354e`. The default SonarQube project reported 80.2% overall coverage, zero open issues, and 78.3% new-code coverage against its November 12, 2026 period. The Quality Gate requires 80% for that period. The PR passed against its own Git merge base.
- Fixed Home's run control overlap by using the width of the Home content area for the layout. The new Electron test reproduced the overlap with the Side Workspace docked, then passed after the fix.
- A repeat AppImage run found a second overlap in the two-column layout. The implicit tracks let a run row extend past its column. The regression was red before constraining the inner grid and passed after the fix, along with the existing Home pause test. The test clears its browser metrics override when it exits.
- Made the Library export assertion wait for the whole expected document or run summary, and start the deletion test on a fresh Library screen.
- Exercised saving or discarding an issue automation, keeping a specification draft, selecting Board rows with the keyboard, and choosing or cancelling an Assistant folder. The specification and Board tests passed with their preceding tests selected in the same Linux ARM64 run.
- Exercised recovery-code redemption through three API lifecycles on the same PostgreSQL database. A used code stays invalid after restart and the remaining codes still work.
- The macOS runner acknowledged an assignment but started no worker. GitHub retained its busy flag while marking it offline. Guest HTTPS and IPv4 forwarding worked. The guarded recovery command restarted the listener and the runner accepted a new job. The watchdog now allows recovery for this state only for explicitly configured runners with a local worker guard. Enabled it for `ci-macos` in the installed watchdog and confirmed the new process reported the runner online.
- OSV Scanner received SIGKILL on `ci-linux-01` and `ci-linux-02`. In an isolated Linux ARM64 guest, the 5 GiB Go memory target reduced peak resident memory from about 7.5 GiB to 5.7 GiB and preserved both findings. The node and the Temporal spike now use `go-openapi/swag/yamlutils` 0.27.1, which fixes GHSA-hwp8-w8pv-xq8f. Both the vulnerability and licence scans passed on the patched tree in an 8 GiB scope.

## Verification

- `pnpm verify` passed after the desktop test additions. The API restart test passed separately with the Go race detector.
- GitHub's Go lint flagged the recovery test's complexity. Both integration tests now share the server setup. The API package lint and both assembly tests passed locally with the recovery assertions intact.
- All 15 watchdog tests passed, including rechecking GitHub before recovery and handling a refusal from the local worker guard.
- The workspace setup test waits for its checklist to render on a fresh route. This addresses the locator timing failure recorded by the macOS rehearsal. It passed with the neighbouring Home tests in the isolated Linux run.
- The hosted ARM64 release rehearsal ran the shared shell suite past the ten-minute authentication window for revoking a machine. The test now signs out and back in through the desktop before exercising removal, and surfaces errors from the confirmation dialog. Both machine tests passed in the isolated ARM64 guest. A Go API regression verified that an older session cannot revoke the enrolled runner, and that a fresh sign-in can. Both API revocation cases passed with the race detector.
- Actionlint and the governance checks passed with the OSV memory configuration. `pnpm check:go` and the Temporal spike build passed with the updated Go dependency.
- The isolated Linux ARM64 run at `7f806eed` built the native AppImage and passed 133 tests across all five suites, with two platform-specific skips. All 114 shell tests passed, including machine removal, export, evidence deletion and Pause. The packaged app opened onboarding and preserved one window when relaunched.
- GitHub's Linux ARM64 release rehearsal at the same revision confirmed all 133 applicable tests and the AppImage smoke test. Fedora, Ubuntu, Windows x64 and macOS E2E also passed in the rehearsal. CodeQL, Scorecard and the release scanner jobs passed.
- A private analysis against the November 12 baseline reproduced 78.3% new-code coverage for the initial Linux fix. The final scoped scan of `c66df0df` passed the PR Quality Gate against `a262354e` with 80.1% whole-project coverage and zero open findings. The default project and gate were left as configured.

## Open

- The later Windows ARM64 rehearsal returned HTTP 503 from the live node, then several workspace tests failed. Its teardown removed the logs. Windows CI now retains only this attempt's screenshots and node logs on failure and removes its temporary folder afterwards. A full isolated Windows ARM64 reproduction of `0ba831d7` is running with the node logs retained.
- The health handler opened fresh database sessions for its probe. An integration test left the API pool usable and had a real PostgreSQL instance refuse new sessions. The previous handler returned 503 while the owner session still worked. The handler now uses the API pool for its migration query and the test passes. The hosted Windows failure still needs confirmation against its own logs.

- The historical new-code period still needs additional coverage. An unminified renderer experiment identified line hits lost in the minified report. Adding the genuine line data while preserving the existing branch counters still produced only 78.6% against the November 12 baseline. The checked-in coverage build stays as configured. Compare changes against that baseline before marking the follow-up ready.
- GitHub reports zero open CodeQL alerts and zero Dependabot alerts. The six Scorecard alerts concern branch protection, reviewed changesets, SAST and CI history, repository age, and the OpenSSF Best Practices badge. The review policy and badge require maintainer involvement. Scorecard's observed history changes as new checked and reviewed changesets replace older entries.
- The older Windows ARM64 rehearsal found three failures. The System check now waits for the API version cell to render. Fixture cleanup retries transient file locks after uninstall, following Windows' handle-release behavior. The onboarding test reports a form error if saving the working week fails.
- The local Windows guest could not register its node service because its interactive test task lacked administrator rights. The same settings test passed when the task was relaunched at the highest run level, as the warm runner does. All three focused Windows ARM64 cases then passed together, including relaunch and recovery-code handling. The local guest recipe and its test now require that run level.
- The GitHub macOS and Windows E2E jobs completed successfully on `a262354e`. The three linked Linux failures were in the shell suite of the ARM64 job.

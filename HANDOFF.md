# Main CI follow-up

## Done

- Confirmed PR #161 landed as `a262354e`. The default SonarQube project reported 80.2% overall coverage, zero open issues, and 78.3% new-code coverage against its November 12, 2026 period. The Quality Gate requires 80% for that period. The PR passed against its own Git merge base.
- Fixed Home's run control overlap by using the width of the Home content area for the layout. The new Electron test reproduced the overlap with the Side Workspace docked, then passed after the fix.
- Made the Library export assertion wait for the whole expected document or run summary, and start the deletion test on a fresh Library screen.
- Exercised saving or discarding an issue automation, keeping a specification draft, selecting Board rows with the keyboard, and choosing or cancelling an Assistant folder. The specification and Board tests passed with their preceding tests selected in the same Linux ARM64 run.
- Exercised recovery-code redemption through three API lifecycles on the same PostgreSQL database. A used code stays invalid after restart and the remaining codes still work.

## Verification

- `pnpm verify` passed after the desktop test additions. The API restart test passed separately with the Go race detector.
- GitHub's Go lint flagged the recovery test's complexity. Both integration tests now share the server setup. The API package lint and both assembly tests passed locally with the recovery assertions intact.
- The final isolated Linux ARM64 run built the native AppImage and passed 133 tests across all five suites, with two platform-specific skips. All 114 shell tests passed, including the export, evidence deletion and Pause cases. The packaged app opened onboarding and preserved one window when relaunched.
- A private analysis against the November 12 baseline reproduced 78.3% new-code coverage for the initial Linux fix. A separate scan of `3e712ee9` passed the PR Quality Gate against `a262354e` with 80.2% whole-project coverage and zero open findings. The default project and gate were left as configured.

## Open

- The historical new-code period still needs additional coverage. An unminified renderer experiment identified line hits lost in the minified report. Adding the genuine line data while preserving the existing branch counters still produced only 78.6% against the November 12 baseline. The checked-in coverage build stays as configured. Compare changes against that baseline before marking the follow-up ready.
- GitHub reports zero open CodeQL alerts and zero Dependabot alerts. The six Scorecard alerts concern branch protection, reviewed changesets, SAST and CI history, repository age, and the OpenSSF Best Practices badge. The review policy and badge require maintainer involvement. Scorecard's observed history changes as new checked and reviewed changesets replace older entries.
- The GitHub macOS and Windows E2E jobs completed successfully on `a262354e`. The three linked Linux failures were in the shell suite of the ARM64 job.

# SonarQube on main

## Done

- Reproduced the November 12 new-code period in a private SonarQube project using revision `30e17f120ec5b0619fd91fdaea32c42cce362b16` and the same 80% coverage, 3% duplication and zero-new-issues conditions. The failing GitHub Actions analysis at `0a6ff467` recorded 70.9% coverage and 172 issues. The private reproduction recorded 70.7% and 180 with local tooling and platform reports.
- Fixed findings in first-party code and tooling and normalized the redundant directive in generated TypeScript clients. The branch kept the existing scan scope and baseline.
- Collected coverage in the runner and adapter subprocesses, repository checks, schema harness, graph rebuild and Temporal recovery. Added regression tests for the installed service, runner command replies and disconnects, run-state recovery and VM image preparation.
- Full `pnpm verify` passed on the self-reviewed candidate through `6f3b3228`, using the official Node 26.14.0 binary. The Homebrew build of the same version uses CLDR 49 and failed the committed CLDR 48 fixture.
- Native Linux/arm64 Go coverage passed in the disposable Go 1.27.4 Debian Trixie container, and the real systemd install, restart, upgrade, rollback and purge passed in a fresh Ubuntu VM.
- Both desktop suites passed all 30 tests in a fresh Ubuntu VM. The report remapped Chromium coverage to 33 renderer source files. Private analysis of `c1b51b0f` recorded 79.7% coverage and zero issues against November 12. The PR baseline passed at 81.1% with zero issues.
- The second desktop run also passed all 30 tests and added Electron main-process coverage and coverage of the installed Go service. At `6f3b3228`, both private gates passed with zero issues, at 80.1% against November 12 and 80.6% against the PR merge base.
- Opened [draft PR #143](https://github.com/nasraldin/diwan/pull/143). Native Windows coverage passed. Moving the graph fixtures off memory-backed `/tmp` let the graph step pass on the ARM64 runner. The next step needed the checkout's patched Temporal module, so the workflow now prepares it before building the crash-recovery probe.
- In a clean 5 GiB clone of the CI runner, a Temporal linker was killed during the parallel build. Serial linking without debug data compiled successfully and reached the integration probe. The probe then hit HTTP 429 downloading PostgreSQL, so the job fetches the pinned archive once from Maven Central and reuses it for the Temporal, service and desktop fixtures.
- In the CI runner image, the shared archive supported both Temporal recovery modes, the schema probes, the installed-node lifecycle and all 30 desktop tests. Fixed the renderer report assertion's shell escaping after the test run reached report collection.
- At the pushed head `2d83e7b6`, the corrected desktop step produced both reports in a fresh CI-image VM. Private SonarQube scans using those reports and the native Windows reports from the exact head passed with zero new issues. Coverage was 80.1% against the November 12 baseline and 81.1% against the PR merge base.
- [GitHub Actions](https://github.com/nasraldin/diwan/actions/runs/47702296457) passed native Windows coverage. On attempt 3 the Linux job passed the graph, Temporal, schema and installed-node steps. The JIT runner then reported the job abandoned during desktop E2E, so the workflow skipped the scan. The previous retry was also abandoned.
- The [separate desktop CI](https://github.com/nasraldin/diwan/actions/runs/47702296413) failed on macOS, Ubuntu and Fedora after Maven Central returned HTTP 429 for the PostgreSQL archive. Its node log artifacts provide the download errors.
- Removed the replacement flagged by CodeQL from the Windows media fixture. The Linux fixture test passes.
- Switched the node's PostgreSQL fetch to the Maven Central endpoint used by the working SonarQube fixture and verified the bytes of all five distinct pinned archives there. Split the ARM64 SonarQube integration suites into independently retryable jobs. The scan still requires every coverage report.

## Next

- Verify CodeQL alert 27 clears and the SonarQube and desktop CI workflows pass. Use the PR's Linux integration artifacts to repeat the November 12 comparison.
- Remove this handoff before merge when review and checks are complete.

## Open questions

- The branch is still a draft. The official PR scan and the first scan of main after merge remain unverified.

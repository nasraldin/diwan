# SonarQube on main

## Done

- Reproduced the November 12 new-code period in a private SonarQube project using revision `30e17f120ec5b0619fd91fdaea32c42cce362b16` and the same 80% coverage, 3% duplication and zero-new-issues conditions. The failing GitHub Actions analysis at `0a6ff467` recorded 70.9% coverage and 172 issues. The private reproduction recorded 70.7% and 180 with local tooling and platform reports.
- Fixed findings in first-party code and tooling and normalized the redundant directive in generated TypeScript clients. The branch kept the existing scan scope and baseline.
- Collected coverage in the runner and adapter subprocesses, repository checks, schema harness, graph rebuild and Temporal recovery. Added regression tests for the installed service, runner command replies and disconnects, run-state recovery and VM image preparation.
- Full `pnpm verify` passed at `c1b51b0f`. Workspace coverage passed using the official Node 26.14.0 binary. The Homebrew build of the same version uses CLDR 49 and failed the committed CLDR 48 fixture.
- Native Linux/arm64 Go coverage passed in the disposable Go 1.27.4 Debian Trixie container, and the real systemd install, restart, upgrade, rollback and purge passed in a fresh Ubuntu VM.
- Both desktop suites passed all 30 tests in a fresh Ubuntu VM. The report remapped Chromium coverage to 33 renderer source files. Private analysis of `c1b51b0f` recorded 79.7% coverage and zero issues against November 12. The PR baseline passed at 81.1% with zero issues.

## Next

- Collect Go coverage from the desktop's installed appnode and measure it against the same November baseline. Repeat the PR-baseline analysis for the complete candidate.
- Finish `pnpm verify` on the self-reviewed candidate. Open a draft PR after the historical-period scan clears and verify the CI reports. Remove this handoff before merge.

## Open questions

- The initial scratch analysis used a native Windows artifact from the failing main run. The branch's native Windows and Linux integration job results still need confirmation from Actions.

# SonarQube on main

## Done

- Reproduced the November 12 new-code period in a private SonarQube project using revision `30e17f120ec5b0619fd91fdaea32c42cce362b16` and the same 80% coverage, 3% duplication and zero-new-issues conditions. The failing GitHub Actions analysis at `0a6ff467` recorded 70.9% coverage and 172 issues. The private reproduction recorded 70.7% and 180 with local tooling and platform reports.
- Fixed findings in first-party code and tooling and normalized the redundant directive in generated TypeScript clients. The branch kept the existing scan scope and baseline.
- Collected coverage in the runner and adapter subprocesses, repository checks, schema harness, graph rebuild and Temporal recovery. Added regression tests for the installed service, runner command replies, run-state recovery and VM image preparation.
- Full `pnpm verify` passed at `c8912609`. The work since then needs a fresh full run. Workspace coverage at `b3990169` passed using the official Node 26.14.0 binary. The Homebrew build of the same version uses CLDR 49 and failed the committed CLDR 48 fixture.
- Native Linux/arm64 Go coverage passed in the disposable Go 1.27.4 Debian Trixie container, and the real systemd install, restart, upgrade, rollback and purge passed in a fresh Ubuntu VM.

## Next

- The complete private scan at `15665039` had 77.2% coverage and 3 issues. Candidate tests and coverage collection continued after that scan. Validate the next analysis against the same November baseline. The ordinary PR comparison is narrower.
- Check the instrumented desktop shell in the disposable Linux VM and confirm that its LCOV resolves to the original TypeScript files and reports executed renderer lines. Import the new native Linux reports and re-run the local gate.
- Finish self-review and `pnpm verify`. Open a draft PR only after the historical-period scan clears and verify the CI reports. Remove this handoff before merge.

## Open questions

- The initial scratch analysis used a native Windows artifact from the failing main run. The branch's native Windows and Linux integration job results still need confirmation from Actions.

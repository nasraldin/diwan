# Handoff · DIW-747 / DIW-748

## Done

- The changes are in draft [PR #161](https://github.com/nasraldin/diwan/pull/161).
- The maintainer approved one security and coverage pull request and authorised the work in this session. The checked-out baseline is the merge of #158 on `main`.
- CodeQL and Scorecard now have their own workflow result while retaining the existing analysis keys. SonarQube still waits for the original Quality Gate in the separate quality workflow.
- Scorecard publishing uses a workflow with no global environment and surfaces API rejections. CodeQL publishes PR results to GitHub for review.
- The runner no longer checks whether the outbox log exists before opening it. Desktop event cursors store the server fingerprint and still load the old format. The SonarQube helper writes output records to standard output for the trusted step to redirect. Runner usage fixtures pass events as subprocess arguments.
- The policy fuzzer found drive-qualified paths that could survive normalisation. The Go and TypeScript implementations now agree and reject them. The Go verification workflow executes the fuzzer.
- Desktop E2E covers actual import-draft checks and persistence of appearance choices. It also protects the project-wizard refactor, which simplifies documented SonarQube findings.

## Verification and pending work

- `pnpm verify` passed with the pinned Node 26.14.0 toolchain. The full Linux Electron VM suite passed 25 tests with one packaged-build test skipped. A separate run of the two new flows passed and produced renderer LCOV. The policy fuzzer ran for 15 seconds. The first macOS VM did not boot.
- The SonarQube main project last reported 59.3% new-code coverage and 389 findings. Its previous-version period starts on 12 November 2026. Desktop accounts for 12,614 of the uncovered lines and conditions, including both shipping screens and design reference routes. Keep the gate, baseline and coverage scope intact while extending tested behaviour. The branch preflight compares against the actual merge base and cannot prove the target for the longer main period.
- The merge-base SonarQube scan of `94bb6c71` passed with 93.1% coverage and zero new issues. It imported the runner, cursor, contracts, Go policy, and Electron coverage reports.
- CodeQL ran successfully on the candidate branch, and GitHub lists zero open alerts on the branch after false-positive triage of #30 and #31. Eight actionable alerts are still open on the default branch until the code lands and its scanner completes.
- Scorecard's repository-age and approval-history findings need time and genuine review activity. The current ruleset requires the Verify check and zero approvals. The maintainer is the only direct collaborator. Add an independent reviewer before enforcing approval so routine merges remain possible. The OpenSSF Best Practices badge needs external project evidence.

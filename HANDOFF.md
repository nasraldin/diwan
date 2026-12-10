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

## Whole-project SonarQube follow-up

- The main project reports 65.1% across the full codebase and 422 open findings. The 59.3% and 389 findings above are for its active new-code period. At the current denominator, exceeding 80% overall means testing roughly 9,800 more lines or conditions.
- Fixed the renderer source-map chain so actual Electron execution of `packages/ui` maps to its TypeScript. The Linux browser report now includes 77 shared UI source records, and CI verifies there are positive execution counts in the desktop and shared UI trees. The quality job reports absolute and changed-code metrics separately.
- Four Linux Electron regressions passed with coverage collection: reduced motion, live System data, workspace creation verified through the node API, and the shipped security preview’s risk and licence decisions. The production sourcemap regression also passed. This is progress toward the overall target; the whole-project CI scan still needs to confirm the measured change.
- Resolved batches of findings in token generation, React table reconciliation, reduced motion, live run status rendering, and accessibility. The token suite confirms emitted CSS and Swift files match the committed outputs.
- Additional regressions exercise the Board and automation workflows in Electron. The ICU editor now uses the existing parser to preserve nested placeholders and empty plural options, with unit tests for valid, malformed and unrelated messages. The discussion completion replaces only the active mention. The About window reads developer Git metadata through a fixed executable and checks for the macOS developer-tools shim before running it.
- The Linux Electron revocation regression exposed the real node’s final offline event restoring a revoked machine to the desktop inventory. Reloading the enrolled list on offline events distinguishes a revoked machine from an enrolled, disconnected machine. The regression passes against the Go node and the inventory test also covers an older response arriving after removal.
- The branch keeps the existing main period, gate and coverage scope.
- The `6f9d85ac` candidate measured 66.6% whole-project coverage and 287 unresolved findings, compared with 65.1% and 422 on main. The merge-base gate found 50.8% coverage and one new finding about a Windows path literal. The candidate includes current workspace and Electron coverage and reuses CI platform reports only where the corresponding source is unchanged.
- The `dc62e43b` candidate measured 67.7% whole-project coverage, 284 open issues and zero open vulnerabilities. Its merge-base coverage was 70.0%. The Linux Electron first-run and shell suites passed 34 tests. The native Board card button subsequently passed a keyboard-navigation regression using a failed run stored by the Go node.
- Follow-up tests assert packaged and checkout build metadata, separate controls for attachments and devices, keyboard-driven Settings search, System health recovery against the restarted node, plural editing, and validation and saving in the theme editor. The Windows path literal is corrected. The renderer now has a title before JavaScript runs; the Figma export handles a rejected read and emits no partial result. The preceding Ubuntu CI worker received a shutdown signal, so the final branch still needs a successful CI run.
- The Figma export now awaits its result at the top level. Both success and rejected-read tests pass; the failure emits no partial output. Two focused Linux Electron suites passed covering the Board keyboard fix and the setup, profile and resource-limit workflows. Shared UI tests pass with 89 tests.

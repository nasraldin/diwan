# Moca Studio rebrand

Base: `origin/main` at `0c76053`. Branch: `codex/moca-studio`.

The desktop package uses **Moca Studio** and `com.nasraldin.mocastudio`. Electron's renderer
shows **Moca Studio** in English and **موكا استوديو** in Arabic. The application and installer
names are separate configuration values, so the installer slug stays `moca`. This branch also
updates the node, runner, deployment, tokens, API descriptions, wordmarks, and documentation.
The current setup and compatibility details are in
[the rebrand notes](docs/engineering/moca-studio-rebrand.md).

## Verification

- The arm64 macOS app packaged successfully. Its code signature verified, and its bundle plist
  reports the exact new name and identifier.
- The live Electron smoke check confirmed the branded title and first-run UI in both reading
  directions. A1 Welcome passed for both layouts. The original host run passed 26 of 30
  desktop E2E cases. The four cases that timed out passed on focused reruns, including the
  corrected Arabic selector, setup and passkeys, restart recovery, and the remote-server flow.
  The desktop screenshots and the user guide copies were refreshed.
- TypeScript build, lint and type-check passed. The focused desktop suite passed 123 tests,
  the catalog suite passed 11,161, the server configuration and TOTP suites passed 48, and
  the runner reconnect suite passed all three cases. Swift token and client suites passed
  seven and sixteen tests respectively.
- All twelve Compose integration cases passed on the retry, including backup and restore.
  Governance, Mermaid parsing, the tooling tests, Compose configuration validation, shell
  syntax, and the four Semgrep rules passed. Protocol Buffers generation, breaking-change
  checks and generated-code verification passed in a conventional local checkout after
  clearing the inherited Git config count for the local Buf clone.
- The default E2E VM timed out during boot. The full `pnpm verify` run stopped in the Go race
  suite when the concurrent failed-sign-in test timed out waiting for the lock event.
  The authentication package passed in isolation, and the same failed-sign-in test passed
  with the race detector in isolation. The Go API and runner packages also passed on focused
  reruns.

## Pre-PR verification

- A clean checkout used Node 26.13.0 from `.nvmrc`. The ICU fixture was regenerated for its
  CLDR version, and WebSocket event-stream test clients offer the same `studio` subprotocol
  as the desktop client. The server suite passed all 412 tests after those corrections.
- The serial workspace run passed all 53 build, lint, type-check and test tasks. All 30 desktop
  end-to-end tests passed in host mode. Tart timed out booting the macOS guest in 180 seconds.
- All Go race tests passed with Go package concurrency set to one. The aggregate
  `pnpm verify` stopped at `govulncheck` for GO-2026-6974 in OpenTelemetry 1.45.0. An
  independent run on `origin/main` reported the same advisory. The existing dependency
  updates are tracked in [#95](https://github.com/nasraldin/diwan/pull/95) and
  [#96](https://github.com/nasraldin/diwan/pull/96).
- Schema checks passed when run separately. Formatting, governance, Mermaid, tooling, CI
  change detection, Semgrep, and the production pnpm audit passed.

## Before review

The configured SonarQube server runs Community Build and rejected the branch analysis.
Its scanner requires branch support in Developer Edition or above. The Sonar workflow runs
on main pushes and pull requests, so a feature-branch push does not start an alternate scan.
The maintainer authorized opening [PR #135](https://github.com/nasraldin/diwan/pull/135)
with branch analysis outstanding and will review the blockers. A signed release profile
also needs to match the new bundle identifier and its configured passkey domain.

The previous Sonar job uploaded to the shared project without waiting for a PR-specific Quality Gate. This branch now compares its own head against its merge base in a private PR project, imports Go, desktop and tool test coverage, and reports new line and branch coverage. The current Sonar analysis must complete before declaring the target met.

The first isolated run failed before analysis because the Go test executable doubled as the fake adapter CLI. Coverage diagnostics appeared in its stderr protocol. Both fixture launchers now write runtime coverage to their own temporary directories. The three affected adapter packages passed locally under instrumentation.

The isolated scan reached the desktop listener integration test and stopped because the Linux runner lacks lsof. The coverage job now extracts the distribution package under the temporary runner directory if needed. Workspace coverage includes the server, runner and shared libraries touched by this rebrand. All 13 workspace builds and 403 policy tests passed locally with the coverage provider.

Linux reached the workspace suites and identified a missing lsof shared library and a timing dependency in the orphan-recovery fixture. The workflow now extracts the distribution dependency set in the temporary tool directory and verifies lsof starts. The test preserves a live Linux Temporal orphan during the simulated crash; recovery still has to identify and stop it. Sonar now reports open new-code findings even on a green gate.

The repository runner inventory showed every runner matching both self-hosted and Linux offline. Same-repository CI now requests the online ci-proxmox-linux pool, with the existing fork selection preserved. The edited workflow passed actionlint.

Sonar at 33b3582 reported 78.2% aggregate, 74.0% lines, 95.5% branch coverage and zero open new-code issues. The gate requires 80% aggregate. Native Go tests now assert operator-facing migration and configuration diagnostics for obsolete variables, invalid ports and missing or malformed key files. The registry now classifies the app test fixtures and Node test files as tests, and includes release tooling as source. Targeted Go race tests passed.

The OSV scanner was killed (exit 137) after reading all eleven manifests on the shared Linux worker. Its two steps now set a 640 MiB Go heap target and two Go processors. Scan paths and policy are unchanged. Actionlint passed. A successful remote security scan is still required.

The scan reported an unresolved LCOV source path for apps/desktop/src/vendor/manifest.ts. The vendor exclusion now matches the ignored downloaded binaries directory specified by .gitignore, so the scanner can measure the tracked vendor implementation and tests.

An isolated run of the pinned OSV scanner completed the pnpm, Swift and proto-tool manifests. The older node and Temporal-spike Go manifests each exceeded 1.2 GiB RSS even with the lower heap target. On the same machine and with the same scanner configuration, #131's patched node manifest passed in 1.1 seconds at about 56 MiB. The full security job also passed on #131. Removed the ineffective heap tuning. Bring in the patched dependency graph in the requested merge order and rerun the complete security gate.

The CI governance check identified all three platform install guides. Added the actual moca artifact filenames from the Electron configuration and the English application name as it appears in Applications, the Start menu and the Linux desktop launcher. Carry these changes onto the cutover install guides after #131 and #136.

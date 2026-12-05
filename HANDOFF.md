# Milestone verification from a fresh Mac

The maintainer authorized this audit on 26 November 2026. The baseline is main at `0c76053`. PR #131 was inspected separately at `9ea26d4`. Future and deferred product tasks keep their release scope.

## Verified and repaired

- The frozen install succeeded with pnpm 12.21.0. Use the official Node 26.13.0 binary selected by .nvmrc. The Homebrew Node on this Mac uses CLDR 49 and fails the DIW-104 fixture, which the pinned runtime generates with CLDR 48.
- Inspected the live Phase 0 design files. DIW-011 has all 624 web frames. DIW-012 had lost links in the desktop planning and Assistant prototypes and the iPhone approval prototype. Restored the existing controls and verified reachability from all 32 named starting points. See [design evidence](docs/design-evidence/DIW-012/README.md#prototype-regression-check-26-november-2026).
- Ran the baseline desktop e2e in a fresh Tart clone on Apple silicon. All 30 tests across four files passed. US-14 workspace creation took 8.1 seconds with the virtual authenticator. The suite is a source build in a VM.
- DIW-960 silent-runner expiry now starts after registration is observed. The race-enabled PostgreSQL test passed eight consecutive iterations.
- DIW-953 breaking-change verification failed from a linked worktree when buf tried to clone its .git file. The comparison now reads main's committed schema tree, and a failed fetch fails the check. Pinned buf lint, compatibility and generated-file checks passed in the linked worktree.
- Corrected stale migration status against the seven merge commits and the open desktop cutover. DIW-887 guest cache keys now include the actual install and preparation scripts. On the unchanged cutover head the old key reused a pre-cutover Mac image and failed with `spawnSync go ENOENT`.

## Cutover evidence required

The [failed CI run](https://github.com/nasraldin/diwan/actions/runs/45696664539) recorded four failing jobs. The Go heartbeat subtest timed out waiting for registration. macOS recorded 27 passing tests and three failures before artifact upload lost DNS. US-14 took 205.6 seconds against a 180-second limit, Usage failed to show its reload error after the service was killed, and the unrelated WebAuthn RP returned TimeoutError when the test expected SecurityError. Linux e2e and the Windows build lost the self-hosted runner connection. Neither job proves a product assertion failed.

The cutover needs a packaged fresh install, first run or reuse of an existing service, and a run kept alive across desktop exit with the API still answering. Relaunch must recover the same run. Inspect the actual distributables for appnode and excluded runtime payloads. Verify first run, usage recovery and WebAuthn on the supported systems. Keep the UI timing requirement and the origin rejection assertion. PR #131's test runner is the TypeScript runner. DIW-976 owns the generated desktop client.

## Earlier build and verification evidence

- The pinned workspace build, lint, typecheck and test pass (53 Turbo tasks). The opt-in Compose stack passed all 12 integration cases including backup, restore and owner setup. The full host check and guest reruns are recorded below.
- The cutover Mac arm64 directory package built at the reviewed head. The deep strict signature check passed. The app contains a native arm64 appnode. Across 5,903 ASAR paths and the loose resources there were no standalone Node, PostgreSQL or Temporal payloads or bundled TypeScript server. The app is ad-hoc signed. Installer distribution, first run from that package, and service survival across desktop quit still need separate evidence.
- Verify large-text layout for DIW-008. The SE width check and ordinary iPhone frame inventory cover different criteria.
- The maintainer selected nasraldin.com as the relying party and authorized the Developer ID identity. Apple subsequently issued the profile. The maintainer subsequently confirmed physical registration and sign-in. Device-local Touch ID does not need the website association file. The Moca Studio rebrand is reserved for a later, separate PR.
- No dated daily-use record exists. The Phase 1 exit requires one week of real use without opening a terminal to check an agent. DIW-112 is still an approved, unimplemented screen. Neither milestone is signed off by this file.

## Results on 26 November

- Linux on ARM64 passed all 30 source desktop tests in four files in the fresh QEMU guest. The official Windows ARM64 ISO passed the pinned SHA-256 check, and fresh Windows installation started.
- With the guest-cache fix applied to PR #131, the macOS source suite passed 29 of 30. US-14 took 21 seconds. The account-lockout test timed out at first-run.e2e.test.ts line 791 while waiting for the next wrong-password or locked response. The separate service test proved health after desktop quit and owner persistence across relaunch. It did not start a run.
- The Go vulnerability check on main's dependency graph reaches [GO-2026-6974](https://pkg.go.dev/vuln/GO-2026-6974) in OpenTelemetry v1.45.0. The published fixed v1.47.0 breaks compilation of Temporal Server v1.32.2, which calls the removed log.KeyValue API. A trial pin of the old log package creates an import cycle. Those experiments were reverted. The check remains a release blocker.
- The private Sonar project accepted the main baseline at 0c76053 with a passing gate. Both projects use PREVIOUS_VERSION and the same language profiles. The dated audit project later passed for 6eb9a38. The current revision still needs a new-code finding and Quality Gate check.

- The Windows installer completed in 561 seconds. The test command returned success but Vitest skipped all 30 tests in four suites. DIW-890 remains in progress. Both Swift packages passed (16 contracts tests and 7 token tests).
- A temporary diagnostic on the cutover source, with the production limiter intact, reproduced the Mac lockout timeout: the UI explicitly reported the per-address limit before the fifth wrong password could reach the account lock. The test's two expected messages excluded that third outcome. This is a different limit from the owner's failed-attempt lock. Prove the account lock in an independent session with sufficient address budget, and verify the network-limit message separately.
- Apple issued a Developer ID profile for the existing Diwan identifier. Its certificate matches this Mac's signing identity and its entitlements permit the passkey keychain group. LocalAuthentication confirms an enrolled Touch ID sensor is available. These checks precede registration and sign-in.
- Sonar accepted the audit analysis at 4d89f72 but reported zero new lines. Its baseline analysis was created after several audit commits. The green result alone cannot prove the gate for this diff.
- Found and removed the checked-in 34,438,242-byte arm64 Go build output from the Git index. Source builds remain in place and the binary is ignored locally.

## Fresh evidence review

DIW-887 copied 256 tracked screenshots into every VM before running the desktop suites. The previous Windows run returned those files despite skipping every test. The VM snapshot now excludes the screenshot output directory, and collection checks the archive and extraction results before reporting success. The regression case “leaves screenshot output for the guest to produce” failed on the original implementation. All 42 e2e tool tests passed after the fix.

## Foundation acceptance review on 26 November

| Task | Fresh result and outstanding evidence |
|---|---|
| DIW-101 | The repository checks reached Go vulnerability analysis. Formatting, governance, diagram parsing, tool tests, Go builds, lint and race tests passed. The vulnerability check stopped the top-level command. The schema checks passed separately. CI on the current revision is outstanding. |
| DIW-102 | All 415 contracts tests passed, including entity, event, code generation and parity checks. The earlier Swift test result is recorded above. |
| DIW-103 | All 249 token tests passed against the committed export. Comparing its 214 variables by collection and name with the live Figma library found 42 missing names and 172 surviving names with different WEB code syntax. For example, white changed from `var(--dw-white)` to `var(--ds-white)`. DIW-919 owns the coordinated prefix change across tokens and callers. |
| DIW-104 | All 11,159 i18n tests passed with the official pinned Node runtime. |
| DIW-105 | The 411 server tests passed, including the migration and event-stream suites. |
| DIW-106 | The same run exercised the owner, device, recovery and session tests. The maintainer confirmed physical authentication under DIW-111. |
| DIW-107 | On Linux the fresh VM test started the control plane without Docker, restarted and shut it down. The prior Mac source result is recorded above. |
| DIW-107b | The signed Foundation app bundle ran twice from a freshly cloned macOS runner VM. Both launches reached API health and both normal quits stopped the app and API. The VM, PATH and first-run limits are recorded below. The cutover package belongs to DIW-975. |
| DIW-108 | All 146 TypeScript runner tests passed. Go package race tests passed in the separate full Go check. |
| DIW-109 | The combined adapters command passed 195 tests across both adapters, with six skips. The contract and fixture results cover normalised events. |
| DIW-110 | Codex shares that result. The opt-in real-provider suite was disabled in this run. |
| DIW-111 | Linux US-14 completed workspace creation in 10.2 seconds with a virtual authenticator. On 26 November the maintainer confirmed that registration and sign-in both succeeded on this signed build on the physical Mac. |
| DIW-112 | The S14 design exists. The workspace API provides list and create. The app still needs its resumable workspace setup checklist. |
| DIW-113 | The Linux VM passed the desktop suite and returned newly produced screenshots. Run control through the new local Go service is a separate cutover criterion. |
| DIW-114 | The Usage view ran in the Linux desktop suite. The API and its Go port retain their separate package evidence. |
| DIW-115 | Earlier opt-in Compose integration exercised all 12 cases. The two Tailscale routes still lack recorded operational evidence. |

Phase 1's one-week daily-use criterion remains open. The [migration plan](docs/superpowers/plans/2026-11-21-go-node-migration.md) governs changes to the server, runner and API during the desktop cutover.

The new fresh Windows ARM64 run executed the two A2 remote-server layouts and the WebAuthn origin test. All three passed. Chromium's virtual authenticator environment keeps the native modal from blocking Electron shutdown while preserving the browser's actual origin checks. The other 27 local setup, control plane and shell cases still skip on Windows. DIW-890 remains in progress. The Linux run passed all 30 tests and returned 256 screenshots generated in that run.

The TypeScript server suite passed all 411 tests and the runner suite passed all 146. The full host verification reached and failed the known-vulnerability check on GO-2026-6974. The separate schema check passed.

The fresh source VM on Apple silicon passed all 30 desktop tests across four suites, including US-14 in 12.1 seconds. The matching Linux run passed 30 of 30 and the Windows scope passed three of 30, with 27 skipped. The signed Diwan.app in the milestone worktree has an embedded provisioning profile and passed deep strict code-signature verification. The maintainer subsequently confirmed physical Touch ID registration and sign-in. The one-week daily-use record remains outstanding.


## DIW-107b signed bundle smoke check

Copied the signed Foundation Diwan.app bundle to a disposable clone of the macOS runner base. The guest verified the bundle with `codesign --verify --deep --strict`. The app ran with only system directories on PATH and an empty app data directory containing the saved “On this Mac” connection choice. The API became healthy, a normal quit stopped both the app and the API, and the second launch and quit repeated those results on the same data directory. The guest was removed after the check. This tested the extracted app bundle. Installer installation, the interactive choice and a stock macOS image without development tools installed are separate checks.

The maintainer requested simulated activity for the week-long check. The isolated Usage API fixture replays seven days of synthetic runner events through the runner channel and PostgreSQL. The run totals 2,800 input tokens, 70 output tokens and $1.75, while the owner's current Dubai day shows 700 input tokens, ten output tokens and $0.25. All seven Usage route tests passed. This exercises historical data and the current-day view. The Phase 1 exit criterion still calls for seven days of actual use.

The opt-in Compose suite passed all 12 integration tests in the fresh verification pass.

All 53 workspace build, lint, typecheck and test tasks passed with the pinned Node runtime after the seven-day fixture landed. Both Swift suites passed again (16 contracts tests and seven token tests). The cutover now has newer commits at c52b158; its earlier VM and package observations above apply to 9ea26d4. Its own checks must establish the newer head.

The repository Sonar server uses Community Build. A clean clone analyzed against the existing dated milestone project found a PATH lookup in the screenshot archiver and missing coverage on the VM and schema checks. The host now uses the system archiver. The schema tests exercise a checkout with no local main reference and a missing remote. They verify the fetched committed schema and the failure when no comparison is possible.

## Dependency decision and review gate

The clean clone of `5add448` passed the [milestone Sonar Quality Gate](https://sonar.nasraldin.com/dashboard?id=SWF-milestone-audit-20261126-dated) against the dated main baseline. New code has 84.5% coverage, 0.0% duplication, zero unresolved issues and zero security hotspots. All ten schema tool tests passed, including the linked-worktree and missing-remote cases.

Keep GO-2026-6974 open for this branch. For development, retain the compiling dependency graph. For a release, require a compatible upstream Temporal or OpenTelemetry maintenance version, a clean build and an unfiltered vulnerability check. The separate [desktop cutover commit](https://github.com/nasraldin/diwan/commit/e06efa359e9bbfcbfd181a452bbdea3365f4d582) introduced its own temporary Temporal source patch. Its checks were queued when inspected. If the team elects to ship a backport, review and verify that change in its owning PR before relying on it here.

## DIW-970 and DIW-973 on the three supported systems

All eight installed-service cases passed on each of macOS, Ubuntu and Windows ARM64. These include a reboot with no client, an upgrade preserving node identity, rollback from a broken build, reinstall with existing data, and purge after a crash. In the first Windows attempt, QEMU and host PostgreSQL both reported a full disk. Running Windows separately on a fresh guest reproduced the health timeout with 12 GiB still free. The in-process Windows HTTP test failed in five seconds without PostgreSQL or Temporal. Both ends of the named pipe now use overlapped I/O so HTTP can read and write concurrently. A second regression case reproduced a pipe retained after an idle listener closed. The listener now releases its pending handle before Close returns.

On Windows 11 ARM64, all six transport tests passed three times with the final implementation, including the pipe access list and immediate reuse. The final build also passed all eight Windows installed-service cases. The Mac transport tests passed under the race detector. The Windows ARM64 package passed Go vet. The production pnpm audit returned zero vulnerabilities, and the four repository Semgrep rules found zero issues across 502 files.

The Sonar analysis for the Windows repair at `cea9841` passed. Across 224 new lines the gate reported 85.7% coverage, 0.0% duplication, zero unresolved new issues and zero new security hotspots. The scanner imported coverage measured on the actual Windows guest. After the fix, the schema check, repository governance, all 89 Mermaid diagrams and Semgrep passed.

The final `pnpm verify` rerun completed all Go race tests, cross-builds and lint, then exited 1 on GO-2026-6974. Go package concurrency was limited to two after the earlier disk exhaustion. The vulnerability check ran without exclusions. The maintainer subsequently requested opening [draft PR #134](https://github.com/nasraldin/diwan/pull/134) with this failure disclosed. A clean verification run remains outstanding.

The previous Sonar job uploaded to the shared project without waiting for a PR-specific Quality Gate. This branch now compares its own head against its merge base in a private PR project, imports Go, desktop and tool test coverage, and reports new line and branch coverage. The current Sonar analysis must complete before declaring the target met.

The first isolated run failed before analysis because the Go test executable doubled as the fake adapter CLI. Coverage diagnostics appeared in its stderr protocol. Both fixture launchers now write runtime coverage to their own temporary directories. The three affected adapter packages passed locally under instrumentation.
The native Windows named-pipe suite now collects its own coverage and exercises simultaneous Close, pending Accept and reopen. Accept discards the connection used to wake a closed pipe. The suite cross-compiled for Windows x64; the native result is pending.

Native Windows coverage caught two failures. Repairing a torn outbox now opens a writable handle that can truncate on Windows and writes a missing delimiter at its known offset. The supervisor loopback tests use the platform's real endpoint format. Both Go package suites passed on macOS. Native confirmation is pending.

The older desktop integration suite verifies the actual listening sockets with lsof. The coverage workflow provides it from the distribution package in the temporary job folder when the runner image lacks it.

The VM image regression exercises cold preparation, cache reuse, rebuilding after an installer change, and omission of stale screenshots from the actual tar stream. A real buf invocation in a linked Git worktree also accepts the committed schema and rejects an incompatible field change. Both suites passed with native Node coverage. The Linux listener probe now verifies lsof and its shared libraries can run. The orphan-recovery fixture retains a live Temporal process through the simulated Linux crash so the test continues to require evidence of reaping.

The repository runner inventory showed every runner matching both self-hosted and Linux offline. Same-repository CI now requests the online ci-proxmox-linux pool, with the existing fork selection preserved. The edited workflow passed actionlint.

The VM evidence test now exercises a complete archive, a guest-side archive failure and a truncated transfer. The collector closes its output stream even when the guest command rejects. Both VM evidence tests passed on the host using disposable directories and real tar archives.

Sonar passed at abc9f42 (81.0% aggregate, 83.2% lines, 64.3% conditions, zero open new-code issues). The protobuf tests now also cover a baseline predating the schema and a missing archive revision. All ten protobuf script tests passed locally against the pinned buf.

Native Windows coverage now includes the existing screenshot and prepared-image archive tests, plus a check that executes the resolved system Git. The three passed locally on macOS. Sonar includes the tracked desktop vendor and release tooling. The Linux security scan exited 137 after indexing the manifests. The OSV steps now use a 640 MiB heap target and two Go processors. Both edited workflows pass actionlint with shellcheck.

An isolated run of the pinned OSV scanner completed the pnpm, Swift and proto-tool manifests. The older node and Temporal-spike Go manifests each exceeded 1.2 GiB RSS even with the lower heap target. On the same machine and with the same scanner configuration, #131's patched node manifest passed in 1.1 seconds at about 56 MiB. The full security job also passed on #131. Removed the ineffective heap tuning. Bring in the patched dependency graph in the requested merge order and rerun the complete security gate.

The schema baseline tests now cover a damaged remote tracking ref: reading its tree must fail visibly rather than skipping the breaking-change check. Both focused tests passed using a temporary Git repository.

Run 46024770990 passed the gate with 88.0% combined coverage, 89.1% lines, and 82.6% branches (19 of 23), with zero open new-code issues. The changed denominator follows adding Windows coverage. Report uncovered conditions per file below the requested 90% target even when the overall gate passes.

On 4484fc8 Sonar reported 88.7% combined, 89.1% lines and 86.4% branches, zero open new-code issues. Its three uncovered conditions were in system Git discovery and the VM snapshot/screenshot tar path. Added filesystem-based executable selection checks and tests for the default and relocated Windows system archive tool as well as Unix. All six focused tests and governance passed.

## Integration after the desktop cutover

PR [#131](https://github.com/nasraldin/diwan/pull/131) merged at 2030bfa. Its [CI run](https://github.com/nasraldin/diwan/actions/runs/47438880937) exercised all 32 desktop cases on each of four platforms. This integration retains its HTTP keep-alive behavior and Windows service lifecycle and adds deterministic pipe release during shutdown. The root dependency graph, native coverage and all-workspace Sonar scope follow the merged base. The earlier skipped Windows cases and dependency failure above describe the November baseline.

The recorded prototype, physical Touch ID and Compose checks stand. DIW-008 large-text review, DIW-919 token reconciliation, DIW-112 workspace controls, both DIW-115 Tailscale access paths and the dated week of real use remain open. The seven-day API fixture proves query behavior only.

On 5 December the maintainer confirmed the real-use trial has not started. The iPhone design file still has a 375 × 667 SE fit-check section. Its SE, Languages & text and Explorations pages have no frames labelled for Dynamic Type or accessibility text sizes. The design evidence still lacks large-text layout checks.

On the integrated branch, the desktop CI selection initially returned zero desktop tests when only the node and audit tooling changed. The desktop test inputs now include the Go node used by Electron, so the same affected-task query selects desktop verification for a pipe implementation change.

The integrated head passed local pnpm verify (53/53) and the native Windows 11 ARM64 service rehearsal (8/8, including machine reboot, rollback and reinstall). CI passed Go, schema and security, then production audit identified GHSA-3924-r96c-gp9w in minimatch 11.0.9. Updated the existing override to the patched 11.0.10. Final checks run on that pin.

On 5 December the maintainer approved delivering the engineering fixes separately from milestone sign-off. The five open items are tracked under the phase overview in docs/15. The verified engineering results are recorded on PR #134.

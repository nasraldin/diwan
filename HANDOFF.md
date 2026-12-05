# DIW-975 desktop cutover · PR #131

## Changes and evidence

- The desktop finds or installs the Go node. The shell suite starts a run, refreshes the harness session, quits Electron and queries the same run afterward. A complete guest run must confirm this behavior.
- The unfiltered node govulncheck reported no vulnerabilities after the in-repository Temporal 1.32.2 compatibility patch and OpenTelemetry 1.47.0 update. Temporal wideevents tests and node Temporal conformance tests passed during patch development. A cold and a repeated patch bootstrap both succeeded.
- The Mac arm64 package passed the pre-signing check for appnode and embedded runtimes. Its resulting ad-hoc signature passed deep, strict verification. Linux and Windows use the same package hook.
- Desktop lint and type checking, 41 guest recipe tests, governance and the full Go API package under the race detector passed locally. The isolated service endpoint regression passed on macOS and cross-compiled for Windows arm64.
- The desktop suite now uses native tool-probe fixtures and process inventory on Windows. Its CI step runs in the logged-on desktop. Guest downloads verify pinned Go archives and the Windows guest prepares the Git executable required for the Temporal patch.

- The full local Go check passed, including race tests and unfiltered govulncheck. Production pnpm audit, OSV dependency and licence scans, gitleaks, actionlint and zizmor passed. OSV included the pinned upstream Temporal module.
- The schema check now compares against an archived copy of main’s schema, including in a linked checkout. Schema lint, breaking-change comparison, generated-file checks and seven schema-tool tests passed.

## Desktop implementation follow-up

- The desktop adopts an existing socket-only node and preserves its data and WebAuthn trust. On Windows the installed helper requests elevation for service changes and gives the initiating user access to the pipe.
- Start a run can enroll this machine using an owner-selected home and the signed-in session. The Go runner stays with the user service on macOS/Linux or a limited interactive scheduled task on Windows.
- A disposable macOS guest returned authenticated passkey options, enrolled the runner, and discovered an agent CLI fixture. A real Git worktree run remained running after the desktop client disconnected, and the API accepted its stop. The desktop build and typecheck passed all 16 tasks. The packaged macOS app initially failed to launch because its runtime transport library was classified as a development dependency. After correcting the manifest and lockfile, the signed app launched, installed a healthy node and exited during a live Git worktree run. The node still reported it running and accepted its stop. Desktop lint, package inspection, deep strict ad-hoc signature verification and node builds for macOS arm64, Linux x64 and Windows x64/arm64 passed. Native Windows prompts, Task Scheduler and DPAPI remain to be exercised.

## CI log fixes on the desktop follow-up

- Fixed the seven reported Go lint findings. The pinned Go linter reports zero issues locally. appnode, service and runner Git tests passed, and a fresh checkout of the node sources prepared the pinned Temporal patch and built appnode.
- The Temporal preparer applies its patch with the shared restricted Git environment. The offline desktop case now stops the isolated service for the entire offline observation and restarts it in a finally block.
- The desktop unit run passed all 420 enabled tests (12 skipped). The Sonar workflow now reports the failed conditions for the exact analysis so the underlying quality gate can be diagnosed.

- The shared Sonar gate measured 0% new coverage and 202 issues across branches. Per maintainer direction the CI workflow now isolates each PR against its merge base with main, uses the same gate and generates Go and desktop coverage reports. Server permissions and the resulting analysis must be verified by CI.

- The macOS guest reproduced an offline banner disappearing on a language change. The renderer now reads the current stream status when Home mounts and listens for subsequent changes. The native test holds a real outage across both languages and themes and verifies recovery. Coverage paths are rooted at the repository. The private Sonar project lookup returned HTTP 403 under the existing CI token.
- The verify job reported three installation and removal guides missing updates. They now describe the first node download and service lifetime. Desktop build, typecheck and lint passed all 25 tasks, and all 420 enabled desktop unit tests passed locally.

## Outstanding

- Obtain the Windows Electron guest result and confirm the GitHub checks on this branch. Windows first install also needs a native check with the desktop user's actual service permissions. Verify the packaged fresh-Mac smoke check.
- The first local workspace run used Homebrew Node with CLDR 49. All 11,159 i18n tests passed on pinned Node 26.13.0. One retry exhausted disk space writing Git and PostgreSQL fixtures. After restoring the frozen install, 52 of 53 workspace tasks passed together. Server tests passed all 411 cases in a separate run. The combined run timed out connecting to PostgreSQL for test migrations. Lower worker counts did not yield a green run. The Windows guest installed Go and Git and built the desktop, but QEMU exhausted disk space saving the image before it could run Electron. Confirm full verification on a host with enough space, CI security, Linux and Windows packages, the SonarQube Quality Gate and review on the PR head. Three Linux runner registrations lost contact during CI run 45778225526. Subsequent jobs queued while the home host was inaccessible.
- DIW-975 stays in review. Remove this file in the final branch commit once CI, Sonar and review are complete.

The Linux Usage test exposed a systemd operand bug. Only enable receives the absolute unit-file path. Start, stop, status, reset-failed and disable use the service name, including for isolated nodes. The Windows build failed writing a source map with a filesystem CRC error.

A real Ubuntu systemd user manager installed the isolated node, stopped it, restarted it to answering health and uninstalled it. A fresh Windows ARM64 guest built all eight desktop dependency tasks and read back the source map that failed with a disk CRC on the CI machine. The macOS run exposed a separate stream-close bug: backend errors were translated into 4401 (session revoked). Only explicit session expiry or revocation now produces 4401, idle lock produces 4423, and backend errors produce 1011 so the desktop can reconnect.

At af1ccc2 all 32 Electron end-to-end tests passed in each of the macOS and Ubuntu ARM64 VMs, including Offline and reconnect, Usage recovery, WebAuthn and controlling a run after Electron quits. Five event-stream unit tests passed, including retry after temporarily unavailable refresh. The PR-specific Sonar project needs access for the CI analysis credential.

Ubuntu Git 2.43.0 aborted during fresh Temporal preparation because resolving the worktree-only attr.tree setting requires repository refs. TestApplyArchivePatchOutsideRepository reproduced the CI crash before the fix and passed on the same Ubuntu Git afterwards. The runner Git package tests also passed on macOS. The earlier local Ubuntu Electron run used a prebuilt appnode and did not exercise this preparation step.

Sonar PR preparation now creates a project only after a 404. A denied lookup stops with the project key and credential guidance. Concurrent creation rechecks the private project before continuing. All six preparation regression tests passed locally. The repository lists SONAR_TOKEN and no repository-level SONAR_PR_TOKEN; the live CI account needs Browse on the private project before analysis can run.

The Windows package passed in CI run 45813947642. The scheduled Electron launcher failed because Windows PowerShell 5.1 raised `NativeCommandError` on pnpm's stderr. In a disposable Windows 11 ARM64 VM, a `pnpm.cmd` fixture that wrote to both streams and returned zero reproduced the failure. The patched launcher captured both streams and returned zero, then reported `Desktop tests failed (23)` and returned a failure when the fixture exited 23. All 68 tooling tests passed. The full Electron suite still needs a result from the amended branch.

The updated `SONAR_TOKEN` passed private-project preparation in SonarQube attempt 3. The scanner then rejected the merge-base timestamp. Preparation now emits the commit's date as `YYYY-MM-DD`. The preparation regression reproduced the rejected timestamp before the fix and passed afterward. The amended branch needs a fresh Quality Gate result.

The SonarQube database and its dedicated PgBouncer pooler both had a one-minute idle-transaction limit. PostgreSQL closed the transaction while the merge-base report was being uploaded. The homelab override gives the `sonarqube` role in its database and its dedicated pooler five minutes and retains the cluster default. Attempt 2 of run 45862312798 uploaded and processed the merge-base report successfully. The baseline API returned HTTP 200 with an empty body, which the workflow tried to parse as JSON. The helper now checks the status of successful POST requests without parsing their bodies. A local regression reproduces the empty baseline response.

Run 45864206728 reused the processed merge-base report and set the PR baseline. Go coverage exposed that re-executed test fixtures lacked `GOCOVERDIR`, which caused warnings on the fixture stderr. The fixtures now write child coverage data into separate temporary directories.

The runner pilot directs only `verify` and `sonarqube` to the four generic `ci-linux-01` through `ci-linux-04` runners on Proxmox VM `ci-linux`. They use separate workspaces and share the prewarmed Go and pnpm caches. The reference Lima run recorded 9m 10s for verify and 4m 45s for SonarQube. Compare job and queue times on the pilot revision. The existing desktop runner assignments stay in use during the pilot.

The native `ci-windows-x64` VM adds an Electron check alongside the Mac jobs. Its runner uses a scheduled task in the signed-in console and preloads Git, Go, and Node.js. The first Proxmox SonarQube attempt found the baseline history lookup only read the latest analysis. It tried to submit the old baseline again, and the server rejected the date. The regression verifies reuse with a later analysis in the project's history, and the workflow now searches the baseline date for the exact revision.

The first Proxmox verify job ran 17m 36s and passed the Go check. On the clean private clone, schema comparison tried to fetch main after checkout credentials were cleared. CI now sets the baseline ref to the exact commit already present in its shallow checkout. The first-use Go and Swift compilation costs are separate from the warm comparison.

On the warm Proxmox rerun, SonarQube reused the saved baseline, collected Go and desktop coverage, and reached the gate in 4m 33s versus 4m 45s on Lima. Both reported 59.7% new-code coverage and 40 new violations. The warm verify attempt cut the Go check from 10m 53s to 5m 17s, then reproduced the uncredentialed schema fetch on the revision before the checkout fix.

The first x64 Windows run reached Electron, but its nested desktop task used a limited token. A native scheduled probe reproduced `appnode install: Access is denied`, and confirmed the runner's own desktop task already has the required token. The x64 job runs Electron directly in that session. ARM64 keeps its SSH-to-desktop launcher, and each architecture has its own failure artifact.

Verify passed on the warm Proxmox runner in 9m 00s, including the schema comparison, versus 9m 10s on Lima. SonarQube reached the same failing Quality Gate in 4m 17s on the next warm run. The workflow uses `SONAR_TOKEN` directly for both main and PR analysis.

The x64 test runner's first direct launch created the Windows service. PostgreSQL `initdb` failed while checking an ancestor of the test folder under the tester's private profile. An isolated installation initialized PostgreSQL under the runner's temp directory, which the x64 job now uses for its test data.

The next x64 run started PostgreSQL and returned HTTP 200 on loopback. Both the desktop's named-pipe HTTP request and `TestTheAPIAnswersOverTheLocalEndpoint` timed out on Windows before the transport fix. Windows pipes now use overlapped I/O. All five local transport tests passed natively on Proxmox x64, including the access-list test, which reads the descriptor through the open pipe handle. The Windows ARM64 test binary cross-compiled successfully. The full Electron suite still needs to finish on the patched revision.

Verify also passed in 7m 52s with a populated Turborepo cache. After seeding the scanner and analyzers on all four containers, the SonarQube rerun reached the Quality Gate in 3m 29s on a seeded runner. The gate reported 59.7% new-code coverage and 40 new violations.

The native Electron suite then reproduced an HTTP keep-alive issue on the pipe. Go's HTTP server treated Windows' wrapped read timeout as a connection error and canceled requests on that connection. The regression returned HTTP 500 on its second request before the fix and passed afterward. All six native transport tests passed, as did an independent Node.js probe with six batches of concurrent GET and POST requests. The full Electron suite needs a result on this revision.

The next Proxmox x64 run passed the 18 tests it executed, including owner and workspace creation in 41.7 seconds. The shell fixture failed before its 14 tests because Git for Windows rejects Node.js's device path as a global config file. A native reproduction failed with the device path and passed with an empty file. The shell suite now supplies an isolated empty config file.

## Warm platform CI and beta releases

- Four persistent Docker workers on Debian 13.8 use versioned local Go, pnpm and Sonar caches. PR #131 Verify improved from 9m10s on Lima to 6m52s on a warm Proxmox run. Sonar improved from 4m45s to 3m29s on its fastest measured warm run.
- Native Ubuntu 26.04.1 LTS and Fedora 45 guests on Proxmox each built an AppImage and passed all 32 Electron tests. Source suite durations were 169s and 180s. Both desktop runner registrations are online.
- Release CI runs the platform checks against the exact main commit. Automatic beta publication follows successful checks. Stable releases are manually promoted. The warm runner runbook records provisioning and checks for each OS.
- Local release, QEMU and Windows launcher tests passed (26), as did workflow lint and governance (30 tests). Release publishing and notarisation depend on configuring the repository's Apple signing credentials.

The first GitHub platform rehearsal built and tested x64 Ubuntu and Fedora in 4m51s and 5m11s. The schema lane passed. The workspace and Go lanes exposed a user-guide governance mismatch and two stale Ubuntu image expectations. The follow-up covers both and makes the Windows desktop job reuse an exact preinstalled pnpm version and a dedicated persistent store. Security and Swift failed fetching external dependencies during the first rehearsal.

The Moca Studio Apple bundle ID is registered, the Developer ID Application certificate imports into macOS Keychain, and the dedicated Developer notarization key authenticated with Apple. GitHub holds the signing material. The Microsoft Store draft reserves Moca Studio. The optional release dispatch builds x64 and ARM64 MSIX for Store certification after its Microsoft-assigned manifest values are configured.

A local macOS ARM64 DMG completed Developer ID signing and notarization. The app mounted from the final disk image had bundle ID `com.nasraldin.mocastudio`. Deep strict signature verification, stapler validation and Gatekeeper assessment all passed. Gatekeeper reported `source=Notarized Developer ID`. The disk image is a local rehearsal build.

The latest platform rehearsal passed all three Verify lanes, security, Swift and both x64 Linux desktop jobs. The Ubuntu ARM64 runner image initially hung at the persisted firmware boot entry. Booting a clone with fresh ARM64 EFI variables reached SSH on Ubuntu 26.04.1 LTS. Runner-image preparation now uses the firmware defaults for that target.

The signed DMG also launched inside the macOS CI guest and started an Electron renderer. The warm Tart runner completed the full macOS desktop E2E job in 7m39s. The replacement macOS 27.2.1 guest is installed and at Setup Assistant, which requires owner input. The older warm guest remains online.

Partner Center assigned the Moca Studio package identity and publisher. All three Store manifest variables are configured in GitHub. Actions run 45893508998 requests both Windows architectures for certification. Publication from main remains gated on adopting the new release workflow and enabling the repository release variable.

The Ubuntu ARM64 desktop job in run 45891474845 passed 30 of 32 tests after disabling LocalSearch. The Usage test timed out waiting for the live no-price state, and the later shell test timed out waiting for the earlier run to stop. Ubuntu and Fedora x64 both passed 32 of 32 on the same revision. The ARM64 checks need a clean rerun with failure diagnostics for the Usage state.

PR #131 Verify passed on commit `e90cf34`. SonarQube analyzed the same commit and evaluated the merge-base report in 3m35s. The Quality Gate remained red with 59.6% new-code coverage and 40 new issues. Windows 11 ARM64 is online on build 26300.9974. The x64 guest moved to 26H2 build 26300.9457. After Windows completed the update, the original interactive runner task started in the desktop session. Its restored label routed a GitHub Actions job to the guest. The x64 guest still needs its newer cumulative update after the queued validation.

The Windows desktop console showed a native folder picker open after the shell test tried to submit Start run in its 1440 × 900 screenshot window. The test now activates the enabled submit button from the keyboard. This needs a native rerun on both Windows guests.

On PR #131 commit `7a1b6d2`, SonarQube processed the report and reported the same failing Quality Gate conditions, 59.6% new-code coverage and 40 new issues. The Ubuntu ARM64 build exited 137 during the parallel server build at 3 GiB. The Ubuntu launcher now allocates 5 GiB within the Mac's available capacity.

The Microsoft Store job succeeded in 8m30s and uploaded both unsigned MSIX packages. The downloaded manifests match the Partner Center package identity and publisher, the `com.nasraldin.mocastudio` application ID, and version `1.0.0.0` for x64 and ARM64. Microsoft certification is still pending.

The macOS PR run passed 31 of 32 tests. The final test found the submit button still disabled when the keyboard helper's default polling budget expired. The helper now waits the same 30 seconds for the enabled button as the former click.

The next rehearsal passed all 32 desktop tests on both 5 GiB Ubuntu ARM64 and the warm macOS guest. End-to-end job times were 8m09s and 5m35s. Both x64 Linux desktop jobs, all Verify lanes, Swift and security passed as well.

The x64 Windows keyboard retry still timed out waiting for the run page. The 1280 × 800 guest display showed the 1440 × 900 fixture window was clipped. The Windows shell fixture now fits the guest work area and the Start a run dialog scrolls in short windows. The tests report the form alert if submission fails.

The live CloudNativePG SonarQube pooler has a 300-second idle transaction timeout. Its owning database manifest on GitLab still had 60 seconds. Branch `codex/sonarqube-pooler-timeout` records the live value. The schema render, migration tests and Kubernetes server dry-run passed.

The Windows run submit failure reproduced before the fix in both the TypeScript contracts and the Go runner wire parser. They rejected drive-rooted paths. The corrected contracts accept Windows drive-rooted and POSIX absolute paths while rejecting relative paths and NUL bytes. All 422 contract tests and the Go runner connection package tests passed. The native Windows suite still needs a result after this fix.

With the path fix, the ARM64 desktop reached the runner and reported that it could not start the run. A native Proxmox Git probe returned exit 128 when the hardened TypeScript runner used Node's Windows device path as `GIT_CONFIG_GLOBAL` and exit 0 with Git's `/dev/null`. The runner now uses Git's spelling for the empty global configuration, disabled hooks and disabled global attributes. All 28 hardened Git tests passed locally.

Windows ARM64 is on 26H2 build 26300.9974. Windows x64 returned online at 26300.9457 after KB5132061 rolled back with `0x800F0922`. Its CBS log reports an Events Installer collision between two registrations for `Microsoft-Windows-LearningMode-NetworkDecision`. The runner label was restored and GitHub dispatched a job.

One Ubuntu ARM64 retry passed 29 of 32 tests. Restarting the runner raced a background outbox deletion and failed with `ENOENT` on `events.jsonl`. A regression reproduced release returning while a removal was outstanding. The runner now drains queued acknowledgements and waits for removals during shutdown. All 16 outbox, connection and reconnect tests passed.

The x64 console showed the runner's command window above Electron and the native folder chooser after keyboard submission. The test now activates the exact enabled Start run button in the renderer and continues to assert its real results and error state. Desktop type checking passed.

The next x64 run submitted the form and reported a runner refusal. A native probe called the production worktree preparer and reproduced the refusal on the exact slash-separated `.git` link Git for Windows wrote. The TypeScript and Go checks now accept that spelling for the recorded path. The native TypeScript worktree probe passed, the native Go regression accepted the correct link and rejected a different repository, and all 28 TypeScript Git tests passed. The latest Windows Electron jobs still need a complete result.

With the worktree fix, the x64 checkout contained the worktree files. The next start failure reproduced in the outbox: Windows returned `EPERM` from directory fsync. The TypeScript runner now follows the Go runner's Windows behavior, including syncing file data. The native outbox probe wrote, closed, reopened and replayed an event. Runner lint and all 11 outbox tests passed locally. Desktop lint and type checking also passed after the test helper formatting fix.

PR #131 commit `fa36df1` passed Verify in 8m57s and passed macOS and Ubuntu ARM64 E2E. SonarQube successfully reached its unchanged Quality Gate in 3m11s. The analysis measured 59.5% new-code coverage and 41 issues.

Windows Update restarted the x64 guest during the same revision's E2E job. Both Windows runners now have automatic update installation enabled and the signed-in restart deferral policy set. Reboots for pending updates go in a drained maintenance window.

Windows ARM64 passed 30 of 32 desktop tests after the outbox fix. Starting a run, pausing and resuming, reconnecting and controlling it after Electron quits all passed. Windows display scaling put the fixture below the 1200px sidebar breakpoint and two screenshot cases could not find their expanded controls. The Windows fixture now retains its wide CSS viewport while fitting the physical work area. The x64 guest automatically rebooted during its prior test and returned on build 26300.10075.

PR #131 run 45917327052 at `c692449` passed Verify, security, Swift, Linux packaging, macOS and Ubuntu ARM64 Electron E2E, and both Windows desktop jobs. Windows x64 and ARM64 each passed all 32 tests. The x64 job took 14m24s including 6m49s of E2E. The ARM64 job took 17m44s including 2m52s of packaging and 6m30s of E2E. SonarQube separately processed the merge-base report but the Quality Gate reported 59.5% new-code coverage and 41 issues.

The final release-branch rehearsal in run 45919281458 passed every platform job, including both Windows suites at 32 of 32, macOS, Ubuntu x64 and ARM64, Fedora x64, Linux packaging, all Verify lanes, Swift and security. Windows x64 took 10m42s and Windows ARM64 took 15m24s. Publication awaits adoption of the release workflow on main. Partner Center's submission overview stalled before package upload, and the macOS 27.2.1 replacement awaits completion of Setup Assistant.

Updated the draft to the current desktop-node base so GitHub can run its own merge-base Sonar analysis. The Windows matrix still runs the native suite directly in the signed-in desktop. The release workflow and publication controls are unchanged by this integration. Recheck the isolated gate and native matrix on this resolved head.

The isolated merge-base scan reached report upload and received HTTP 524. The release CLI regression suite now exercises retrying the same beta, stable release materialization, missing packages and mixed package versions inside a disposable checkout. Both CLI cases passed. The local Node coverage report recorded 64/71 lines of prepare.mjs, 31/34 of notes.mjs and 141/141 of version.mjs.

The Sonar gate on fa12ec7 passed with zero new lines and zero new conditions to cover. The existing wildcard for release output also excluded the release source directory. Narrowed it to the desktop packaging output and classified JavaScript tool tests as tests so the next scan measures the shipped scripts.

The release workflow checks the exact beta SHA's main push Sonar run and its scanner step. Linux first-run E2E now launches the built AppImage on ARM64, Ubuntu x64 and Fedora x64. Both edited workflows passed actionlint. Native CI and the publication-blocking rehearsal still need evidence.

The manifest-preparation regression checks that a missing top-level desktop version leaves the root manifest intact. Three release CLI tests passed. New-code issue diagnostics now also list findings when the gate permits them.

Compared Node's native LCOV with the Git diff from the desktop base, including all changed production scripts under scripts/e2e and scripts/release. The suites covered 83 of 90 changed executable lines (92.2%) and all 19 reported changed branches. This is a separate measurement from Sonar's date-based new-code metric.
The PR head is `a2b8c1e`. Sonar reported 57.6% new-code coverage against an 80% minimum. GitHub Verify passed on this head. The local working copy passed the full pinned-runtime `pnpm verify` with VITEST_MAX_WORKERS=2 and TURBO_CONCURRENCY=2 (53 successful Turbo tasks); the local run included the draft node-key change.

The owner approved refusing startup and preserving both credentials when the macOS Keychain and legacy file differ. A legacy-only installation also stops so it cannot silently generate a replacement. Equal valid keys permit startup. Read failures return a recovery-guide reference without exposing backend diagnostics. The store matrix and failure tests use disposable stores, and the nodekey race suite and targeted Go lint passed. The operator runbook is in docs/platform/node-key-recovery.md. The PR-wide 80% new-code coverage gate remains open.

The Sonar run on b356103 reported 58.3% new-code coverage. The desktop package tests now inspect real ASAR archives and loose resources on all three platform layouts. Node lifecycle tests cover concurrent starts, subscription cleanup, adoption and incompatible configurations. These 16 desktop tests and type checking passed. A new Go HTTP regression passed under the race detector after correcting global event pagination to honour the existing 1–500 limit and reject negative cursors. Sonar now prints new line and condition coverage separately when the server provides those metrics.

At 2b46735 Sonar measured 61.8% new coverage, 62.0% lines and 59.6% conditions. The HTTP adapters now share sign-in and refusal encoding. The real rate-limiter regression passed under the race detector along with the desktop first-run and backend failure tests. Temporal preparation now has cold-install, concurrency and retry tests and a dedicated Go coverage profile. Native Windows coverage is collected for platform-specific files. Two failures found by the equivalent Windows job on #134 were corrected here as well.

The desktop socket transport now handles empty HTTP responses and accepts a Fetch Request with its own method and body. A mutation regression verifies the request path, body, origin removal, HTTP 204, and cancellation before dialing. The three socket tests, targeted ESLint and desktop typecheck passed locally.

Authenticated requests to an unconfigured optional service previously returned HTTP 200 with an empty body on most routes. They now return the documented not-found problem, including for individual runs and run commands. The table-driven HTTP test covering thirteen routes passed under the race detector.

On d5918ed the native Windows coverage job passed and the Sonar gate reported 62.8% aggregate, 63.2% lines, 59.3% conditions. A storage-outage regression now verifies seven desktop endpoints return the public internal-error problem while session authentication remains available. The Unix CLI attach test uses an isolated installation and checks stale addresses, idempotent reattachment and retention of the enrolled home. Both passed under the race detector. Sonar diagnostics now also list open new-code issues on green gates.

Added a Linux serve-command test that uses an isolated real PostgreSQL instance and checks migrated health over the node socket, and a Windows DPAPI store test using a disposable value. Both target-platform test binaries cross-compiled. The desktop registration tests passed locally for stdin transport, root selection and sanitized process failures. Adoption rollback restored the original configuration and running/stopped state in the local supervisor race test. Targeted Go lint passed after factoring the setup.

The repository runner inventory showed every runner matching both self-hosted and Linux offline. Same-repository CI now requests the online ci-proxmox-linux pool, with the existing fork selection preserved. The edited workflow passed actionlint.

Sonar on 8be4420 reported zero open new-code issues and 68.3% aggregate coverage (68.9% lines, 63.0% conditions). The API uses the same error path for protobuf service results and the standard JSON raw-message encoder for event streams. Storage outage, event stream and desktop first-run tests passed under the race detector. Thirteen socket, Windows helper and package tests passed, including extended frames, server close codes, a refused upgrade and the package lint correction. Desktop typechecking passed.

Native x64 CI built the AppImage on both Ubuntu and Fedora, but the first-run suite could not launch it because both existing guests lack libfuse.so.2. The cloud-init recipes now install FUSE 2 and the runbook covers existing hosts. Both actual guest images need the runtime installed by their administrator and fresh packaged E2E evidence.

Desktop run creation now uses the same 1 MiB request limit as the other desktop JSON endpoints and rejects trailing data. Regressions for both routes, offline runner startup and CLI configuration failures passed locally under the race detector.

At 56c6d49 Sonar found zero open new-code issues and measured 70.0% overall, 70.0% lines and 70.6% conditions. The macOS and Linux desktop E2E jobs passed. Local pnpm verify completed with 53 successful workspace tasks. Linux CI found excessive complexity in the Linux-only bring-up test. The separated setup, readiness and shutdown checks passed lint with GOOS=linux. The desktop now validates CLI status shapes before accepting a socket or origin. Fourteen local-node tests, lint and desktop typecheck passed. Sonar now collects each workspace's test coverage and classifies dedicated test fixtures separately.

Sonar run 46021107141 failed to submit the 8.2 MB baseline report to /api/ce/submit. The scanner hit its 60-second socket timeout before the head could be analysed. Both scanner calls now allow 180 seconds for the socket and response. The quality gate and its thresholds are unchanged.

The ARM64 CI AppImage failed before launch on libz.so, while x64 failed on libfuse.so.2. Both originate in electron-builder's default legacy launcher. Switched to the pinned builder's static toolset 1.0.3, verified the bundle against its built-in SHA-256, and inspected the ARM64 and x64 runtimes as static PIE ELF files. Removed the extra FUSE 2 packages from the guest recipes and corrected the install guide. No existing VM package installation is required to test this change.

The runner enrollment regressions cover an already enrolled home belonging to a different node, a read failure on stdin, invalid enrollment input and preserving an unenrolled home. The watcher regression verifies cancellation while waiting for a registered runner whose URL belongs to a different node. Both passed under the race detector and targeted Go lint passed.

A runner CLI lifecycle test now enrolls a disposable file-backed home against a loopback fixture, starts its daemon, verifies the expected channel request and cleanly cancels. It passed under the race detector. Native Windows coverage now includes the CLI and its standard-user registration preflight. The Windows test binary cross-compiled. Cross-platform Go lint also identified G204 at the existing Windows scheduler launch: the executable is resolved from windows.GetSystemDirectory and the script is fixed. That diagnostic remains open, without a suppression. Fixed the Sonar vendor exclusion to include the tracked desktop vendor source named in the last LCOV import warning.

Native Node tests check resolution of the Go build tool through absent entries, directories and a usable executable, plus the macOS ARM64, Linux ARM64 and Linux x64 guest recipes. The four tests passed, including bash syntax checks for the POSIX warm-cache and desktop test scripts.

The renderer now keeps the Offline state and its live subscription when the initial streamStatus IPC call rejects. Four subscription tests cover late, superseded, rejected and unmounted replies. The tests, ESLint and desktop typecheck passed locally.

The socket Fetch test now verifies a HEAD response has metadata and no body, then aborts a request after the server receives it and observes the peer disconnect. All six socket tests, desktop typecheck, formatting and ESLint passed.

Run 46020452909 passed Windows tests and collected Go and all workspace coverage, then timed out submitting the report. It produced no new coverage measurement. Scanner uploads now have a 180-second budget for socket inactivity and server response. #136 independently reproduced the same 60-second timeout. Actionlint passed.

The Linux workers share a 10 GiB guest. In run 46023860351 the JS analyzer lost its bridge after reporting an 8 GiB heap, and a concurrent verify job lost govulncheck to a kill signal. Bound the scanner JS and JVM heaps on both baseline and head analyses and the Go runtime in verify. Coverage scope and gate criteria are unchanged. Confirm on CI.

The runner channel inventory regressions cover missing lists, invalid items following a valid item, and preservation of adapter identity and version. Its focused wire decoder tests passed with 100% Go statement coverage for wire_tools.go.

The static AppImage started successfully on Ubuntu and Fedora x64. Both logs reported app ready, packaged=true, and a renderer endpoint. Playwright's Electron launcher then waited for the main-process inspector which is disabled by the release fuses. The native package smoke test now drives onboarding over the loopback renderer endpoint. The full first-run suite uses development Electron for its main-process hooks. Desktop lint and typecheck passed. Verify the package test on each Linux image.

The full runner/channel suite passed with both runner inventory decoders at 100% Go statement coverage. The packaged output check now exercises a directory incorrectly installed as the node executable and uses the normalized POSIX basename for archive and native paths. Seven package checks passed locally.

The complete local verification on d03badc passed the Go, governance and schema checks. Desktop lint flagged the new test's shorthand callback. With an explicit block, the desktop lint, typecheck and tests passed (11/11 tasks). On 5105605 the limited scanner heaps allowed the full report to be generated; its 8.1 MB upload received HTTP 524 from the configured server.

On 94a6630 both x64 Linux jobs passed all five desktop E2E suites, including the packaged renderer onboarding check (Ubuntu 3.4 seconds, Fedora 2.8 seconds). The macOS suite also passed. Check ARM64, Windows, Sonar and the required repeat rehearsals.

Windows x64 on #136 reached checkpoint resume and timed out in the short URL polling assertion. The two resume scenarios now wait up to the suite's existing 30-second navigation budget for a different run detail URL. Desktop lint and typecheck passed. Verify on Windows that the run actually resumes; the following event and stop assertions are retained.

ARM64 Linux passed all five E2E suites including packaged onboarding on 94a6630. Sonar passed with zero new-code issues and zero measurable new conditions at this stacked base. Windows x64 reached checkpoint resume and failed its navigation assertion. Validate the updated test in the Windows desktop before merge.

Sonar published c21e3c2 with 78.0% combined, 78.0% line and 78.1% branch coverage (265 conditions), with zero open new-code issues. The 80% combined gate still failed. New Windows tests cover known installation folders, a missing isolated service, validation of the user identity, reinstall preserving the named pipe and relying party, and a read-only scheduled-task preflight across different runner homes. Both Windows test binaries cross-compiled and Windows-targeted service lint reported zero issues. Native execution is required.

A real Unix-socket HTTP response with two Set-Cookie fields exposed an adapter bug: it joined both values into one cookie. Appending separate field values preserves fetch header semantics. All six socket tests passed after reproducing the failure, and desktop lint and typecheck passed.

The updated checkpoint navigation passed in the Windows x64 desktop E2E suite on #136. The ARM64 Linux suite instead exposed a language-switch race: the document direction and focus changed before React committed the two roving tab stops. The test now waits for the exact pair of tabindex values before using the next key. Desktop lint and typecheck passed.

The Windows Go suite at b041668 passed natively. The PR report now lists uncovered conditions by file whenever branch coverage is below 90%, even if combined coverage clears the gate. This matches the diagnostic already exercised by #134.

On 46fb84b, macOS, Ubuntu x64, Fedora x64 and Windows x64 desktop E2E passed. ARM64 Linux exposed an asynchronous roving-tab-stop assertion on the sign-in language switch. Integrated the fix from the desktop base; verify again on ARM64.

Local pnpm verify passed on 2080455 (53/53 workspace tasks). On the shared CI host Temporal lost its history shard while restarting during race conformance, and the client wait reached its deadline. The memory and CPU limits intended for govulncheck had applied to the entire verify job. Scope those limits to govulncheck and bound simultaneous Go package builds/tests independently. All ten Go check-script tests passed with the CI environment; the full Temporal conformance suite passed locally under the race detector with the revised package limit. Check native CI before merge.

Sonar measured 79.9% combined, 80.1% lines and 78.5% branches on 2080455, with zero open new-code issues. A regression demonstrated that stopping and restarting the stream on the same URL allowed a delayed cursor load to reopen an obsolete connection. Restart now cancels the previous cursor probe and discards late token, transport and cursor results. Eight event-stream tests, 18 local-node tests, the Go tool lookup tests, desktop lint and typecheck passed. All 89 architecture diagrams parsed.

A regression reproduced the desktop reporting the local owner after a remote server was selected while the local socket was still available. Owner-status requests now follow the active connection. The test covers local, remote and reset states. All six connection tests, desktop lint and typecheck passed.

The local WebSocket uses its one lifetime-bound socket and masks each client frame. The regression sends a valid extended-length message in separate stream writes, then a close without a status. It verifies exactly one complete message and the expected close event. All seven local transport tests, desktop lint and typecheck passed.

Both consecutive full platform CI runs on cd8c1cf passed on all platforms, including fresh package launches and Windows checkpoint resume. The integrated head now includes the desktop owner-status and event-stream fixes.

## Integration with main on 5 December

Reconciled the warm-runner and release changes with main at `c378700`, including the merged desktop cutover, Windows listener fixes and dependency updates. The schema verification lane now installs the API client's pinned protoc-gen-es before comparing generated clients. All 65 release and VM tooling tests passed locally. The prior packaged rehearsals are linked on PR #136. The post-reboot runner and cache evidence remains open. No release was dispatched.

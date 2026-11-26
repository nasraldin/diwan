# HANDOFF — DIW-975 (PR #131)

## Done

- Desktop uses `appnode` on the local socket; embedded control plane removed.
- LocalNode status poll / install keep-going; e2e stop between suites; argon2 90 s; lockout e2e.
- Sign-in (U9): password actions render while UVPA is still probing when `passkeyHere` is false
  (macOS e2e hung on Password after deleting `session.bin` because actions stayed null).
- Outbox `Close` tolerates a concurrent `Remove` that deletes the run folder before the closed
  marker rename (verify flake: `renameat closed.*.tmp closed: no such file or directory`).

## Next

- Green CI on #131 → remove this file → squash-merge.
- Close Renovate #95/#96 as superseded.
- Verify `main` CI green.

## Open

- None for the known CI failures above; waiting on the next push.

## CI follow-up, 26 November

- The silent-runner test now completes registration before advancing the heartbeat sweep. Five repetitions passed under the Go race detector.
- Prepared guest images now include their tool installation and cache preparation commands in the cache key. All 41 VM recipe tests passed.
- The Usage error test holds its isolated service offline until the screenshot is complete. The WebAuthn test rejects the unrelated domain with its DNS lookup isolated. The password lockout case uses a separate installation from the recovery-code and passkey sign-ins.
- A desktop shell case starts a run, quits Electron, checks the same run over HTTP and asks the runner to stop it. Full VM evidence remains outstanding. First run took 32.9 seconds on the local fresh Mac guest before the host reached its disk-space limit and the VM was stopped.
- Desktop build, lint and typecheck passed. The full local verification also exposed a timeout in the Claude Code adapter's test harness during concurrent VM and Go testing. Windows e2e, package contents, branch Quality Gate and review remain outstanding.
- Restored the Go vulnerability gate and the OSV exceptions to main's scope. PR #93 records only the time-limited OSV exception for GHSA-q7gw-24fr-5p69. A passing scanner upload or a job using the broader branch exceptions is insufficient evidence.
- The desktop manifest and frozen lockfile now drop the embedded server and database dependencies. The TypeScript runner is test-only. The ad-hoc Mac arm64 package built and passed deep strict signature verification. Its 1,164 archive entries (1,086 files) and 60 loose resource entries contained no standalone Node.js, PostgreSQL or Temporal executable or embedded server package. The loose appnode is a native arm64 executable.
- The fresh-Mac check used to require the removed payloads and an empty process table after quit. It now checks the packaged node, its identity and database health across both normal and forced desktop exits. ShellCheck and bash syntax passed; running that script requires a clean guest and choosing On this Mac on first launch.
- A direct unfiltered govulncheck on this branch reports GO-2026-6974 in the OpenTelemetry SDK and trace packages at 1.45.0. Temporal 1.32.2 is the latest stable release at the time of the check. Dependency disposition is outstanding.
- The Sonar workflow now waits for the server's Quality Gate result. The earlier upload on 05bfb52 succeeded, but the public API returned HTTP 403. The configured local endpoint did not resolve.
- Three independent Linux runner registrations lost contact during the follow-up CI run (verify, Linux desktop package and Linux desktop e2e). All Linux registrations were offline on the next inventory. Their check annotations report runner loss. No final test report was returned.
- With maintainer approval, the Temporal compatibility patch is tracked inside Diwan. No public fork was created. OpenTelemetry is now 1.47.0 in both the node and spike. The unfiltered node govulncheck reported no vulnerabilities; the earlier OSV exception was removed. Temporal's wideevents tests and the node's Temporal package under the race detector passed during patch development.
- A clean bootstrap and a second invocation both succeeded. Desktop and release packaging, the two VM builders, guest cache preparation, Compose and the Go verification script prepare the patched module. Standalone Go contributors run the one-time command described in the README.

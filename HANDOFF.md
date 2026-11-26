# DIW-975 desktop cutover · PR #131

## Changes and evidence

- The desktop finds or installs the Go node. The shell suite starts a run, quits Electron, refreshes the harness session before quit and queries the same run afterward. A complete guest run must confirm this behavior.
- The unfiltered node govulncheck reported no vulnerabilities after the in-repository Temporal 1.32.2 compatibility patch and OpenTelemetry 1.47.0 update. Temporal wideevents tests and node Temporal conformance tests passed during patch development. A cold and a repeated patch bootstrap both succeeded.
- The Mac arm64 package passed the pre-signing check for appnode and embedded runtimes. Its resulting ad-hoc signature passed deep, strict verification. Linux and Windows use the same package hook.
- Desktop lint and type checking, 41 guest recipe tests, governance and the full Go API package under the race detector passed locally. The isolated service endpoint regression passed on macOS and cross-compiled for Windows arm64.
- The desktop suite now uses native tool-probe fixtures and process inventory on Windows. Its CI step runs in the logged-on desktop. Guest downloads verify pinned Go archives and the Windows guest prepares the Git executable required for the Temporal patch.

## Outstanding

- Obtain passing macOS, Linux and Windows guest results on this branch. Verify first run, WebAuthn, lockout, and a live run remaining accessible after Electron exits. Windows first install also needs a native check with the desktop user's actual service permissions. Verify the packaged fresh-Mac smoke check.
- Confirm the full repository verification, security, Linux and Windows packages, the SonarQube Quality Gate and review on the PR head. Three Linux runner registrations lost contact during CI run 45778225526. Subsequent jobs queued while the home host was inaccessible.
- DIW-975 stays in review. Remove this file in the final branch commit once CI, Sonar and review are complete.

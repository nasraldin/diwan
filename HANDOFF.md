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

## Before review

A clean aggregate verification, desktop VM run, CI and SonarQube evidence are pending.
Any signed release profile must match the new identifier and its configured passkey domain.
The current hosted repository and tracker URLs still identify the existing records.

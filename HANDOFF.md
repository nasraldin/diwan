# Moca Studio rebrand

Base: `origin/main` at `0c76053`. Branch: `codex/moca-studio`.

The desktop package uses **Moca Studio** and `com.nasraldin.mocastudio`. Electron's renderer
shows **Moca Studio** in English and **موكا استوديو** in Arabic. The application and installer
names are separate configuration values, so the installer slug stays `moca`. This branch also
updates the node, runner, deployment, tokens, API descriptions, wordmarks, and documentation.
The current setup and compatibility details are in
[the rebrand notes](docs/engineering/moca-studio-rebrand.md).

## Verification

- The arm64 macOS app packaged successfully, its code signature verified, and its bundle plist
  reports the exact new name and identifier.
- The live Electron smoke check confirmed the branded title and first-run UI in both reading
  directions. The A1 welcome E2E test passed and regenerated English and Arabic screenshots.
  The user guide welcome images were copied from those screenshots.
- TypeScript build, lint and type-check passed. The focused desktop suite passed 123 tests,
  the catalog suite passed 11,161, and the server configuration and TOTP suites passed 48.
- Governance, Mermaid parsing, tool tests, Compose configuration validation and shell syntax
  passed. Protocol Buffers generation and its breaking-change and generated-code checks passed
  in a conventional local checkout after clearing the inherited Git config count for the
  local Buf clone.
- The default E2E VM did not boot within its configured timeout. The Compose integration
  run stopped at the Docker image's `go mod download` step. The branch has not been evaluated
  by CI or SonarQube.

## Before review

Run the complete verification and desktop and Compose integration suites on the repository's
runners. Any signed release profile must match the new identifier and its configured passkey
domain. The current hosted repository and tracker URLs still identify the existing records.

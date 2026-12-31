# 16 · Conventions

## 1. Documentation
- Docs are the source of truth. A change that alters behaviour updates the relevant doc **in the same PR**.
- New concept → add to the [glossary](glossary.md) first (EN + AR + code identifier).
- Architectural choices → new ADR in `docs/adr/` (never edit an accepted ADR; supersede it).
- Screen changes → update the spec in `docs/screens/`.

## 2. Git
- Trunk: `main`; merges via PR only. This is a working rule, not an enforced one: branch protection is unavailable on the repository's current GitHub plan, so nothing technically blocks a direct push or a merge with failing checks ([agent governance §3](engineering/agent-governance.md#3-enforced-and-advisory-controls); DIW-748).
- One feature per pull request ([engineering standards §6](engineering/engineering-standards.md#6-one-feature-per-pull-request)).
- Branches: `diwan/<KEY>-<short-slug>` for task work by agents (e.g. `diwan/DIW-109-claude-adapter`), `<type>/<slug>` for human work and for unplanned maintenance or security fixes that have no task key (e.g. `fix/minimatch-ghsa-g3hv`). Those PRs are titled `<type>: <title>` and link the advisory or issue instead of a task key.
- Commits: Conventional Commits — `feat(runner): …`, `fix(server): …`, `docs: …`, `chore: …`. Reference the task key in the body.
- Every commit is signed off under the [Developer Certificate of Origin](https://developercertificate.org) (`git commit -s` adds `Signed-off-by:`). CI checks the final Git trailer block, so a sign-off quoted in a commit body does not count. There is no CLA. The sign-off belongs to the person who submits the change, even when an agent wrote it ([CONTRIBUTING.md](../CONTRIBUTING.md#developer-certificate-of-origin-dco)).
- PR title: a Conventional Commit, `<type>(<KEY>): <title>` (for example `feat(DIW-111): desktop first run`). The squash merge takes it as the commit title, and a `feat`, `fix` or `perf` title, or one with `!`, determines the next manual stable release version (DIW-927). The description follows the [pull request template](../.github/pull_request_template.md) and includes an acceptance-criteria checklist with evidence.
- Changelog: a pull request that changes what people using the app get adds its lines to [`CHANGELOG.md`](../CHANGELOG.md) under `## Unreleased` (Added, Changed, Deprecated, Removed, Fixed or Security), written for them ([docs/19](19-voice-and-copy.md)), each ending with the pull request's link. A `feat`, `fix` or `perf` pull request without one says why in its description: `Changelog: not needed — <reason>`. `pnpm check:governance` checks both on every pull request. Editing the title or description does not re-run CI: push again, or re-run the `verify` job.
- Every agent branch carries an up-to-date `HANDOFF.md`. When the PR is otherwise ready to merge, the agent removes it in a final commit and pushes, so it never reaches `main`.
- Design work (Figma screens, design system, iOS design) keeps its status in [`docs/design/HANDOFF.md`](design/HANDOFF.md). That file is permanent on `main`, is updated by every design PR, and is never removed on merge.

## 3. Code
- TypeScript strict mode; no `any` in exported APIs.
- Validate service messages from Protobuf. Use Zod only at consumed TypeScript boundaries. Apply [ADR-0062](adr/0062-clean-cutover.md) before prior implementation plans.
- No business logic in clients; clients render server state and call API actions.
- Keep policy and dispatcher decisions pure. Journal effects through the workflow boundary and test crash recovery independently of the engine.
- Every adapter implements the `AgentAdapter` interface and passes the contract test suite.
- Emit structured diagnostics with correlation IDs. Never log secrets or authorization material.
- **Go maintenance.** Use the pinned Go module for existing live roles only. Keep dependencies unpatched and run the race suite. New core behavior belongs in Rust.
- **The database (`node/internal/store`; DIW-955).** A schema change is a new file `NNNN_name.sql` in `node/internal/store/migrations`, the next number; a shipped migration is never edited (its checksum is recorded, and an edited one stops the node). Tests that need PostgreSQL use `node/internal/store/pgtest`, which downloads PostgreSQL 18 once into the user's cache folder and fails, never skips, when it cannot. docs/architecture/data.md names the latest migration (the governance check).
- **The schema.** Validate each external field and method in `proto/`. Regenerate clients with `pnpm proto` and verify them with `pnpm check:proto`. Test rejection of obsolete peers.

## 4. UI & i18n
- Reuse semantic components and tokens under the [workspace style contract](diwan/workspaces.md). Existing packages remain the beta renderer baseline.
- No hard-coded user-facing strings; keys in `packages/i18n` (`src/locales/en.json`, `src/locales/ar.json`, [13 §4](13-tech-stack.md)). A new string goes in both files in the same commit.
- Write every string by the rules in [19 · Voice & UI copy](19-voice-and-copy.md): natural English (British spelling), and natural Modern Standard Arabic (no dialect, no word-for-word translation).
- CSS logical properties only (`margin-inline-start`, never `margin-left`).
- Wrap code, keys, paths, costs in bidi isolation (`<bdi dir="ltr">`). Inside Arabic catalog messages, use U+2066 … U+2069 instead ([13 §4](13-tech-stack.md)).
- Western digits; dates/times formatted with `Intl` per locale, using `intlLocale(locale)` from `@diwan/i18n` (`en-GB`, `ar-u-nu-latn`).
- Every screen has Playwright snapshots for EN-LTR and AR-RTL, light and dark.

## 5. Testing
- Unit: Vitest next to the code; Go: `_test.go` files next to the code, run with the race detector.
- Contract: adapters (fake CLI transcripts), API (OpenAPI conformance).
- Workflow tests cover timer advancement, replay, retries and uncertain outcomes for each adapter.
- E2E: Playwright on desktop/web; XCUITest smoke on iOS.

## 6. Naming
- Entity and field names exactly as in [04](04-domain-model.md).
- Action ids exactly as in [07 §4](07-settings-and-policies.md).
- Event ids exactly as in [08 §3](08-notifications.md).
- Go programs are named by role, never after the product or `node` (which is Node.js's command): the node's program is `node/cmd/appnode`. The command people type comes from the brand configuration when it is packaged ([ADR-0022](adr/0022-product-name-in-one-place.md)).

Workspace packages use `@diwan/*`, design tokens use `--ds-*`, and application environment variables use `APP_*`. Read localized product names, the desktop application ID and the installer slug from [the brand configuration](../config/brand.json). Catalog strings interpolate `{brand}`. [ADR-0022](adr/0022-product-name-in-one-place.md) describes the wider naming proposal.

## 7. Licence
- Diwan is licensed under [Apache-2.0](../LICENSE); see [NOTICE](../NOTICE). Every `package.json` declares `"license": "Apache-2.0"`, `"author": "Nasr Aldin <ns@nasraldin.com> (https://nasraldin.com)"`, and `"private": true` (which only stops the packages being published to npm).
- Contributions are accepted under Apache-2.0 (section 5 of the licence). Everything in this Community repository remains Apache-2.0. Enterprise implementation lives in a separate commercially licensed repository. Community must build independently and retain the complete engineering capabilities in [23](23-editions-and-commercial-boundary.md); use the public extension boundary in [24](24-extensions-and-distributions.md).
- Code copied from elsewhere keeps its licence and attribution; check it is compatible with Apache-2.0 before you add it, and say where it came from in the PR.

## 8. CI
- A job that runs on one particular OS, and may later run on others too, is named `<area> <check> (<os>)` with the same id in kebab-case: the area is the app or package it checks (`desktop`, `ios`, `android`, `web`, `tokens`, …), the check is what runs (`e2e`, `swift`, …), the os is the runner's (`linux`, `macos`, `windows`). For example `desktop e2e (macos)` / `desktop-e2e-macos` and `tokens swift (macos)`; the same check on another OS adds a job with only the os changed (`desktop e2e (windows)`). The repository-wide jobs keep their plain names: `changes`, `verify`, `security`, `swift client`, `sonarqube`, and CodeQL's `analyze` and Scorecard's `analysis`.
- All jobs use standard GitHub-hosted runners. Linux uses Ubuntu 26.04 x64 and ARM64, macOS uses Apple silicon, and Windows uses Windows Server x64 and Windows 11 ARM64. Jobs install missing toolchains from the repository pins.
- `.github/workflows/ci.yml` runs on every pull request. The release workflow calls the same CI jobs on each push to `main`. A pull request runs the checks its change can affect. Main runs the full workspace checks.
- The `changes` job compares the pull request's merge commit with its first parent (the base it merges into), using `.github/scripts/ci-changes.sh` (NUL-separated paths, so no file name is misread; tested by `ci-changes.test.sh` in the same job). It decides two things:
  - **verify** requires its workspace, Go and schema jobs to pass. They run in parallel on separate Ubuntu runners. The [quality policy](engineering/quality.md) requires zero ESLint warnings and clean module manifests. Together they run `pnpm check:quality`, `pnpm format:check`, `pnpm check:governance`, `pnpm check:mermaid` (parse every fenced Mermaid diagram with pinned `mermaid@12.3.0`, DIW-754), `pnpm test:tools` (the tools' own tests, including the Go check's fixtures), `pnpm check:go` (Go from `.go-version` by `actions/setup-go`; the Go node built for macOS, Linux and Windows on x64 and arm64, golangci-lint, tests with the race detector and govulncheck; DIW-952), `pnpm check:proto` (buf lint, buf breaking against main, and every file generated from `proto/` current; DIW-953) and `pnpm audit --prod` (a known vulnerability in a production dependency fails the job) (agent instructions, model policy, Markdown links, Mermaid diagrams, the plan graph, task traceability and a credential scan: [agent governance §8](engineering/agent-governance.md#8-automated-checks)), then `turbo run build lint typecheck test --affected`: only the Turborepo tasks whose `inputs` the change touches, and the tasks they depend on. A docs-only change selects no Turborepo task, but the governance and Mermaid checks still read it.
  - Changes to `config/brand.json` run desktop builds and end-to-end tests. Changes to `packages/api-client/testdata/proto-parity.json` run the Go schema tests as well as the TypeScript consumers.
  - **swift client** runs only when `packages/contracts/**` changes.
  - **desktop build (linux)** packages the desktop app for Linux (AppImage and `.deb`, x64 and arm64) on the Linux runners when the change reaches `@diwan/desktop`, and always on `main`.
  - **desktop build (windows)** packages NSIS installers for x64 and arm64 on Windows 11 ARM64.
  - Desktop build jobs on same-repository pull requests upload test packages under `pr-test-<PR number>-desktop-<os>-attempt-<run attempt>` for seven days. Download them from the workflow run. For Linux, unpack the downloaded ZIP, then run `tar -xf diwan-appimages.tar` to extract the executable AppImages. The `.deb` packages are directly inside the ZIP.
  - **desktop e2e (windows x64)** runs on Windows Server. Main and rehearsals also test Windows 11 ARM64.
  - **desktop e2e (macos)** runs when the change reaches `@diwan/desktop`'s tests by the same `--affected` selection, and always on `main`.
  - **desktop e2e (linux)** uses Xvfb and an unlocked, temporary GNOME keyring on Ubuntu x64. Main and rehearsals also test Ubuntu ARM64.
- The **security** job always runs (configs and pins in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml); CLIs downloaded from GitHub releases with SHA-256 checks; token stays `contents: read`):
  - pinned `gitleaks` history scan ([`.gitleaks.toml`](../.gitleaks.toml)) — DIW-745;
  - pinned `osv-scanner` lockfile scan ([`osv-scanner.toml`](../osv-scanner.toml) via `--config`, so Swift `Package.resolved` is covered) and a licence allowlist ([`config/license-allowlist.txt`](../config/license-allowlist.txt));
  - `actionlint` on `.github/workflows/**`;
  - `zizmor --offline` on workflows ([`.github/zizmor.yml`](../.github/zizmor.yml));
  - `shellcheck -S warning` on every `*.sh` outside `node_modules` / vendored trees;
  - `hadolint` on `deploy/server/Dockerfile` ([`.hadolint.yaml`](../.hadolint.yaml));
  - Developer Certificate of Origin: every non-merge commit introduced by the pull request or push must carry `Signed-off-by:` ([`.github/scripts/check-dco.sh`](../.github/scripts/check-dco.sh));
  - Diwan-specific Semgrep rules ([`config/semgrep/project.yml`](../config/semgrep/project.yml)) — HardenedGit misuse and logging secret-like fields (`pnpm check:semgrep`).
- the `codeql` job of [`.github/workflows/security.yml`](../.github/workflows/security.yml) runs CodeQL for TypeScript on pull requests (results uploaded to code scanning and retained as the `codeql-results-javascript-typescript` artifact), pushes to `main` (uploaded to code scanning) and a weekly schedule when the repository is public (DIW-747). It uses GitHub-hosted `ubuntu-26.04` (current Ubuntu LTS). While the repository is private the job is skipped.
- To run only the required `verify` check, run `gh workflow run ci.yml --ref <PR-head-branch> -f verify_pr=<PR-number>`. Select a same-repository PR whose head includes its current base. The run checks the selected commit against the live PR and runs workspace, Go and schema verification.
- [`.github/workflows/quality.yml`](../.github/workflows/quality.yml) runs the official SonarQube scan action (v8.5.1) on GitHub-hosted Ubuntu runners when `SONAR_PROJECT_KEY` is set. Owner setup: [sonarqube.md](engineering/sonarqube.md).
- the `scorecard` job of [`.github/workflows/security.yml`](../.github/workflows/security.yml) runs OpenSSF Scorecard on the same public gate (DIW-748). Pull requests scan the checked-out files and save the SARIF report as the `scorecard-pr` workflow artifact for five days. Runs on `main` upload the full repository scan to GitHub code scanning.
- Branch protection and GitHub push protection are applied by the owner from the [branch protection checklist](engineering/branch-protection.md) once the repository is public (DIW-745 / DIW-748). Published images are scanned with [`.github/scripts/trivy-scan-image.sh`](../.github/scripts/trivy-scan-image.sh) (Trivy).
- Changes to `ci.yml`, `verify.yml`, `build.yml` or the CI selection scripts run the full matrix, as does a change to a Turborepo global dependency (`turbo.json`, the root `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.nvmrc`, `tsconfig.base.json`, `eslint.config.js`). If the `changes` job does not succeed, verify and swift client ignore its outputs and run in full.
- `turbo.json` is the one list of what each task reads (`futureFlags.affectedUsingTaskInputs`). **A task that reads a file outside its package must declare it** in its `inputs` (`$TURBO_ROOT$/…`), or `--affected` will skip it when only that file changes: the i18n glossary test declares `docs/glossary.md`, the desktop tests declare `deploy/**`. Check with `TURBO_SCM_BASE=origin/main pnpm turbo run test --affected --dry-run`.
- The desktop end-to-end tests (`apps/desktop/e2e`) are not part of `pnpm verify`. `pnpm e2e` runs them in a fresh VM of the developer's OS, or of the one `--os` names (Tart for macOS guests; QEMU with HVF, KVM or WHPX for Linux and Windows guests, DIW-891) and copies the log and every screen state to `.e2e-results/`, never into the checkout. To update the committed screenshots in `apps/desktop/e2e/screenshots` after a UI change, copy them from that run's `screenshots/` folder. CI runs the platform suites described in §8.
- Desktop end-to-end runs prepare one SHA-256-verified PostgreSQL archive for the test run. Each fixture uses that archive to install its own cluster through the node’s normal installer. CI can supply the pinned archive using `APP_E2E_POSTGRES_ARCHIVE`.
- The local Windows E2E guest starts Electron through an interactive scheduled task with administrator rights inside the guest. This allows the tests to install and remove their isolated Windows services through Service Control Manager.
- The macOS E2E job and local Tart runs use a temporary native Keychain for the test session. This lets Electron exercise encrypted session storage after changes to its development binary without relying on permissions granted by an earlier job. The wrapper restores the guest's default and search list on exit.
- **Releases** ([`release.yml`](../.github/workflows/release.yml), DIW-927; [design](superpowers/specs/2026-11-26-warm-ci-and-beta-design.md)). Every successful main push builds a beta from that exact commit. The version has a `-beta.<run number>` suffix. The workflow publishes it as a GitHub prerelease after all platform checks and builds pass. Stable promotion starts by manual dispatch on main after a successful push run. The stable version follows the conventional-commit bump, cuts `## Unreleased`, and builds from the stable tag. Existing stable tags can be rebuilt by supplying the tag. Both channels require every package, checksums and CycloneDX SBOMs before publication.
  - **Turning it on (the owner, once).** Repository secrets, named only in `release.yml` (`pnpm check:governance` refuses them elsewhere): `CSC_LINK` (the Developer ID Application certificate and key, base64 .p12), `CSC_KEY_PASSWORD`, `APPLE_API_KEY` (the App Store Connect API key's .p8 text), `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`. Repository variables: `CSC_NAME` (the certificate name without the `Developer ID Application:` prefix), `APPLE_TEAM_ID`, and last `RELEASE_REPOSITORY` (`owner/name`): only the platform checks run until it names this repository. Use manual dispatch to promote the first stable release.
  - **The node (DIW-970)** is built in the same release by the `build-node` job: `diwan` for macOS, Linux and Windows on arm64 and x64, with the Go of `.go-version` and the release's version (`-X main.version`), published as `diwan-<version>-<goos>-<goarch>.tar.gz` (`.zip` containing `diwan.exe` on Windows). The macOS programs are signed with the same Developer ID (`CSC_LINK`, hardened runtime, timestamp) in a keychain made for the job and deleted after it, and notarised with the same App Store Connect key; a bare program cannot carry a stapled ticket, so Gatekeeper checks it online on first run. Windows and Linux programs are unsigned, as the desktop's Windows package is. No new secret.
  - **Passkeys in releases** wait for the product's name (ADR-0022): then `PASSKEY_RP_ID`, `APP_BUNDLE_ID` and the secret `MACOS_PROVISIONING_PROFILE` (base64 Developer ID provisioning profile). Without them a release has password and recovery codes only.
  - Before the repository goes public: the secrets move to a `release` environment limited to `main`, the release commit moves to a path branch protection allows, and Cosign keyless signing starts (`.github/scripts/sbom-and-sign.sh`).
- Skipped jobs report success, so `verify`, `security` and `swift client` can be required checks once branch protection is available. `tokens swift (macos)` runs in `ci.yml` only when `packages/tokens` changes, and is not required ([13](13-tech-stack.md)).

## 9. Product status and edition boundaries

- Separate implemented behaviour, accepted target requirements and open design decisions. Use the [roadmap snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot) for source status; a requirement or Figma design is not completion evidence.
- The [edition document](23-editions-and-commercial-boundary.md) owns feature allocation. Area documents own behaviour; the roadmap owns delivery order. Link between them instead of copying the whole edition matrix.
- New mandatory Community dependencies need an open-source licence and self-hosting review. A commercial tier, hosted subscription or Enterprise module must not be needed for Community scaling or collaboration.
- Public extension contracts belong in Community; proprietary implementation does not. Review dependency direction before adding an Enterprise-facing API.
- Preserve accepted ADRs as decision history. Record a superseding decision and update the index and maintained area docs when the product direction changes.

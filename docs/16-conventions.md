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
- Every commit is signed off under the [Developer Certificate of Origin](https://developercertificate.org) (`git commit -s` adds `Signed-off-by:`). There is no CLA. The sign-off belongs to the person who submits the change, even when an agent wrote it ([CONTRIBUTING.md](../CONTRIBUTING.md#developer-certificate-of-origin-dco)).
- PR title: a Conventional Commit, `<type>(<KEY>): <title>` (for example `feat(DIW-111): desktop first run`). The squash merge takes it as the commit title, and on `main` a `feat`, `fix` or `perf` title, or one with `!`, releases a new version (DIW-927). The description follows the [pull request template](../.github/pull_request_template.md) and includes an acceptance-criteria checklist with evidence.
- Changelog: a pull request that changes what people using the app get adds its lines to [`CHANGELOG.md`](../CHANGELOG.md) under `## Unreleased` (Added, Changed, Deprecated, Removed, Fixed or Security), written for them ([docs/19](19-voice-and-copy.md)), each ending with the pull request's link. A `feat`, `fix` or `perf` pull request without one says why in its description: `Changelog: not needed — <reason>`. `pnpm check:governance` checks both on every pull request. Editing the title or description does not re-run CI: push again, or re-run the `verify` job.
- Every agent branch carries an up-to-date `HANDOFF.md`. When the PR is otherwise ready to merge, the agent removes it in a final commit and pushes, so it never reaches `main`.
- Design work (Figma screens, design system, iOS design) keeps its status in [`docs/design/HANDOFF.md`](design/HANDOFF.md). That file is permanent on `main`, is updated by every design PR, and is never removed on merge.

## 3. Code
- TypeScript strict mode; no `any` in exported APIs.
- All external input validated with `packages/contracts` Zod schemas.
- No business logic in clients; clients render server state and call API actions.
- Pure functions for policy and dispatcher decisions. Workflow side effects run in Temporal activities only; no workflow runs on Temporal yet (DIW-210), so today's run handling is server code with its own tests.
- Every adapter implements the `AgentAdapter` interface and passes the contract test suite.
- Logs via pino with `runId`, `taskKey`, `workflowId` fields; never log secret values.
- **Go (the node, `node/`; DIW-952).** One module, `node`, at `node/go.mod`; the language version there is the minor of `.go-version`. Code lives in `node/cmd/<program>` and `node/internal/<area>` as the [migration plan's layout](superpowers/plans/2026-11-21-go-node-migration.md#repository-layout) names them; nothing outside the module imports it. Formatting is `gofmt` and `goimports`, enforced by the linter. Errors are returned, wrapped with `%w` and compared with `errors.Is` / `errors.As`; no `panic` for an expected failure. `pnpm check:go` runs the commands with `GOTOOLCHAIN=local`, so a missing or wrong Go fails instead of being downloaded.
- **The database (`node/internal/store`; DIW-955).** A schema change is a new file `NNNN_name.sql` in `node/internal/store/migrations`, the next number; a shipped migration is never edited (its checksum is recorded, and an edited one stops the node). Tests that need PostgreSQL use `node/internal/store/pgtest`, which downloads PostgreSQL 18 once into the user's cache folder and fails, never skips, when it cannot. docs/architecture/data.md names the latest migration (the governance check).
- **The schema (`proto/`; DIW-953).** One package per area and version, `app.<area>.v1`, in `proto/app/<area>/v1/`; no name carries the product name (ADR-0022). Every string field declares a `(buf.validate.field).string` rule (a test in `node/internal/api` fails otherwise), and every method's request is checked against its rules before the handler runs. Generated code is committed and never edited: `pnpm proto` regenerates Go, TypeScript, Swift and OpenAPI; `pnpm check:proto` fails when any of it is stale or when the schema breaks what `main` published. `buf/validate` is protovalidate's, vendored (`proto/buf/validate/README.md`). Until `packages/contracts` is retired, the JSON is exactly what it writes: the rules are in `proto/AGENTS.md`, and `node/internal/schema` (Go) and `toContractJson` (TypeScript) write it (DIW-954).

## 4. UI & i18n
- Use only components and tokens from `packages/ui` / `packages/tokens` (mirrors the Figma library).
- No hard-coded user-facing strings; keys in `packages/i18n` (`src/locales/en.json`, `src/locales/ar.json`, [13 §4](13-tech-stack.md)). A new string goes in both files in the same commit.
- Write every string by the rules in [19 · Voice & UI copy](19-voice-and-copy.md): natural English (British spelling), and natural Modern Standard Arabic (no dialect, no word-for-word translation).
- CSS logical properties only (`margin-inline-start`, never `margin-left`).
- Wrap code, keys, paths, costs in bidi isolation (`<bdi dir="ltr">`). Inside Arabic catalog messages, use U+2066 … U+2069 instead ([13 §4](13-tech-stack.md)).
- Western digits; dates/times formatted with `Intl` per locale, using `intlLocale(locale)` from `@diwan/i18n` (`en-GB`, `ar-u-nu-latn`).
- Every screen has Playwright snapshots for EN-LTR and AR-RTL, light and dark.

## 5. Testing
- Unit: Vitest next to the code; Go: `_test.go` files next to the code, run with the race detector.
- Contract: adapters (fake CLI transcripts), API (OpenAPI conformance).
- Workflow: Temporal test environment with time skipping for cooldowns/timeouts.
- E2E: Playwright on desktop/web; XCUITest smoke on iOS.

## 6. Naming
- Entity and field names exactly as in [04](04-domain-model.md).
- Action ids exactly as in [07 §4](07-settings-and-policies.md).
- Event ids exactly as in [08 §3](08-notifications.md).
- Go programs are named by role, never after the product or `node` (which is Node.js's command): the node's program is `node/cmd/appnode`. The command people type comes from the brand configuration when it is packaged ([ADR-0022](adr/0022-product-name-in-one-place.md)).

*Proposed 16 November 2026 ([ADR-0022](adr/0022-product-name-in-one-place.md)):* no identifier, token, package, environment variable or file name contains the product name; it lives in one brand configuration. Not yet true of the code (DIW-918–924).

## 7. Licence
- Diwan is licensed under [Apache-2.0](../LICENSE); see [NOTICE](../NOTICE). Every `package.json` declares `"license": "Apache-2.0"`, `"author": "Nasr Aldin <ns@nasraldin.com> (https://nasraldin.com)"`, and `"private": true` (which only stops the packages being published to npm).
- Contributions are accepted under Apache-2.0 (section 5 of the licence). Everything in this Community repository remains Apache-2.0. Enterprise implementation lives in a separate commercially licensed repository. Community must build independently and retain the complete engineering capabilities in [23](23-editions-and-commercial-boundary.md); use the public extension boundary in [24](24-extensions-and-distributions.md).
- Code copied from elsewhere keeps its licence and attribution; check it is compatible with Apache-2.0 before you add it, and say where it came from in the PR.

## 8. CI
- A job that runs on one particular OS, and may later run on others too, is named `<area> <check> (<os>)` with the same id in kebab-case: the area is the app or package it checks (`desktop`, `ios`, `android`, `web`, `tokens`, …), the check is what runs (`e2e`, `swift`, …), the os is the runner's (`linux`, `macos`, `windows`). For example `desktop e2e (macos)` / `desktop-e2e-macos` and `tokens swift (macos)`; the same check on another OS adds a job with only the os changed (`desktop e2e (windows)`). The repository-wide jobs keep their plain names: `changes`, `verify`, `security`, `swift client`, `sonarqube`, and CodeQL's `analyze` and Scorecard's `analysis`.
- The five Linux CI jobs use the repository's pool of three self-hosted runners with GitHub's built-in `self-hosted` and `linux` labels. Each runner provides Bash, Git 2.41 or later for the worktree tests, and Swift 6.4.2. The pool can run up to three jobs concurrently. The SwiftUI tokens check and the desktop Electron e2e run on a self-hosted macOS runner (`self-hosted`, `macOS`, `ARM64`): one fresh Tart VM per job on the owner's Mac ([setup](../.github/runners/macos/README.md)). Semgrep in the `security` job brings its own pinned uv + managed CPython; it does not need a system Python on the runner.
- `.github/workflows/ci.yml` runs on every pull request and on every push to `main`. A pull request runs only the checks its change can break; `main` runs all of them.
- The `changes` job compares the pull request's merge commit with its first parent (the base it merges into), using `.github/scripts/ci-changes.sh` (NUL-separated paths, so no file name is misread; tested by `ci-changes.test.sh` in the same job). It decides two things:
  - **verify** always runs `pnpm format:check`, `pnpm check:governance`, `pnpm check:mermaid` (parse every fenced Mermaid diagram with pinned `mermaid@12.3.0`, DIW-754), `pnpm test:tools` (the tools' own tests, including the Go check's fixtures), `pnpm check:go` (Go from `.go-version` by `actions/setup-go`; the Go node built for macOS, Linux and Windows on x64 and arm64, golangci-lint, tests with the race detector and govulncheck; DIW-952), `pnpm check:proto` (buf lint, buf breaking against main, and every file generated from `proto/` current; DIW-953) and `pnpm audit --prod` (a known vulnerability in a production dependency fails the job) (agent instructions, model policy, Markdown links, Mermaid diagrams, the plan graph, task traceability and a credential scan: [agent governance §8](engineering/agent-governance.md#8-automated-checks)), then `turbo run build lint typecheck test --affected`: only the Turborepo tasks whose `inputs` the change touches, and the tasks they depend on. A docs-only change selects no Turborepo task, but the governance and Mermaid checks still read it.
  - **swift client** runs only when `packages/contracts/**` changes.
  - **desktop build (linux)** packages the desktop app for Linux (AppImage and `.deb`, x64 and arm64) on the Linux runners when the change reaches `@diwan/desktop`, and always on `main`.
  - **desktop build (windows)** packages it for Windows (NSIS installers, x64 and arm64) in a fresh Windows 11 VM on the owner's Mac (the QEMU runner, DIW-891), on the same rule.
  - **desktop e2e (macos)** runs when the change reaches `@diwan/desktop`'s tests by the same `--affected` selection, and always on `main`.
  - **desktop e2e (linux)** runs the same tests, on the same condition, in a fresh Ubuntu 24.04 VM with a GNOME session on the owner's Mac (the QEMU runner, `linux-desktop` label; DIW-889).
- The **security** job always runs (configs and pins in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml); CLIs downloaded from GitHub releases with SHA-256 checks; token stays `contents: read`):
  - pinned `gitleaks` history scan ([`.gitleaks.toml`](../.gitleaks.toml)) — DIW-745;
  - pinned `osv-scanner` lockfile scan ([`osv-scanner.toml`](../osv-scanner.toml) via `--config`, so Swift `Package.resolved` is covered) and a licence allowlist ([`config/license-allowlist.txt`](../config/license-allowlist.txt));
  - `actionlint` on `.github/workflows/**`;
  - `zizmor --offline` on workflows ([`.github/zizmor.yml`](../.github/zizmor.yml));
  - `shellcheck -S warning` on every `*.sh` outside `node_modules` / vendored trees;
  - `hadolint` on `deploy/server/Dockerfile` ([`.hadolint.yaml`](../.hadolint.yaml));
  - Developer Certificate of Origin: every non-merge commit introduced by the pull request or push must carry `Signed-off-by:` ([`.github/scripts/check-dco.sh`](../.github/scripts/check-dco.sh));
  - Diwan-specific Semgrep rules ([`config/semgrep/diwan.yml`](../config/semgrep/diwan.yml)) — HardenedGit misuse and logging secret-like fields (`pnpm check:semgrep`).
- [`.github/workflows/codeql.yml`](../.github/workflows/codeql.yml) runs CodeQL for TypeScript on pull requests, pushes to `main` and a weekly schedule when the repository is public (DIW-747). It uses GitHub-hosted `ubuntu-26.04` (current Ubuntu LTS). While the repository is private the job is skipped.
- [`.github/workflows/sonarqube.yml`](../.github/workflows/sonarqube.yml) runs the official SonarQube scan action (v8.4.1) on the self-hosted Linux runners when `SONAR_PROJECT_KEY` is set. Owner setup: [sonarqube.md](engineering/sonarqube.md).
- [`.github/workflows/scorecard.yml`](../.github/workflows/scorecard.yml) runs OpenSSF Scorecard on the same public gate (DIW-748). Skipped while private.
- Branch protection and GitHub push protection are applied by the owner from the [branch protection checklist](engineering/branch-protection.md) once the repository is public (DIW-745 / DIW-748). Published images are scanned with [`.github/scripts/trivy-scan-image.sh`](../.github/scripts/trivy-scan-image.sh) (Trivy).
- A change to `ci.yml` or those scripts runs everything, and so does a change to a Turborepo global dependency (`turbo.json`, the root `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.nvmrc`, `tsconfig.base.json`, `eslint.config.js`). If the `changes` job does not succeed, verify and swift client ignore its outputs and run in full.
- `turbo.json` is the one list of what each task reads (`futureFlags.affectedUsingTaskInputs`). **A task that reads a file outside its package must declare it** in its `inputs` (`$TURBO_ROOT$/…`), or `--affected` will skip it when only that file changes: the i18n glossary test declares `docs/glossary.md`, the desktop tests declare `deploy/**`. Check with `TURBO_SCM_BASE=origin/main pnpm turbo run test --affected --dry-run`.
- The desktop end-to-end tests (`apps/desktop/e2e`) are not part of `pnpm verify`. `pnpm e2e` runs them in a fresh VM of the developer's OS, or of the one `--os` names (Tart for macOS guests; QEMU with HVF, KVM or WHPX for Linux and Windows guests, DIW-891) and copies the log and every screen state to `.e2e-results/`, never into the checkout. To update the committed screenshots in `apps/desktop/e2e/screenshots` after a UI change, copy them from that run's `screenshots/` folder. CI runs them as **desktop e2e (macos)**. CI's Windows jobs, and Linux jobs that need a desktop session, run in the same QEMU images on the owner's Mac, one fresh VM per job ([QEMU runner](../.github/runners/qemu/README.md)).
- **Releases** ([`release.yml`](../.github/workflows/release.yml), DIW-927; [design](superpowers/specs/2026-11-15-releases-changelog-and-user-guide-design.md)). A merge to `main` whose title is `feat`, `fix` or `perf` (or has `!`) releases the next version: below 1.0, `feat` and `!` bump the minor version, `fix` and `perf` the patch. The workflow cuts `## Unreleased` in `CHANGELOG.md` into the version's section, sets the versions, commits `chore(release): x.y.z` and tags `vx.y.z`; then it builds every package from the tag (macOS arm64 signed with the owner's Developer ID, notarised and stapled; Windows and Linux, x64 and arm64) and publishes a GitHub Release with the changelog section, a download table, `SHA256SUMS.txt` and a CycloneDX SBOM per package (Syft). A release with nothing under Unreleased fails; a tag that already exists stops it before anything is built. The tag is pushed before the builds, so a build that fails leaves a tag with no Release: re-run the failed jobs, or run the workflow by hand with `tag: vX.Y.Z` to rebuild and publish that version (publishing is safe to repeat). A merge that lands while a release is being prepared makes its push fail with nothing tagged; the run queued for that merge releases both.
  - **Turning it on (the owner, once).** Repository secrets, named only in `release.yml` (`pnpm check:governance` refuses them elsewhere): `CSC_LINK` (the Developer ID Application certificate and key, base64 .p12), `CSC_KEY_PASSWORD`, `APPLE_API_KEY` (the App Store Connect API key's .p8 text), `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`. Repository variables: `CSC_NAME` (`Developer ID Application: <name> (<Team ID>)`), `APPLE_TEAM_ID`, and last `RELEASE_REPOSITORY` (`owner/name`): nothing runs until it names this repository. Then run the workflow once by hand (`workflow_dispatch`) to publish the history as `0.1.0`.
  - **Passkeys in releases** wait for the product's name (ADR-0022): then `PASSKEY_RP_ID`, `APP_BUNDLE_ID` and the secret `MACOS_PROVISIONING_PROFILE` (base64 Developer ID provisioning profile). Without them a release has password and recovery codes only.
  - Before the repository goes public: the secrets move to a `release` environment limited to `main`, the release commit moves to a path branch protection allows, and Cosign keyless signing starts (`.github/scripts/sbom-and-sign.sh`).
- Skipped jobs report success, so `verify`, `security` and `swift client` can be required checks once branch protection is available. `swift-tokens.yml` keeps its own `paths` filter and is not required ([13](13-tech-stack.md)).

## 9. Product status and edition boundaries

- Separate implemented behaviour, accepted target requirements and open design decisions. Use the [roadmap snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot) for source status; a requirement or Figma design is not completion evidence.
- The [edition document](23-editions-and-commercial-boundary.md) owns feature allocation. Area documents own behaviour; the roadmap owns delivery order. Link between them instead of copying the whole edition matrix.
- New mandatory Community dependencies need an open-source licence and self-hosting review. A commercial tier, hosted subscription or Enterprise module must not be needed for Community scaling or collaboration.
- Public extension contracts belong in Community; proprietary implementation does not. Review dependency direction before adding an Enterprise-facing API.
- Preserve accepted ADRs as decision history. Record a superseding decision and update the index and maintained area docs when the product direction changes.

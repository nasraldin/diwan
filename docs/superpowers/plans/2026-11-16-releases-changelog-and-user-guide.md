# Releases, changelog, user guide and desktop e2e on every OS — implementation plan

**Implemented in part · 14 December 2026.** The [release run 49145625074](https://github.com/nasraldin/diwan/actions/runs/49145625074) published [v0.1.0-beta.82](https://github.com/nasraldin/diwan/releases/tag/v0.1.0-beta.82) with 27 assets. The [beta plan](2026-11-26-warm-ci-and-beta.md) now governs publication. Pushes to main produce betas. Stable promotion requires manual dispatch. The original steps below describe the initial rollout. Stable promotion, failure and retry evidence, and the installer warning screenshots still need review.

> Work task by task, in order; steps use checkboxes (`- [ ]`) for tracking. AGENTS.md applies throughout.

**Goal:** The desktop app is proven by e2e on macOS, Linux and Windows; every user-facing merge to `main` ships as a signed, versioned GitHub Release built from `CHANGELOG.md`; a step-by-step user guide with screenshots stays current because the checks enforce it.

**Architecture:** Four tasks in order: e2e on Linux and Windows (DIW-889, DIW-890, already planned in [desktop platforms and e2e in VMs](2026-11-14-desktop-platforms-and-e2e-vms.md); this plan adds their CI jobs), the changelog and its pull-request check (DIW-926), the release workflow (DIW-927), the user guide and its freshness check (DIW-928). Release logic is plain Node.js modules under `scripts/release/` with `node:test` tests; the workflow only calls them. The pull-request checks are one module, `scripts/governance/pull-request.mjs`, run by `pnpm check:governance` when CI gives it the pull request.

**Tech Stack:** Node.js (`.nvmrc`), `node:test`, GitHub Actions (self-hosted: Linux containers, Tart macOS, QEMU Windows and Linux desktop), electron-builder, `gh`, Syft.

**Spec:** [releases, changelog, user guide and desktop e2e on every OS — design](../specs/2026-11-15-releases-changelog-and-user-guide-design.md)

## Global Constraints

- No product name in anything new: file names, workflow and job names, secrets, variables, scripts and their identifiers are generic. The product name, bundle ID and RP ID are values in one place each (`PRODUCT_NAME` and `APP_ID` in `apps/desktop/electron-builder.config.mjs`; the repository variables below).
- Secrets (repository secrets, named only in `.github/workflows/release.yml`): `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`, `MACOS_PROVISIONING_PROFILE`.
- Repository variables: `RELEASE_REPOSITORY`, `CSC_NAME`, `APPLE_TEAM_ID`; later `PASSKEY_RP_ID`, `APP_BUNDLE_ID`. With no `PASSKEY_RP_ID`, a release has no passkeys (password and recovery codes).
- SemVer from `0.1.0`. Below 1.0: `feat` or `!` → minor, `fix` or `perf` → patch; `docs`, `ci`, `chore`, `test`, `refactor`, `build`, `style` → no release.
- Changelog: [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/); `## Unreleased`; headings Added, Changed, Deprecated, Removed, Fixed, Security; each line written for users (docs/19) and ending with its PR link.
- Release asset names come from the product name value: `<name>-<version>-macos-arm64.dmg`, `-windows-<arch>-setup.exe`, `-linux-<arch>.AppImage`, `-linux-<arch>.deb` (x64 is `x86_64` for the AppImage and `amd64` for the .deb, each format's own convention); plus `SHA256SUMS.txt` and one SBOM per package.
- x64 Windows and Linux packages are marked "not yet tested on x64 hardware" in the notes until DIW-929.
- Release only from `main`; never from a fork or a pull request. Actions pinned by SHA. DCO sign-off on every commit.
- Waiver lines in a PR body: `Changelog: not needed — <reason>` and `User guide: not affected — <reason>`; the reason is required.

## Review Focus

- A PR title with `!` (`feat(DIW-1)!: …`, `refactor!: …`) bumps the minor version even though `refactor` alone releases nothing → test in Task 4.
- Several merges land while a release runs: the next run must release everything since the last tag once, not twice, and not skip a merge → test in Task 4 (`nextVersion` over all titles since the tag) and the `concurrency` group in Task 6.
- A re-run of a release whose tag already exists must stop before building, never retag or overwrite assets → check in Task 6 step 2.
- The signing secrets are missing or wrong: the macOS job must fail, never publish an ad-hoc or unnotarised build → Task 5 test and Task 6 step 3.
- A waiver line with an empty reason, or quoted inside a code block of the PR body, does not count → tests in Task 3.

---

### Task 0: Record the tasks

**Files:** Modify `docs/15-roadmap-and-tasks.md` (the "Desktop platforms and e2e VMs" section).

- [ ] **Step 1:** Add rows DIW-926 (changelog and its check), DIW-927 (release workflow, signing, notarisation), DIW-928 (user guide and its check), each Approved, linking the design and this plan; DIW-929 (an x64 machine in the owner's homelab as a CI runner; e2e on x64 Windows and Linux; removes the "not yet tested" mark) as Proposed.
- [ ] **Step 2:** `pnpm check:governance` passes. Commit `docs(DIW-926): record DIW-926 to DIW-929`.

### Task 1: Desktop e2e on Linux (DIW-889) and its CI job

Scope and steps 1–3: [DIW-889 in the platforms plan](2026-11-14-desktop-platforms-and-e2e-vms.md#diw-889-desktop-runtime-on-linux). Added here:

**Files:** Modify `.github/workflows/ci.yml`; the e2e test files with `describe.skipIf(!onMac)`; `.github/runners/qemu/README.md`.

- [ ] **Step 1:** Remove `skipIf(!onMac)` from the e2e suites; `pnpm e2e --os linux` passes in the Ubuntu VM (the evidence: the run's log line and screenshots).
- [ ] **Step 2:** Install the Linux QEMU runner on the owner's Mac (`ci-runner.mjs prepare linux`, then the service with `linux`).
- [ ] **Step 3:** CI job `desktop e2e (linux)`, a copy of `desktop e2e (macos)` with `runs-on: [self-hosted, ARM64, linux-desktop]`, the same `if:` (same-repository pull requests only), `pnpm install --frozen-lockfile`, build, `test:e2e`. Green on the pull request.
- [ ] **Step 4:** docs/15 DIW-889 → Implemented with the run link. Commit.

### Task 2: Desktop e2e on Windows (DIW-890) and its CI job

Scope: [DIW-890 in the platforms plan](2026-11-14-desktop-platforms-and-e2e-vms.md#diw-890-desktop-runtime-on-windows). Same shape as Task 1: `pnpm e2e --os windows` passes; CI job `desktop e2e (windows)` on `[self-hosted, Windows, ARM64]` with `defaults.run.shell: bash`; docs/15 DIW-890 → Implemented.

### Task 3: CHANGELOG and the pull-request check (DIW-926)

**Files:**
- Create: `CHANGELOG.md`, `scripts/governance/pull-request.mjs`, `scripts/governance/pull-request.test.mjs`, `.github/pull_request_template.md`
- Modify: `scripts/governance/check.mjs` (call the PR checks when `PR_TITLE` is set), `.github/workflows/ci.yml` (`verify` passes `PR_TITLE`, `PR_BODY`, `PR_BASE` from the event, through `env:`, never inline `${{ }}` in `run:`), `AGENTS.md` (§3 "Before you stop": the changelog line or its waiver), `docs/16-conventions.md` §2

**Interfaces — Produces:**
- `releaseType(title: string): "minor" | "patch" | null` — Conventional Commit title → bump; `!` before `:` → `"minor"`.
- `unreleasedLines(changelog: string): string[]` — the bullet lines under `## Unreleased` (all headings).
- `waiver(body: string, label: "Changelog" | "User guide"): string | null` — the reason, or null; ignores fenced code blocks; an empty reason is null.
- `checkChangelog({ title, body, baseChangelog, headChangelog }): string[]` — error messages; empty when fine.

- [ ] **Step 1: Failing tests** in `pull-request.test.mjs`:
  - `releaseType("feat(DIW-1): x") === "minor"`, `("fix: x") === "patch"`, `("perf(a): x") === "patch"`, `("refactor!: x") === "minor"`, `("docs: x") === null`, `("Merge branch x") === null`.
  - `checkChangelog` with a `feat` title and no new Unreleased line → one error naming `CHANGELOG.md` and the waiver line; with one new line → `[]`; with `Changelog: not needed — internal only` in the body → `[]`; with `Changelog: not needed —` (empty) → an error; with the waiver only inside a ```` ``` ```` block → an error; a `docs` title with no line → `[]`.
  - A new line without a PR link (`([#123](…/pull/123))` or `(#123)`) → an error.
- [ ] **Step 2:** `node --test scripts/governance/` fails for the missing module.
- [ ] **Step 3:** Implement the four functions; `check.mjs` runs `checkChangelog` with the base `CHANGELOG.md` from `git show $PR_BASE:CHANGELOG.md` (empty when absent).
- [ ] **Step 4:** Tests pass.
- [ ] **Step 5: Write `CHANGELOG.md`:** header per Keep a Changelog; the history (PRs #1–#71) under `## Unreleased`, so the first release cuts it into `0.1.0`: Added, Changed, Fixed and Security, with `#### <area>` sub-headings under Added (Desktop app, Server, Runner and agents, Contracts and shared packages, Design, Documentation, CI and tooling); one user-facing line per PR from `gh pr list --state merged --limit 200 --json number,title,body`, each ending `([#N](https://github.com/<owner>/<repo>/pull/N))`. No product name in the headings; the text says "the app".
- [ ] **Step 6:** PR template with the two waiver lines commented out and a checkbox for the changelog line. AGENTS.md and docs/16 §2 rules. `pnpm check:governance` passes; commit `feat(DIW-926): CHANGELOG and the pull-request changelog check`.

### Task 4: Version and notes (DIW-927, library)

**Files:** Create `scripts/release/version.mjs`, `scripts/release/version.test.mjs`; add `scripts/release/` to `test:tools` in `package.json`.

**Interfaces — Consumes:** `releaseType` (Task 3). **Produces:**
- `nextVersion(current: string, titles: string[]): string | null` — highest bump over all titles; null if none releases.
- `cutChangelog(text: string, version: string, date: string): string` — `## Unreleased` → empty `## Unreleased` + `## [version] — date` with its content; empty headings dropped; throws `"nothing under Unreleased"` when empty.
- `releaseNotes(text: string, version: string, repo: string, assets: {name: string, platform: string, arch: string}[]): string` — that version's section, then a download table (Platform, CPU, File) linking `https://github.com/<repo>/releases/download/v<version>/<name>`, then the x64 note when an x64 asset is present, then "Checksums: SHA256SUMS.txt".

- [ ] **Step 1: Failing tests:** `nextVersion("0.1.0", ["docs: a", "fix: b"]) === "0.1.1"`; `(["fix: a", "feat: b"]) === "0.2.0"`; `(["refactor!: a"]) === "0.2.0"`; `(["ci: a"]) === null`; `nextVersion("1.2.3", ["feat!: a"]) === "2.0.0"` (from 1.0, `!` is major and `feat` minor). `cutChangelog` on a fixture gives the exact expected text and throws on an empty Unreleased. `releaseNotes` contains the section, one table row per asset, and the x64 line only with x64 assets.
- [ ] **Step 2–4:** fail, implement, pass. Commit `feat(DIW-927): version, changelog cut and release notes`.

### Task 5: Packaging values from the release (DIW-927)

**Files:** Modify `apps/desktop/electron-builder.config.mjs`; create `apps/desktop/src/packaging/release-env.ts` and its test.

**Interfaces — Produces:** `releaseEnv(env: NodeJS.ProcessEnv): { appId?: string; notarize: boolean; passkeys: Record<string, string> }` — maps `APP_BUNDLE_ID` → appId; `notarize` true only with all of `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`; `PASSKEY_RP_ID`, `APPLE_TEAM_ID`, `MACOS_PROVISIONING_PROFILE` → the names `passkeyBuild` reads today. Throws when `RELEASE=1` and `CSC_LINK` or the notarisation values are missing.

- [ ] **Step 1: Failing tests:** each mapping; `RELEASE=1` without `CSC_LINK` throws `"a release must be signed"`; `RELEASE=1` without `APPLE_API_ISSUER` throws `"a release must be notarised"`; outside a release, missing values are fine.
- [ ] **Step 2–4:** fail, implement, pass; the config uses it (`appId`, `mac.notarize`). `pnpm --filter @diwan/desktop run package` still makes the ad-hoc local build. Commit.

### Task 6: The release workflow (DIW-927)

**Files:** Create `.github/workflows/release.yml`, `scripts/release/prepare.mjs` (CLI over Task 4: reads `git log <last tag>..HEAD` squash titles, writes the cut changelog and versions, prints `version=` for `$GITHUB_OUTPUT`), `scripts/release/sums.sh`; modify `scripts/governance/check.mjs` (the secret names appear in no workflow but `release.yml`) with its test.

- [ ] **Step 1: Triggers and guard:** `push` to `main` and `workflow_dispatch`; `concurrency: { group: release, cancel-in-progress: false }`; every job `if: github.ref == 'refs/heads/main' && github.repository == vars.RELEASE_REPOSITORY` (a repository variable, `owner/name`: forks have none, so nothing runs there); skip when the head commit title starts with `chore(release):`. `permissions: contents: read` at the top, `contents: write` only on `prepare` and `publish`.
- [ ] **Step 2: `prepare`** (`[self-hosted, linux]`): checkout with full history; `node scripts/release/prepare.mjs`; no version → stop the workflow green; tag `v<version>` already exists → fail. Otherwise commit `chore(release): <version>` (CHANGELOG, root and desktop `package.json`) as `github-actions[bot]`, tag, push both. Output `version` and the release SHA.
- [ ] **Step 3: `build-macos`** (`[self-hosted, macOS, ARM64]`, the Tart runner): checkout the tag; import `CSC_LINK` into a temporary keychain (`security create-keychain`, `import`, `set-key-partition-list`), deleted in an `always()` step; write `APPLE_API_KEY` and `MACOS_PROVISIONING_PROFILE` to `$RUNNER_TEMP` files; `RELEASE=1 pnpm --filter @diwan/desktop run package`; `xcrun stapler validate` and `spctl -a -vv` on the app; upload the DMG as a job artefact (retention 1 day).
- [ ] **Step 4: `build-windows`** (`[self-hosted, Windows, ARM64]`) and **`build-linux`** (`[self-hosted, linux]`): the steps of `desktop build (windows|linux)` at the tag; upload the packages (retention 1 day).
- [ ] **Step 5: `publish`** (`[self-hosted, linux]`, needs all builds): download the packages; `sums.sh` writes `SHA256SUMS.txt`; Syft writes one SPDX JSON per package; `releaseNotes` writes the notes; `gh release create v<version> --verify-tag --notes-file notes.md <files>`; delete the job artefacts.
- [ ] **Step 6:** actionlint and zizmor clean; the governance secret-name check and its test pass. Commit `feat(DIW-927): release workflow`.
- [ ] **Step 7: First release:** after the owner has added the secrets and said go, run it once with `workflow_dispatch`, which publishes `v0.1.0`. Evidence: the Release URL; a fresh macOS VM opens the DMG's app with no Gatekeeper warning (`spctl` accepted), the Windows and Linux arm64 packages start (Task 8's screenshots). docs/15 DIW-926 and DIW-927 → Implemented.

### Task 7: The user guide and its check (DIW-928)

**Files:** Create `docs/user-guide/README.md`, `install-macos.md`, `install-windows.md`, `install-linux.md`, `first-run.md`, `everyday-use.md`, `update-and-uninstall.md`, `docs/user-guide/sources.json`, `docs/user-guide/images/`, `scripts/user-guide/copy-screenshots.mjs`; modify `scripts/governance/pull-request.mjs` and its test, `AGENTS.md`, README's docs map.

**Interfaces — Produces:** `sources.json` is `{ "<page>.md": { "paths": ["<glob>", …], "images": ["images/<file>.png", …] } }`. `checkGuide({ body, changedFiles, sources }): string[]` — for each page whose globs match a changed file while neither the page nor one of its images changed, one error naming the page and images; the `User guide: not affected — <reason>` waiver clears all.

- [ ] **Step 1: Failing tests** for `checkGuide`: a change to `apps/desktop/src/renderer/first-run/x.tsx` mapped to `first-run.md` with no page change → one error naming `docs/user-guide/first-run.md`; the page changed too → `[]`; only an image changed → `[]`; the waiver → `[]`; an unmapped file → `[]`; a glob with `**` matches nested paths.
- [ ] **Step 2–4:** fail, implement (globs with `path.matchesGlob`), pass; wire into `check.mjs` beside the changelog check.
- [ ] **Step 5: Pages:** per platform, download (from the Release's table), install, first start (macOS: notarised, plus "if macOS still blocks it" with System Settings → Privacy & Security → Open Anyway; Windows: SmartScreen "More info → Run anyway"; Linux: `chmod +x` the AppImage, or `sudo apt install ./<file>.deb`), uninstall. Shared pages: creating the owner account, sign-in (password, recovery codes; passkeys where the build has them), the main screens as they exist. Each step one sentence and one screenshot. Copy follows docs/19; the product name appears in prose only as the app shows it.
- [ ] **Step 6: Screenshots:** `copy-screenshots.mjs` copies the named e2e screenshots (English and Arabic) from `apps/desktop/e2e/screenshots/` into `docs/user-guide/images/`; OS screenshots captured once from the VMs (QEMU `screendump`, Tart for macOS) on a real Release's packages.
- [ ] **Step 7:** AGENTS.md: "A change to a path in `docs/user-guide/sources.json` updates the matching page and screenshots in the same PR, or says why not with the waiver line." `pnpm check:governance` passes. docs/15 DIW-928 → Implemented. Commit `feat(DIW-928): user guide and its freshness check`.

### Task 8: Evidence on every OS

- [ ] **Step 1:** For the first Release: screenshots of the app's first window from the macOS DMG, the Windows arm64 installer and the Linux arm64 AppImage and .deb, in their VMs; attached to the DIW-927 pull request and used by the guide.

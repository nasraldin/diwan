# Releases, changelog, user guide and desktop e2e on every OS — design

**Status:** approved by the owner on 16 November 2026.
**Tasks:** DIW-889 and DIW-890 (already approved), and the new DIW-926 (changelog), DIW-927 (releases), DIW-928 (user guide). DIW-929 (an x64 test machine in the owner's homelab) is recorded here and planned later.

## Intent

Diwan gets installed by people other than its owner. Testers the owner invites come first, while the repository stays private (a collaborator with read access can download its Releases). The repository goes public later. Everything here is built so that it still works when the repository is public, like a well-run open-source project:

- the desktop app is proven on macOS, Linux and Windows before every merge;
- every merge that changes what users get ships as a versioned, tagged GitHub Release with installers for every platform;
- `CHANGELOG.md` always says what changed, in words users understand;
- a user guide shows, step by step with screenshots, how to install and use the app on each platform, and it stays true because the checks make agents update it.

## Goals

1. **Desktop e2e on Linux and Windows (DIW-889, DIW-890).** The desktop app runs on Ubuntu with GNOME and on Windows 11, and the same e2e suite passes in both VMs. CI gains `desktop e2e (linux)` and `desktop e2e (windows)` beside `desktop e2e (macos)`. The tasks' scope stays as docs/15 approved it:
   - process supervision without macOS-only calls;
   - secrets through Electron `safeStorage` (libsecret on Linux, DPAPI on Windows), failing closed with no plaintext fallback;
   - XDG paths on Linux and `%LOCALAPPDATA%` on Windows;
   - sign-in without Touch ID.

   The tests stop skipping on those OSes.
2. **CHANGELOG (DIW-926).**
   - `CHANGELOG.md` at the root, in the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.
   - Each pull request adds its lines under `## Unreleased`, under the headings Added, Changed, Fixed, Removed, Security and Deprecated.
   - The lines are written for users, following docs/19's voice, and each one links its pull request.
   - The history merged before this task (PRs #1 to the current one) becomes the `0.1.0` entry, grouped by area: desktop app, server, runner, contracts and packages, design, docs, CI and tooling. Each line links its PR.
3. **Releases (DIW-927).** A merge to `main` whose squash title is `feat`, `fix` or `perf` (or carries `!`) releases a new version. A workflow:
   1. computes the next version (SemVer, from `0.1.0`; while below 1.0, `feat` and breaking changes bump the minor version, `fix` and `perf` the patch);
   2. turns `## Unreleased` into `## [x.y.z] — YYYY-MM-DD`, sets the version in `package.json` and `apps/desktop/package.json`, commits `chore(release): x.y.z` to `main`, and tags `vx.y.z`;
   3. builds every package:
      - macOS arm64 on the Tart runner, signed with the owner's Developer ID, then notarised and stapled;
      - Windows x64 and arm64 NSIS installers on the QEMU Windows runner;
      - Linux AppImage and .deb, x64 and arm64, on the Linux runners;
   4. publishes a GitHub Release. Its notes are that version's changelog section plus a download table: one row per platform and CPU, each linking its file, with SHA-256 checksums in `SHA256SUMS.txt`.

   A merge that is only `docs`, `ci`, `chore`, `test`, `refactor`, `build` or `style` releases nothing; its changelog lines (if any) wait under `Unreleased`.
4. **User guide (DIW-928).** `docs/user-guide/` holds:
   - a page per platform: macOS, Windows, Linux;
   - shared pages for first run and everyday use, covering creating the owner account, adding a passkey, and the main screens as they exist;
   - updating and uninstalling.

   The pages are step by step, each step with its screenshot.
   - **App screenshots** come from the e2e runs (current UI, English and Arabic).
   - **OS screenshots** come from VM runs, captured once per OS version and replaced when the OS changes. The macOS set covers Gatekeeper's "Open Anyway" in case a user still meets it; Windows covers SmartScreen's "More info → Run anyway"; Linux covers making the AppImage executable (Ubuntu 22.04 and later also need `libfuse2t64` or `libfuse2` for AppImages) and installing the .deb.
5. **The guide stays current.**
   - A map (`docs/user-guide/sources.json`) names, for each guide page, the code, strings and screens it describes.
   - `pnpm check:governance` fails a pull request that changes mapped files without touching the matching page or its screenshots. Its message names the pages and screenshots to update.
   - A pull request whose change truly does not alter what users see says so with a line in the PR body (`User guide: not affected — <reason>`), which the check accepts.
   - AGENTS.md gets the rule, so every agent is told before it starts.
   - The same check, in the same way, fails a user-facing pull request that adds no `Unreleased` changelog line (goal 2).

## Non-goals

- No auto-update inside the app yet (electron-updater and its feed are a separate task).
- No Windows code signing: the owner has no certificate yet. Windows installers ship unsigned, and the guide covers SmartScreen. It is added when a certificate exists.
- No Mac App Store, Microsoft Store, Snap, Flatpak or Homebrew cask.
- No macOS x64 (Intel) build: the app is arm64-only today. Adding it is a separate decision.
- No website: the guide lives in the repository's docs, readable on GitHub.
- No release from a fork, a pull request or a branch other than `main`.

## Anti-goals (a failure even if it works)

- A release whose notes are a commit dump instead of the changelog's user-facing lines.
- A macOS release that is not notarised, or signed with anything but the owner's Developer ID.
- Signing secrets used by any workflow other than the release workflow, or by the release workflow on any ref but `main`.
- Guide screenshots that show a UI the app no longer has.
- A changelog check that agents satisfy with filler ("misc changes").
- A release built from a commit other than the tagged one.

## Constraints

- AGENTS.md: DCO sign-off, squash merges with Conventional Commit titles (docs/16), pinned actions by SHA, no secrets in logs. Touching `.github/**` is asked for by these tasks.
- **Signing secrets** are repository secrets for now (the owner's choice): a private repository on GitHub Free cannot have a protected environment. Only the release workflow names them, and its signing job runs only for `main` (`if: github.ref == 'refs/heads/main'`). `pnpm check:governance` fails any other workflow that names one of them. The accepted risk: a workflow on any branch of this repository could read them, and today only the owner and the agents the owner launches push branches. When the repository goes public, they move to a `release` environment limited to `main` (free on public repositories); that move is on the go-public checklist.
  - `CSC_LINK` (the Developer ID Application certificate and its key, a base64 .p12), `CSC_KEY_PASSWORD`;
  - for notarisation, `APPLE_API_KEY` (the App Store Connect API key's .p8 text; the job writes it to a temporary file and passes its path), `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`;
  - for passkeys, `MACOS_PROVISIONING_PROFILE` (the base64 Developer ID provisioning profile; the job writes it to a file).

  Not secret, so repository variables: `CSC_NAME` (`Developer ID Application: <name> (<Team ID>)`), `APPLE_TEAM_ID`, and later `PASSKEY_RP_ID` and `APP_BUNDLE_ID`.

  The names are generic on purpose: the platform is being renamed, so nothing new carries the old name. The release workflow passes them to the build under whatever names the app reads then (today `DIWAN_TEAM_ID`, `DIWAN_RP_ID` and `DIWAN_PROVISIONING_PROFILE`). The owner adds all of them. The Tart VM receives them only in the signing job, which imports the certificate into a temporary keychain and deletes it at the end.
- The release workflow's commit to `main` comes from `github-actions[bot]` with `contents: write`, only in the release job. It does not trigger another release (its title is `chore(release): …`).
- The macOS build keeps passkeys: the Developer ID build has the Team ID entitlements docs/14 §5 describes. Its RP ID and bundle ID are values, not code: they live in the brand configuration of [ADR-0022](../../adr/0022-product-name-in-one-place.md) (`config/brand.json`) once DIW-899's work creates it; until then the build reads the repository variables `PASSKEY_RP_ID` and `APP_BUNDLE_ID`. The owner is still choosing the product's new name, and an Apple App ID and an RP ID cannot be renamed once used, so passkeys stay off in releases until the owner has the name, registers the App ID (with Associated Domains) and its Developer ID provisioning profile, and sets the variables. Until then a release is signed and notarised, with password and recovery codes only (the build already does this when the passkey values are absent). Touch ID passkeys need no file on the domain; iCloud Keychain passkeys also need `https://<RP ID>/.well-known/apple-app-site-association`. `notarize` is turned on in electron-builder only when the notarisation secrets are present.
- Runners: macOS on Tart, Windows on QEMU (both on the owner's Mac), Linux on the owner's containers. While the repository is private, only same-repository code runs on them. Before it goes public, both VM runners come off pull requests (their READMEs say so).
- **x64 is built but not run.** The VM runners are arm64 (the owner's Mac is Apple silicon), so the Windows and Linux x64 packages are built in CI and never started. Until DIW-929 adds an x64 machine in the owner's homelab as a runner, the release notes mark them "not yet tested on x64 hardware". DIW-929 then runs the same e2e on x64 Windows and Linux, and the mark goes.
- Release artefacts are kept forever as Release assets. The CI builds on pull requests keep none: one run's packages (about 850 MB) exceed a private repository's artefact storage on GitHub Free.

## Decided by the owner

- Releases are for public users; invited testers first, a public repository later.
- CI signs and notarises the macOS app with the owner's Apple Developer ID.
- The guide documents Gatekeeper's "Open Anyway" anyway, with screenshots (from a VM or the owner's Mac).
- The changelog and release shape above ("look good ok"), and the guide and e2e shape ("ok").
- Signing secrets are repository secrets until the repository is public, then a `release` environment.
- The product name is not settled. Nothing new carries a product name in code, configuration, file names, secrets or variables: names are generic, and the name itself (product name, bundle ID, RP ID) is a value kept in one place, so the rename changes values, not code.
- Passkeys in releases wait for the new name (above).
- x64 ships marked untested; an x64 machine in the owner's homelab tests it later (DIW-929).

## Calls made by the agent (the owner can overturn these)

- Windows ships unsigned: no certificate was mentioned.
- SemVer from 0.1.0, with the bump rules above. Only `feat`, `fix` and `perf` release.
- The history before this task is one `0.1.0` entry, grouped by area, rather than invented past versions.
- The changelog check and the guide check live in `pnpm check:governance`, like the other repository rules, and read the PR body for the waiver line.
- The order is DIW-888 and DIW-891 (PRs #70 and #71, nearly done), then e2e (DIW-889, 890), then changelog (892), then releases (893), then the guide (894). The guide's app screenshots need the e2e on every OS, and its download steps need real Releases.
- The first release needs every package: DIW-927 is not done until macOS, Windows (x64, arm64) and Linux (AppImage and .deb, x64 and arm64) all build in the release workflow.
- `v0.1.0` is a real tagged Release with installers: once DIW-927 lands, the release workflow runs once by hand (`workflow_dispatch`) to publish the history entry as 0.1.0. Later releases are automatic.
- The changelog check reads the PR title: a `feat`, `fix` or `perf` PR (or one with `!`) must add at least one line under `Unreleased`; other types may. A release whose `Unreleased` section is empty fails instead of publishing empty notes.
- The release commit goes straight to `main` while nothing protects it. Before the repository goes public and branch protection is applied (DIW-745/748), the workflow moves to a path protection allows (a GitHub App on the ruleset's bypass list, or a release pull request). That move is part of the go-public checklist.
- Releases also get docs/16 §8's supply-chain step: an SBOM per package (Syft) on every release. Cosign keyless signatures start when the repository is public, because keyless signing records the repository's identity in Sigstore's public log.

- Installer file names, the executable name and the release title come from the app's product name value, never a literal. The user guide and the changelog name the product as the app shows it when they are written.
- New tooling (scripts, runners, VM and image names, environment variables) gets generic names; the VM tooling of DIW-887/891 is renamed to generic names in PR #71 as well, since it is not merged yet.

## Left to the builder

- How the release workflow passes the version and artefacts between the jobs on the three runners.
- The exact shape of `sources.json` and the check's matching rules (globs per page are enough).
- Which e2e screenshots the guide uses, and how they are copied into `docs/user-guide/images/` (a script, rerun when they change).
- How the e2e drives the OS dialogs for the Gatekeeper and SmartScreen screenshots, or whether those are captured by hand once.
- How DIW-889 and DIW-890 split their work, following their approved scope.

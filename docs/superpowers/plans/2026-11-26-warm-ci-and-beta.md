# Warm CI and Desktop Beta Implementation Plan

> Follow AGENTS.md. Use the checkboxes to record verified work.

**Goal:** Keep desktop and repository CI runners warm, verify the full desktop platform matrix, and publish a tested beta for each push to main.

**Architecture:** Dedicated Proxmox and Mac runner guests use the checked-in toolchain pins and persistent caches. The existing release workflow packages, tests and publishes one exact revision across its platform matrix, with an automatic beta channel and manual stable release.

**Tech Stack:** Proxmox VE, cloud-init, QEMU, Tart, GitHub Actions, Go, Electron and pnpm.

**Spec:** [Warm CI and desktop beta delivery](../specs/2026-11-26-warm-ci-and-beta-design.md)

## Merge decision and outstanding evidence · 5 December 2026

The maintainer accepted the two [native rehearsals](https://github.com/nasraldin/diwan/pull/136#issuecomment-7220548494) and the [local verification on the integrated branch](https://github.com/nasraldin/diwan/pull/136#issuecomment-7429422524) for PR #136. Several native jobs on the integration commit were canceled. The maintainer waived repeating the full CI run before merge.

- **Runner operations:** Record runner reconnection and cache reuse after a guest reboot, cache invalidation after a tool-pin change, and cleanup across two consecutive jobs. Track the replacement Mac runner and remaining jobs above the 4–5 minute target.
- **Release operations:** Record a blocked publication after a platform failure and verify tag identity and artifact completeness on retry. Keep actual beta publication, stable promotion, and Microsoft Store certification with the authorized release process.

## Global Constraints

- Keep generic `ci-*` names and retain Windows ARM64 and macOS on the Mac.
- Match the specified stable or LTS OS versions and pin verified image sources.
- Record a 4–5 minute warm-job performance target and measure actual queue and execution times.
- Publish a beta only after every required platform job succeeds. Stable publication requires manual dispatch.

## Review Focus

- Verify that beta publication targets the triggering Git SHA even if main advances.
- Force a platform E2E failure and confirm that nothing publishes.
- Repeat a failed or partial beta build and check release tag identity and artifact completeness.
- Change one tool pin and check installation on a warm VM.
- Run two jobs consecutively and check workspace, test data, and signing cleanup.

## Task 1. Establish current Proxmox guests

- [ ] Authenticate the Debian, Ubuntu and Fedora images or package repositories with vendor signing keys.
- [ ] Patch `ci-linux` and prove the four runners reconnect after maintenance.
- [ ] Provision `ci-ubuntu` and `ci-fedora` with a minimal interactive desktop, SSH, QEMU Guest Agent and separate runner labels.
- [ ] Upgrade `ci-windows-x64` to Windows 11 26H2 and confirm the signed-in runner and guest agent reconnect after reboot.
- [ ] Run a real package and Electron test on both new Linux variants.

## Task 2. Warm the Apple silicon guests

- [ ] Update the macOS and Windows ARM64 base images and guest tools. Keep a warm desktop runner for each.
- [ ] Preload tool and dependency caches. Verify two consecutive jobs and a job after a guest restart.
- [ ] Measure warm, cold and dependent queue time on each placement.

## Task 3. Verify beta and stable publishing separately

- [ ] Add version and release-path regressions under `scripts/release`.
- [ ] Reuse `.github/workflows/release.yml` signing, checksums, and SBOMs for both channels.
- [ ] Build and test platform artifacts for the exact revision. Prove that missing or failing platform artifacts stop publication.
- [ ] Perform a branch packaging rehearsal, then verify main publishes a prerelease and stable uses manual dispatch.

## Task 4. Document proven developer setup

- [ ] Record the complete fresh VM setup and safe update steps for each hypervisor and OS.
- [ ] Include cache paths, runner permissions, job assignment, timing measurements and troubleshooting.
- [ ] Verify the runbook on a fresh guest and run repository governance checks.

# Desktop platforms and end-to-end tests in VMs Implementation Plan

**Implemented in part · 14 December 2026.** The [release run 49145625074](https://github.com/nasraldin/diwan/actions/runs/49145625074) passed desktop E2E on macOS, Linux ARM64, Ubuntu x64, Fedora x64, Windows x64 and Windows ARM64. This closes the x64 execution gap recorded below for DIW-888. See the [beta plan](2026-11-26-warm-ci-and-beta.md) for outstanding runner checks.

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** the desktop app builds and passes its end-to-end tests on macOS, Linux and Windows from now on, and those tests never run on the developer's own machine: they run in a fresh VM of the target OS, created with the right tool for the developer's OS.

**Plan status:** DIW-887–891 approved by the owner on 14 November 2026. The owner decided two points: Windows VMs use QEMU on every host (as [P11](2026-11-10-platform-expansion/03-isolated-execution.md#p11-deliver-windows-qemuwhpx-execution) does for execution environments), and Linux and Windows desktop builds start now, not after the macOS app is finished, to avoid a large port later. Nothing is built.

**Why now:** the desktop e2e runs on the developer's Mac today (it opens windows and rewrites screenshots, [16 §8](../../16-conventions.md#8-ci)), and the app supports only macOS: its vendor manifest has no Windows programs, and the control plane relies on POSIX process groups, `/bin/ps` and the macOS Keychain. Every macOS-only assumption added from here makes the Linux and Windows port larger.

## Global constraints

- **The developer's machine stays free.** `pnpm e2e` runs every test in a VM; running on the host needs an explicit `--host`. `pnpm verify` no longer runs the e2e.
- **The host folder is never mounted into a VM.** A snapshot of the working tree goes in; results (screenshots, logs, the test report) come out. Nothing in the VM writes to the checkout.
- **One tool per guest OS, chosen by the host:**

  | Host ↓ / guest → | macOS | Linux | Windows |
  |---|---|---|---|
  | macOS (Apple silicon) | Tart | QEMU (HVF) | QEMU (HVF), Windows 11 on Arm |
  | Linux | not possible (Apple licence) | QEMU (KVM) | QEMU (KVM) |
  | Windows | not possible | QEMU (WHPX) | QEMU (WHPX) |

  Hyper-V, UTM and Lima are not used. Tart is used only for macOS guests, which may run only on Apple hardware; Linux and Windows developers get macOS results from CI.
- **Base images are reproducible:** built by a script from images pinned by digest (or ISO by SHA-256), with tools at pinned versions. The image versions go in the test evidence. Windows needs a licensed or evaluation image; none is committed.
- **CI uses the same images** through the self-hosted runner on the owner's Mac (`.github/runners/macos/`, PR #67), one fresh VM per job. Jobs that run on one OS are named `<area> <check> (<os>)` ([16 §8](../../16-conventions.md#8-ci)): `desktop build (linux)`, `desktop e2e (windows)`.
- **The same tests on every OS.** A platform difference is a branch in the product with a test, never a test skipped on one OS without a task.
- No dependency is added without the task saying why.

## Order

```mermaid
flowchart LR
  T887["DIW-887<br/>pnpm e2e in a VM<br/>(macOS guest first)"]
  T891["DIW-891<br/>Linux and Windows<br/>QEMU base images"]
  T888["DIW-888<br/>desktop builds for<br/>Linux and Windows"]
  T889["DIW-889<br/>desktop runtime<br/>on Linux"]
  T890["DIW-890<br/>desktop runtime<br/>on Windows"]
  T887 --> T891
  T888 --> T889
  T888 --> T890
  T891 --> T889
  T891 --> T890
```

DIW-887 and DIW-888 can run in parallel. DIW-743 (cross-platform release evidence) and the [Notch](../../15-roadmap-and-tasks.md#diwan-notch-delivery-track) Linux and Windows work build on DIW-889 and DIW-890.

## DIW-887: `pnpm e2e` runs the desktop e2e in a VM

- [ ] **1.** Add `pnpm e2e [--os macos|linux|windows] [--keep] [--host]`: detects the host OS and architecture, refuses a guest the host cannot run (with the reason), and defaults to the host's own OS.
- [ ] **2.** A small provider seam (clone, boot, wait, run, copy in, copy out, delete; argument arrays, timeouts, bounded output) with the Tart provider for macOS guests. Linux and Windows guests are refused with the task that brings them (DIW-891): a QEMU provider without images could not be tested.
- [ ] **3.** Copy in a snapshot of the working tree (tracked and untracked, not ignored files); build and run in the guest with a package cache disk kept between runs; copy out `apps/desktop/e2e/screenshots`, the logs and the report.
- [ ] **4.** macOS guest first, from the CI base (`prepare-base.sh`), so local and CI runs match.
- [ ] **5.** `pnpm verify` stops running the e2e; update AGENTS.md §5, docs/16 §8 and the screenshot rule (DIW-751).
- **Evidence:** a run on the owner's Mac that leaves no window, process or file change on the host except the copied-out results; the refusal messages tested.

## DIW-888: desktop builds for Linux and Windows

Owner decisions (14 November 2026):

- **Windows x64 and arm64.** No official PostgreSQL build exists for Windows on Arm (PostgreSQL.org and EDB ship x64 only; `@embedded-postgres` has no `windows-arm64`). The arm64 app runs the x64 Postgres from `@embedded-postgres/windows-x64` under Windows 11's x64 emulation; everything else (Electron, Node.js, Temporal) is native arm64. Revisit when an official arm64 build appears.
- **The Windows port is written now; the Windows package is built on Windows.** A cross-build from Linux needs Wine for the `.exe` resources, so the Windows package is built and started in CI in the Windows VM from DIW-891, which follows DIW-888 directly.

- [x] **1.** Build targets: `darwin-arm64`, `linux-x64`, `linux-arm64`, `win32-x64`, `win32-arm64`. The vendor manifest gains the Windows programs (Temporal CLI, Node.js), each pinned by SHA-256; embedded Postgres for each target. `darwin-x64` (Intel Macs) is left out: macOS stays as it is, arm64 only, and adding Intel is a separate decision (a non-goal of the releases design, DIW-927).
- [x] **2.** electron-builder configuration per OS, unsigned in CI: Linux AppImage and `.deb`, Windows NSIS installer (formats confirmed against [P43](2026-11-10-platform-expansion/10-distributions-and-release.md)). macOS stays as it is.
- [x] **3.** CI jobs `desktop build (linux)` and `desktop build (windows)` on every change that reaches `@diwan/desktop`: Linux on the repository's Linux runners, Windows in a fresh Windows 11 VM per job (DIW-891's QEMU runner). The packages are built and listed, not kept: one run's (about 850 MB) exceeds a private repository's artefact storage on GitHub Free; Releases (DIW-927) are where packages are kept.
- **Evidence:** each target builds in CI; each package starts to its first window in its VM (the full e2e is DIW-889 and DIW-890). Done 16 November 2026: CI run 43771625879; the arm64 .deb (Ubuntu 24.04) and the arm64 installer (Windows 11) opened their first window in VMs. At that time x64 packages were build-only. DIW-929 later added x64 E2E coverage.

## DIW-889: desktop runtime on Linux

- [x] **1.** Process supervision and teardown without macOS-only calls: `/bin/ps` lookups and process groups checked on Linux (`/proc` where it is simpler), with the guard's tests on Linux.
- [x] **2.** Secrets through Electron `safeStorage` with libsecret; a refused or missing keyring fails closed with an owner-facing message (no plaintext fallback).
- [x] **3.** Paths by XDG; sign-in without Touch ID (password and recovery codes; passkeys where the platform offers them).
- [x] **4.** The e2e suite passes in the Ubuntu desktop VM; CI job `desktop e2e (linux)`. Linux's `ps` gives the same fields as macOS's, so supervision needed no change; the app e2e proves teardown (nothing left running).

## DIW-890: desktop runtime on Windows

- [ ] **1.** Process supervision with Job Objects instead of POSIX process groups and signals; teardown proven by test (nothing left running).
- [ ] **2.** Secrets through `safeStorage` (DPAPI); paths under `%LOCALAPPDATA%`; Windows Hello is a later task.
- [ ] **3.** The e2e suite passes in the Windows 11 VM; CI job `desktop e2e (windows)`.
- **Found so far (16 November 2026).** Tests over SSH run in session 0, which has no desktop: `pnpm e2e` now runs them in the logged-on session (a scheduled task with `/it`), and the e2e passes the app folder without a trailing backslash (which escaped the closing quote). With both, the app starts. What fails is the control plane:
  - `src/control-plane/lock.ts` has no win32 lock (a named pipe held by the process is Windows' equivalent of Linux's abstract socket);
  - `src/control-plane/processes.ts`, `guard.ts` and `test/helpers.ts` identify processes with `/bin/ps` (command line and start time): `Get-CimInstance Win32_Process` (CommandLine, CreationDate) or a native call;
  - teardown uses POSIX process groups and signals: Job Objects (native code), or a process-tree kill (`taskkill /T`), proven by the app e2e's "leaves nothing running";
  - the CI runner on Windows must start its runner in the desktop session too, so `desktop e2e (windows)` gets a desktop.

## DIW-891: Linux and Windows QEMU base images

- [x] **1.** Scripts that build an Ubuntu LTS desktop image (GNOME, Wayland) and a Windows 11 image for QEMU, from pinned sources, with Node.js from `.nvmrc`, pnpm, Git and a guest agent for run/copy.
- [x] **1a.** The QEMU provider for `pnpm e2e` (Linux and Windows guests; HVF, KVM or WHPX, and a clear error when acceleration is missing, never a silent software emulation), tested against these images.
- [x] **2.** The same images for local runs and for CI (the job runner gains Linux and Windows guests, each with its own runner labels): `scripts/e2e/ci-runner.mjs`, [`.github/runners/qemu`](../../../.github/runners/qemu/README.md).
- [x] **3.** Coordinate with DIW-711 and DIW-712, which build QEMU and libvirt providers for execution environments: share the image recipes, keep the test tool separate from the runner's providers. The recipes are exported modules (`scripts/e2e/ubuntu.mjs`, `windows.mjs`, `autounattend.mjs`) those tasks can import; the test tool stays in `scripts/e2e`.

## Risks

| Risk | Mitigation |
|---|---|
| Windows on Arm under QEMU (HVF) is slow or misses features the x64 build needs | `win32-x64` is built in CI and signed off on one real x64 PC before release (as the Notch plan does) |
| Linux desktop sessions differ (Wayland, X11, keyrings) | Name the tested sessions in the evidence ([P43](2026-11-10-platform-expansion/10-distributions-and-release.md)); start with GNOME on Wayland |
| The owner's Mac is the only CI machine for VMs | One VM at a time today; more VMs or a second machine when queue time matters |

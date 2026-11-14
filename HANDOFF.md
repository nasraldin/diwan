# HANDOFF — DIW-891 (QEMU images and provider for pnpm e2e)

Branch builds on DIW-887 (PR #69). Plan: docs/superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md.

## Done
- `scripts/e2e/qemu.mjs`: QEMU provider (HVF/KVM/WHPX, never emulated): qcow2 overlay per run, SSH on 127.0.0.1 with a per-image key and recorded host key (alias `diwan-e2e`), save (flatten), stop waits for exit, Windows mode (NVMe disk, ramfb, PowerShell via -EncodedCommand, raw cmd for binary stdin).
- `scripts/e2e/ubuntu.mjs`: Ubuntu 24.04 (release-20261017, pinned SHA-256, arm64/amd64) desktop image via cloud-init from a local HTTP seed; GNOME Wayland, autologin, no lock, libatomic1; proven by a second boot (first-boot result + gnome-shell running) before `ready`.
- `scripts/e2e/guests.mjs`: per-guest recipes (macOS, Linux, Windows PowerShell); run.mjs uses them; snapshot leaves out macOS AppleDouble files.
- `pnpm e2e --os linux`: end to end on the owner's Mac, 146 s cached (30 tests skipped: they are macOS-only until DIW-889).
- `scripts/e2e/windows.mjs` + `autounattend.mjs`: Windows 11 from the owner's ISO (Arm64 26H2 build 26300 and x64 25H2, SHA-256 recorded; never in the repo), virtio-win 0.1.302 (SHA-256 pinned at first download: upstream publishes none), startup.nsh to boot the USB CD, Down-arrow presses for "Press any key", LabConfig bypass, local `diwan` autologon, OpenSSH Server with the image key, then shutdown.
- Tool tests: 36/36.

## Windows (done on the owner's Mac)
- Fast first build: install media made once per ISO in ~32 s (`windows-media.mjs`: Pro exported and split into install.swm on a FAT32 image, wimlib + mtools), booted and read over NVMe under a throwaway overlay; 6 CPUs, 12 GB. Image from the ISO: 594 s in all (Setup 559 s), was ~1 h over USB.
- Image has OpenSSH 10.4 (pinned MSI) and the Visual C++ runtime (pinned; turbo.exe needs it); verified by boot + SSH + PowerShell as `diwan`.
- `pnpm e2e --os windows` end to end on DIW-888 + DIW-891 combined (local): 290 s with first preparation; 30 tests skipped (macOS-only until DIW-890).
- DIW-888's `package:win` built inside the VM: per-CPU NSIS installers.
- Needs DIW-888 (Windows vendor entries) merged first for `pnpm e2e --os windows` on main.

## CI runner (done on the owner's Mac)
- `scripts/e2e/ci-runner.mjs` (tests in `ci-runner.test.mjs`; tool tests 40/40): `prepare <windows|linux>` builds the runner base from the e2e image (Windows: Git for Windows 2.56.1 + Actions runner 2.338.2, SHA-256 pinned; 2 min 20 s); `serve <guest>` registers a JIT runner per job, runs it in a fresh clone (config on stdin over SSH), deletes clone and unused registration.
- Labels: Windows `self-hosted, Windows, ARM64`; Linux `self-hosted, ARM64, linux-desktop` (no `linux`, so container-runner jobs never land on it).
- `.github/runners/qemu/` README + launchd plist; installed as `com.diwan.qemu-runner.windows` on the owner's Mac; runner came online ("Listening for Jobs"). Linux service to install when DIW-889 adds a `linux-desktop` job.
- Known gap (documented): QEMU user networking reaches the host's localhost and LAN; Softnet has no QEMU equivalent without root. Same-repository code only.
- README documents the e2e tools (qemu, wimlib, mtools, 7-Zip off macOS, DIWAN_WINDOWS_ISO, DIWAN_WINDOWS_PRODUCT_KEY); docs/16 §8 and the plan updated.

## Next
1. Done: `desktop build (windows)` (PR #70) green on this runner (run 43652835492, 14 min 37 s); the service then deleted the clone and registered the next runner.
2. Merge order: #70 first, then this PR (`pnpm e2e --os windows` needs #70's Windows vendor entries). docs/15 DIW-891 → Implemented with the evidence; remove this file before merge.

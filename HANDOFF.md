# HANDOFF — DIW-891 (QEMU images and provider for pnpm e2e)

Branch builds on DIW-887 (PR #69). Plan: docs/superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md.

## Done
- `scripts/e2e/qemu.mjs`: QEMU provider (HVF/KVM/WHPX, never emulated): qcow2 overlay per run, SSH on 127.0.0.1 with a per-image key and recorded host key (alias `diwan-e2e`), save (flatten), stop waits for exit, Windows mode (NVMe disk, ramfb, PowerShell via -EncodedCommand, raw cmd for binary stdin).
- `scripts/e2e/ubuntu.mjs`: Ubuntu 24.04 (release-20261017, pinned SHA-256, arm64/amd64) desktop image via cloud-init from a local HTTP seed; GNOME Wayland, autologin, no lock, libatomic1; proven by a second boot (first-boot result + gnome-shell running) before `ready`.
- `scripts/e2e/guests.mjs`: per-guest recipes (macOS, Linux, Windows PowerShell); run.mjs uses them; snapshot leaves out macOS AppleDouble files.
- `pnpm e2e --os linux`: end to end on the owner's Mac, 146 s cached (30 tests skipped: they are macOS-only until DIW-889).
- `scripts/e2e/windows.mjs` + `autounattend.mjs`: Windows 11 from the owner's ISO (Arm64 26H2 build 26300 and x64 25H2, SHA-256 recorded; never in the repo), virtio-win 0.1.302 (SHA-256 pinned at first download: upstream publishes none), startup.nsh to boot the USB CD, Down-arrow presses for "Press any key", LabConfig bypass, local `diwan` autologon, OpenSSH Server with the image key, then shutdown.
- Tool tests: 36/36.

## In progress
- First Windows build (manual nudge: the firmware dropped to the UEFI shell before startup.nsh existed; typed the boot command via QMP; Setup running).

## Next
1. Windows build completes and passes its verification boot; `pnpm e2e --os windows` end to end.
2. `package:win` in the Windows VM (DIW-888's Windows build) and CI jobs for Linux/Windows VMs on the owner's Mac (job runner with QEMU guests and their own labels).
3. Docs: README, docs/16 §8, plan; docs/15 DIW-891 status.

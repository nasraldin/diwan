# HANDOFF — DIW-889 (desktop app on Linux)

Plan: docs/superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md (DIW-889); releases design and plan Task 1.

## Done
- The e2e suites run on Linux (skipped only on Windows until DIW-890).
- The test session gets what a GNOME login gives an app: `XDG_SESSION_TYPE`, `XDG_CURRENT_DESKTOP`, and XWayland's `XAUTHORITY` (found with `find`, so a missing file does not stop the script) — in `pnpm e2e` and the Linux CI runner.
- Ubuntu recipe 4: an open default keyring in the test image, so `safeStorage` never waits on GNOME's "Choose password for new keyring" (seen on screen in the VM, 16 Nov).
- Host tar `--no-xattrs`: no warning per file in Linux guests.

## Findings so far (first Linux runs)
- Windows open; the welcome screens, server checks and the WebAuthn origin test pass.
- The control plane waited in `loadOrCreateSecretKey` for the keyring dialog. On a real desktop the user answers it; if they cancel, the app must fail closed with a message (plan item 2).

## Next
1. Rerun `pnpm e2e --os linux` on recipe 4; fix what fails (process supervision, paths, sign-in without Touch ID).
2. A cancelled or missing keyring: fail closed with an owner-facing message; test it.
3. CI job `desktop e2e (linux)` and the Linux QEMU runner on the owner's Mac.
4. docs/15 DIW-889 status with evidence; CHANGELOG line.

## Open questions
- None.

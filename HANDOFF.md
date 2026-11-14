# HANDOFF — DIW-888 (desktop builds for Linux and Windows)

Plan: docs/superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md (PR #68). Owner decisions (14 Nov 2026): Windows x64 and arm64; Windows on Arm runs the x64 Postgres under emulation (no official arm64 build); the Windows port is written now, the Windows package is built in DIW-891's Windows VM.

## Done
- Vendor manifest: `win32-x64` and `win32-arm64` for Temporal 1.10.0 (`windows_*.tar.gz`) and Node.js 26.13.0 (`win-*.zip`), each pinned by the publisher's SHA-256 and the extracted program's SHA-256.
- `vendoredPath` names Windows programs `.exe`; extraction uses `tar -xf` (format detected: gzip anywhere, zip with bsdtar on macOS and Windows).
- Tests (`src/vendor/vendor.test.ts`): zip extraction (bsdtar hosts), `.exe` naming and members; 8/8 on macOS.
- Real check: all four Windows programs vendored from their release URLs through the built code; `file` reports PE32+ x86-64 and Aarch64.

- Postgres: `postgresPackage()` maps Windows (x64 and arm64) to `@embedded-postgres/windows-x64` with `.exe` programs; its postinstall allowed. Tested.
- electron-builder per OS (target from `--mac`/`--linux`/`--win`): vendors both CPUs of the target OS, refuses to package without that OS's Postgres packages, ships only the package's own Postgres; macOS signing/passkeys/minimum only for `--mac`; Linux AppImage + deb, Windows NSIS (per-user); artefacts `diwan-<version>-linux-<arch>.<ext>`, `diwan-<version>-windows-<arch>-setup.exe`. `package:linux`, `package:win` scripts; `homepage` added (deb needs it).
- On the owner's Mac: `package:linux` built all four Linux packages (AppImage + deb, x64 + arm64); each holds only its own Postgres and ELF programs of the right CPU. `package` (macOS) unchanged: darwin-arm64 only, minimum macOS 13.5, `codesign --verify --deep --strict` passes.
- CI: `desktop build (linux)` (Linux runners, `pnpm install --cpu=x64 --cpu=arm64`); the "reaches the desktop app" check is now `.github/scripts/desktop-affected.sh`, shared with `desktop e2e (macos)`. No artefact upload: ~850 MB per run exceeds a private repo's artefact storage.
- Docs: docs/13 (packaging, vendored programs, allowBuilds), docs/03 §2.7b layout, docs/16 §8.

- CI `desktop build (linux)` green (run 43579059410): AppImage + deb for x64 and arm64 built on the arm64 Linux runner.

- Windows package built in DIW-891's Windows 11 Arm64 VM (QEMU, owner's Mac; DIW-888 + DIW-891 combined locally): `package:win` exit 0 in 388 s; `diwan-0.0.0-windows-arm64-setup.exe` (201 MB) and `-x64-setup.exe` (213 MB); the arm64 package holds arm64 Temporal and Node.js and `@embedded-postgres/windows-x64`. A combined installer is no longer built (`buildUniversalInstaller: false`).

## Next
1. Done: CI `desktop build (windows)` green on DIW-891's QEMU Windows runner (run 43652835492, job 132625032143, 14 min 37 s): `diwan-0.0.0-windows-arm64-setup.exe` (200.8 MB) and `-x64-setup.exe` (213.5 MB).
2. Each package starts to its first window: Linux and Windows VMs (DIW-891), with DIW-889/890.
3. docs/15 DIW-888 status once #68 is merged.

## Open questions
- None yet.

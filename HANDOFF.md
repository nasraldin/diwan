# HANDOFF — DIW-888 (desktop builds for Linux and Windows)

Plan: docs/superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md (PR #68). Owner decisions (14 Nov 2026): Windows x64 and arm64; Windows on Arm runs the x64 Postgres under emulation (no official arm64 build); the Windows port is written now, the Windows package is built in DIW-891's Windows VM.

## Done
- Vendor manifest: `win32-x64` and `win32-arm64` for Temporal 1.10.0 (`windows_*.tar.gz`) and Node.js 26.13.0 (`win-*.zip`), each pinned by the publisher's SHA-256 and the extracted program's SHA-256.
- `vendoredPath` names Windows programs `.exe`; extraction uses `tar -xf` (format detected: gzip anywhere, zip with bsdtar on macOS and Windows).
- Tests (`src/vendor/vendor.test.ts`): zip extraction (bsdtar hosts), `.exe` naming and members; 8/8 on macOS.
- Real check: all four Windows programs vendored from their release URLs through the built code; `file` reports PE32+ x86-64 and Aarch64.

## Next
1. `@embedded-postgres/windows-x64` (catalog, `allowBuilds` if it has a script) and the Postgres path on Windows (`postgres.exe`, x64 on arm64 too).
2. electron-builder per OS: keep the macOS config; Linux AppImage + deb; Windows NSIS (x64, arm64). Mac-only parts (signing, passkeys, Mach-O minimum) only for `--mac`.
3. CI `desktop build (linux)` on the Linux runners (arm64 native; check x64 cross-packaging).
4. Docs: docs/13 §5 (vendored programs), docs/16 §8, docs/15 DIW-888 status.

## Open questions
- None yet.

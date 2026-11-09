# HANDOFF — DIW-107b Package the desktop app

Branch `diwan/DIW-107b-package-desktop` (from main a7777c8, merged with main 2985faa). AC (docs/15):
_Packaged app on a fresh macOS VM with no Homebrew/Node/Docker starts everything; restart-safe._

## Plan (as committed first)

Packaging with electron-builder (docs/13), vendored programs in `Resources/vendor`, guard +
`@diwan/server` + Postgres unpacked from the asar, ad-hoc signing; fresh-Mac evidence in a Tart VM;
review nits R13/R14 from DIW-107.

## Done

- **Packaging** `apps/desktop/electron-builder.config.mjs`, `pnpm turbo run package --filter @diwan/desktop`
  → `apps/desktop/release/mac-arm64/Diwan.app`. Layout in docs/03 §2.7b. `unpackedPath()`
  (`src/main/paths.ts`) maps the guard, the API entry and the Postgres binaries to `app.asar.unpacked`.
  Electron fuses set (no RunAsNode / NODE_OPTIONS / --inspect, asar-only + integrity, cookie encryption).
- **Per-program entitlements** (security review finding): `src/packaging/entitlements.ts` +
  `build/entitlements/*.plist`, wired through electron-builder's own signer. Developer ID build never has
  `disable-library-validation`; ad-hoc adds it only to the app/helpers and the Postgres programs. Each
  need was tested: Node aborts without `allow-jit`; ad-hoc Postgres fails dyld without DLV; Temporal runs
  with none. Table in docs/14 §5.
- **Fresh-Mac evidence**: `apps/desktop/scripts/fresh-mac-check.sh`, run on a fresh clone of
  `ghcr.io/cirruslabs/macos-tahoe-vanilla:26.6.2` (macOS 26.6.2, Gatekeeper turned on) → PASS
  (transcript in the PR). VM `diwan-107b-fresh` deleted afterwards; base image kept; `clenvra-ui` untouched.
- **Gatekeeper**: tested in a separate fresh VM — a download-quarantined ad-hoc copy is held at launch
  (stopped before dyld, no data folder); removing the quarantine afterwards does not free that copy;
  removing it before the first open works (ready). docs/14 §5.
- **R13** `records.ts`: regular files only; stale `<record>.<pid>.tmp` removed by the part's next pass.
  Tests `reapRecords and odd files in run/ (R13)` (seen failing first).
- **R14** docs/03 §2.7a + test `a record whose pid now runs something else (R14)`.
- electron-builder 26.18.0 (catalog, exact); `electron-winstaller: false` in allowBuilds (Windows-only script).

## Decisions

- Bundle id `io.github.nasraldin.diwan` (no domain named in the docs). Cost if wrong: change before the
  first notarised release; after it, Keychain items and preferences are tied to it.
- Whole `node_modules` unpacked (everything the vendored Node.js runs must be real files); asar keeps only
  the Electron main/preload/renderer.
- `grantFileProtocolExtraPrivileges` fuse left on: the window loads `file://…/app.asar/dist/renderer`
  and the IPC trust check compares that URL; turning it off needs a custom protocol (DIW-113's page).
- `mac` target `dir` only; a dmg/zip for distribution comes with the notarised build.

## Open questions / limitations

- One architecture per build (vendor CLI fetches the build Mac's platform).
- Ad-hoc Keychain access is bound to the build: each new ad-hoc build prompts once for "Diwan Safe
  Storage"; while that prompt is open, Quit waits (stop waits for the pending start). Developer ID removes it.
- No packaged-app test in CI (needs macOS + a GUI session + Keychain); the VM script is the check.

## Owner-only

- Developer ID Application certificate (`CSC_NAME`), notarisation credentials, then `notarize: true`.

## Review R1–R7 (coordinator, after an independent APPROVE) — fixed in 5b305dc

- R1/R2 script: fails on a bad signature; Node.js exactly allow-jit, Temporal none; scans all 146 Mach-O
  files for who lifts library validation (none allowed with a Team ID); after the SIGKILL restart checks
  key, one initdb, run/ = 2 live records, no .tmp.
- R3 `LSMinimumSystemVersion` = highest minos of vendored programs + Postgres (`src/packaging/macho.ts`,
  tested against otool) → 13.5.
- R4/R6 docs/03 §2.7b (file-protocol fuse + mitigations; unpacked parts rely on the code signature —
  tampering a guard file → `a sealed resource is missing or invalid`), docs/15 DIW-113 row.
- R5 `programSha256` pins; altered vendor copy → `VendorChecksumError`, package task fails.
- R7 `.turbo`, logs, tsbuildinfo excluded. CSC_LINK without CSC_NAME → packaging refuses (docs/14 §5).

## Verification

- `pnpm verify` at 5b305dc: 49/49 tasks; desktop 17 files / 123 tests.
- VM (final): hardened `fresh-mac-check.sh` on the build of 5b305dc (Diwan.zip sha256 `4d3a7be4…c2eaf9`) → `== PASS`; VM deleted.
- VM (earlier): `fresh-mac-check.sh` on the build of a8b8631 (Diwan.zip sha256 `548798845c31…cedac3`), fresh clone of
  `macos-tahoe-vanilla:26.6.2` with Gatekeeper on → `== PASS`. VM deleted afterwards.
- Review pass (fresh context): nothing blocking; 3 minor notes fixed in a8b8631 (unpack package.json for the
  guard's ESM, Intel arch name and zero-count grep in the script).

## Final state (coordinator, 2026-11-09)
- Review r1 APPROVE at c53b702 (minors R1–R7 fixed in 5b305dc); fix-verification APPROVE at 5c668a5. Fresh-VM `fresh-mac-check.sh` PASS on macos-tahoe-vanilla 26.6.2 (builder), reviewer rebuilt + inspected signatures/entitlements locally.
- Follow-up nits (non-blocking): N1 include Electron's own `Contents/MacOS/Diwan` minos in `minimumMacOS`; N2 docs/03 §2.7b wording "can be refused" for post-first-launch Gatekeeper checks.
- Owner-only: Developer ID cert (CSC_NAME) + notarisation credentials; confirm bundle id `io.github.nasraldin.diwan` before first notarised release.

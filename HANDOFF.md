# HANDOFF — DIW-107b Package the desktop app

Branch `diwan/DIW-107b-package-desktop` (from main a7777c8). AC (docs/15): *Packaged app on a fresh
macOS VM with no Homebrew/Node/Docker starts everything; restart-safe.*

## Plan

### Packaging (`apps/desktop`)
- **electron-builder** (named by docs/13 §1 Packaging) as an exact-pinned devDependency of
  `@diwan/desktop` (catalog entry). Install scripts: record what `strictDepBuilds` reports and set
  each in `allowBuilds` with a reason (docs/13 §6).
- `apps/desktop/electron-builder.config.*`: macOS `dir` target (the `.app`), arm64 + x64 by host.
  - `extraResources`: `vendor/<tool>/<version>/<platform>/` → `Contents/Resources/vendor/…`
    (the path `vendorRoot()` already uses when packaged).
  - `asarUnpack`: everything the vendored Node.js runs (it cannot read an asar):
    `dist/control-plane/**` (the guard), `node_modules/**` (`@diwan/server` and its closure,
    `@embedded-postgres/<platform>` binaries). The asar keeps the Electron main/preload/renderer.
  - Ad-hoc signing (`identity: "-"`), hardened runtime off (an ad-hoc signature has no team id,
    so library validation would refuse Electron's own frameworks). Every Mach-O in the bundle
    (vendored node/temporal, Postgres binaries and dylibs) gets signed by electron-builder's
    signer; verified with `codesign --verify --deep --strict`.
- `src/main/unpacked.ts`: maps a path inside `app.asar` to `app.asar.unpacked` for the guard,
  `@diwan/server/embedded` and the Postgres binaries (spawn cannot run a file inside an asar).
  Unit test.
- Scripts: `pnpm --filter @diwan/desktop package` = build + vendor + electron-builder.
- A packaged-app check (`test/packaged.test.ts`, runs only when `DIWAN_PACKAGED_APP` points at a
  built `.app`): launches the packaged binary with an empty `DIWAN_DATA_DIR`, waits for `ready`
  through the preload bridge, quits, relaunches, same ports/data, no orphans.

### Fresh-Mac evidence
- Tart: pull a vanilla macOS image (no Xcode/Homebrew), clone to `diwan-107b-fresh`, copy the
  `.app` in, prove `brew`/`node`/`docker` absent, launch with the default data folder, read
  `logs/control-plane.log` + `/v1/health`, quit, relaunch, same ports/data, no orphans. Delete the
  VM afterwards (keep the image). `clenvra-ui` is never touched.
- Quarantine: the ad-hoc app copied in gets `xattr -dr com.apple.quarantine`; record what the
  owner's notarised build removes.

### Review nits from DIW-107
- **R13** `records.ts`: the scan takes regular files only (a directory named like a record is
  skipped, not `rm`-ed); stale `<record>.<pid>.tmp` files of that part older than the recovery
  pass are removed. Tests in `src/control-plane/records.test.ts`, seen failing first.
- **R14** docs/03 §2.7a: a record is also removed when its pid now runs something else (reused
  pid, time-zone change, failed `ps` read) — the accepted fail-safe residual. Test asserting it.

### Docs
docs/03 §2.7a (packaging layout, R14), docs/13 (electron-builder pin, allowBuilds, packaging),
docs/14 (ad-hoc vs notarised), docs/15 row unchanged.

### Unknowns
- How electron-builder 26 collects a pnpm workspace's prod deps (`@diwan/server` is `workspace:*`)
  and whether it keeps the Postgres dylib symlinks — verified by inspecting the built `.app`.
- Keychain/safeStorage in a Tart VM GUI session launched over SSH.

## Done
- (nothing yet)

## Next
- R13/R14, then packaging.

## Decisions

## Open questions

## Owner-only
- Developer ID signing + notarisation (identity, Apple ID/app-specific password or API key).

# HANDOFF — DIW-927 (releases)

Design and plan: docs/superpowers/specs/2026-11-15-releases-changelog-and-user-guide-design.md, docs/superpowers/plans/2026-11-16-releases-changelog-and-user-guide.md (Tasks 4–6). Stacked on DIW-926 (PR #73); needs DIW-888 (PR #70) for `package:linux` and `package:win`.

## Done
- `scripts/release/version.mjs` (+ tests): `nextVersion`, `cutChangelog`, `releaseNotes`, `assetFor`; `prepare.mjs` and `notes.mjs` CLIs. Dry run on the real history: 0.0.0 → 0.1.0 over 178 titles.
- `apps/desktop/src/packaging/release-env.ts` (+ tests): bundle ID, notarise only with all three API values, passkey values handed on; `RELEASE=1` refuses unsigned or unnotarised.
- `.github/workflows/release.yml`: prepare (commit + tag), macOS (sign, notarise, staple app and DMG), Windows, Linux, publish (SHA256SUMS, CycloneDX SBOMs, notes). Runs only when the variable RELEASE_REPOSITORY names this repository. actionlint clean; zizmor not run locally (no PyPI access), CI runs it.
- `scripts/governance/release-secrets.mjs` (+ tests): signing secrets only in release.yml (case, toJSON, computed names, inherit).

## Next
1. After #70 merges: wire `releaseEnv` into electron-builder.config.mjs (appId, mac.notarize, passkey env), a `dmg` target with `<name>-<version>-macos-<arch>.dmg` when RELEASE=1.
2. Open the PR; CI green.
3. First release (plan Task 6 step 7) only after the owner has added the secrets and set RELEASE_REPOSITORY.

## Open questions
- None.

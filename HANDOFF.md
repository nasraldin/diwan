# HANDOFF — DIW-927 (releases)

Design and plan: docs/superpowers/specs/2026-11-15-releases-changelog-and-user-guide-design.md, docs/superpowers/plans/2026-11-16-releases-changelog-and-user-guide.md (Tasks 4–6). Built on main (DIW-926 #79 and DIW-888 #70 merged).

## Done
- `scripts/release/version.mjs` (+ tests): `nextVersion`, `cutChangelog`, `releaseNotes`, `assetFor`; `prepare.mjs` and `notes.mjs` CLIs. Dry run on the real history: 0.0.0 → 0.1.0 over 178 titles.
- `apps/desktop/src/packaging/release-env.ts` (+ tests): bundle ID, notarise only with all three API values, passkey values handed on; `RELEASE=1` refuses unsigned or unnotarised.
- Wired into `electron-builder.config.mjs` (bundle ID, a DMG when `RELEASE=1`, notarisation, passkey values).
- docs/16 §8: how releases work and how the owner turns them on.
- `.github/workflows/release.yml`: prepare (commit + tag), macOS (sign, notarise, staple app and DMG), Windows, Linux, publish (SHA256SUMS, CycloneDX SBOMs, notes). Runs only when the variable RELEASE_REPOSITORY names this repository. actionlint clean; zizmor not run locally (no PyPI access), CI runs it.
- `scripts/governance/release-secrets.mjs` (+ tests): signing secrets only in release.yml (case, toJSON, computed names, inherit).

## Next
1. CI green on the PR; independent review; remove this file before merge.
2. The first release (plan Task 6 step 7) only after the owner has added the secrets and variables (docs/16 §8) and said go: `workflow_dispatch` publishes 0.1.0.

## Open questions
- None.

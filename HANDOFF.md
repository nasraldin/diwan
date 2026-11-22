# HANDOFF — DIW-1013

Branch: `feat/DIW-1013-go-check-fixture`

## Done
- `scripts/go/check.mjs` host build writes main-package binaries to a temp dir (`-o <tmpdir>/`), so single-main fixtures no longer drop `fixture` into the source tree.
- Library-only modules still use `go build ./...` (no `-o`).
- Test: `scripts/go/check.test.mjs` › "does not leave a binary in a single-main module after the build step (DIW-1013)" — passed (9/9 in that file).
- docs/15 and CHANGELOG updated.

## Next
- Open PR, replace CHANGELOG `#PR` with the real number, wait for verify, remove this file before merge.

## Out of scope
- Renovate otel PRs #95/#96 (Temporal / otel/log incompatibility).
- DIW-959 / DIW-966 (separate worktrees).

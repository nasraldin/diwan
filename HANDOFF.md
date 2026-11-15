# HANDOFF — DIW-892 (changelog and its pull-request check)

Design: docs/superpowers/specs/2026-11-15-releases-changelog-and-user-guide-design.md (approved by the owner, 16 November 2026). Plan: docs/superpowers/plans/2026-11-16-releases-changelog-and-user-guide.md (Task 0 and Task 3 are this PR).

## Done
- Design and plan; docs/15 rows DIW-892 to DIW-895.
- `CHANGELOG.md`: the history (PRs #1–#71) under Unreleased, by Keep a Changelog heading and area; the first release cuts it into 0.1.0.
- `scripts/governance/pull-request.mjs` (+ tests): `releaseType`, `unreleasedLines`, `waiver`, `checkChangelog`; run by `check.mjs` when CI sets `PR_TITLE`, `PR_BODY`, `PR_BASE` (verify job, through env).
- docs/16 §2: Conventional PR titles; the changelog rule. AGENTS.md and the PR template say the same.

## Next
1. CI green; remove this file before merge.
2. Then DIW-889/890 (plan Tasks 1–2), DIW-893 (Tasks 4–6), DIW-894 (Task 7).

## Decisions
- No product name in anything new (owner, 16 Nov): names are generic; product name, bundle ID and RP ID are values.
- PR builds keep no packages: one run's (~850 MB) exceeds a private repository's artefact storage.

## Open questions
- None.

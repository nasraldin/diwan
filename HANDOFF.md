# Handoff — PR #33 Git compatibility review

## Task and decision

Owner requested investigating and fixing PR #33’s remaining blockers. Review of
`0a9e840` found that checkout uses `--attr-source`, introduced in Git 2.41, while
the tool scan still accepted 2.40. The owner explicitly approved raising the
minimum to Git 2.41. This is an unplanned security-fix follow-up without a task key.

## Done

- Reviewed R1–R4 implementation and the documented DIW-402 limitation.
- Kept a separate checkout to avoid modifying another agent’s working files.
- Advanced to `6966e75`, which includes the other agent’s final handoff removal.
- Added tool-scan boundary tests for 2.40.9 (outdated) and 2.41.0 (ready).
- Raised `MIN_GIT_VERSION` to 2.41 and updated matching architecture, lifecycle,
  domain-model and contract documentation.

## Evidence

- Existing runner suite at `0a9e840`: 12 test files, 130 tests passed.
- Before the fix, the new `checkout attribute-source boundary` test failed:
  Git 2.40.9 was reported `ready`, expected `outdated`; 2.41.0 passed.
- Git versioned source: `v2.40.0/git.c` does not recognise `--attr-source`, while
  `v2.41.0/git.c` does (https://github.com/git/git/blob/v2.41.0/git.c).
- Post-fix runner suite: 12 test files, 132 tests passed.
- Runner lint and type-check passed; Prettier and diff whitespace checks passed.
- The focused scan file passed all 6 tests after the fix.

## Remaining limitations and next

- R3’s concurrent settings race is not closed by a post-call fingerprint check.
  DIW-402 must enforce isolation from shared Git settings, hooks and attributes.
- PR #33 was merged by another workflow as `9df047c` while this review was in
  progress. Rebased the compatibility fix onto that main commit (tree unchanged)
  and opened https://github.com/nasraldin/diwan/pull/42.
- CI verify and Swift checks passed on the final code commit. Verify initially
  failed in an unrelated desktop Temporal restart integration test and passed on
  rerun without code changes.
- Independent reviewer found no issues with the version boundary, tests or docs.
- Final state: compatibility fix ready for merge; remove this root handoff in the
  next commit, preserving its evidence in branch history. No merge was requested.

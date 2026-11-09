# HANDOFF — ci/affected-only

Owner-requested CI change (no task key; `.github/workflows/**` authorised for this task only).
PR title: `ci: run only the checks a change needs`.

## Problem

Every PR runs the whole CI: install, `turbo run build lint typecheck test` for all 13 workspaces
and the Swift container job (about 2 minutes, a third of it pulling the image), even for a
docs-only PR. That spends the owner's private-repo Actions minutes.

## Plan

1. `ci.yml` — new first job `changes` (plain `git`, no third-party action). On a pull request the
   checkout is GitHub's merge commit, so its first parent is exactly the base the PR is merged
   into: `HEAD^1..HEAD` is what the PR changes. `fetch-depth: 2` is enough. Outputs:
   - `scope` — `affected` on a pull request whose change is known and leaves `ci.yml` alone;
     otherwise `all` (push to `main`, `ci.yml` changed, checkout not a merge commit).
   - `swift` — `false` only when the change is known and touches neither
     `packages/contracts/**` nor `ci.yml` (push: known only when `HEAD^1` is
     `github.event.before`, so no extra fetch with credentials is needed).
   - Runs on `ubuntu-slim` (1 CPU, $0.002/min vs $0.006/min; git 2.56 and bash in the image).
2. `verify` — always `pnpm format:check`; then `turbo run build lint typecheck test`, with
   `--affected` on pull requests (`TURBO_SCM_BASE=HEAD^1`, `TURBO_SCM_HEAD=HEAD`, set
   explicitly), without it when `full`.
3. Truthful Turborepo inputs (turbo 2.11.10 `--affected` is package-level by default: a change
   outside every package, such as `docs/glossary.md`, selects nothing — measured, 0 tasks):
   - `futureFlags.affectedUsingTaskInputs: true` so `--affected` follows each task's `inputs`
     (glossary change then selects `@diwan/i18n#test` — measured).
   - `pnpm-workspace.yaml` into `globalDependencies` (catalog, `allowBuilds`, overrides change
     what gets installed; measured 0 tasks without it).
   - `apps/desktop` test input `$TURBO_ROOT$/deploy/**` (the Compose integration test reads
     `deploy/docker-compose.yaml` and builds `deploy/server/Dockerfile`).
   - Already declared: `packages/i18n` test reads `docs/glossary.md`; `.nvmrc` (read by the
     desktop vendor test) is a global dependency.
4. `swift-client` — `needs: changes`, job-level `if: needs.changes.outputs.swift == 'true'`
   (a skipped job reports success, so it can still become a required check).
5. Keep concurrency, pinned SHAs, `permissions: contents: read`, timeouts. `swift-tokens.yml`
   untouched.
6. Document the rule in docs/16 (new §7 CI) and docs/13 where it names the CI jobs.

## Evidence plan

- `turbo run build lint typecheck test --affected --dry-run=json` against throwaway commits for:
  docs-only, glossary, one package, contracts, root config, deploy, pnpm-workspace.
- The PR itself changes `ci.yml`, so it runs full CI; job timings from `gh run view`.
- `pnpm verify` locally.

## Decisions

- No hand-written `code` path list in YAML: Turborepo's `inputs` are the one source of truth for
  what a task reads. A second list in the workflow would drift (it would have to know that
  `docs/glossary.md` is code). With `--affected` a docs-only PR selects 0 tasks in about a second.

- Root `package.json` added to `globalDependencies`: turbo 2.11.10 did **not** select any task
  for an `engines` or `scripts` edit of the root `package.json` (measured, 0 tasks), despite the
  docs' callout. With it declared: 52 tasks.
- `verify` and `swift client` have `if: !cancelled()`: if `changes` fails they still run, in full
  (empty outputs mean `all` / run). Otherwise a failed `changes` would leave a required `verify`
  skipped, and GitHub counts a skipped required check as passed.
- `git diff --no-renames` so a file moved out of `packages/contracts/` still counts.
- `deploy/**` as a desktop test input: the Compose test runs only with `DIWAN_COMPOSE_TEST=1`
  (not in CI), so in CI this costs a desktop test run on rare deploy PRs; without it a local
  `DIWAN_COMPOSE_TEST=1` run would hit a stale cache after a deploy change.
- Brief said Prettier covers Markdown: it does not (`.prettierignore` has `*.md` and `docs/`).
  `format:check` still always runs (cheap); a docs-only PR is checked by nothing else, as before.

## Done

- `turbo.json`: `futureFlags.affectedUsingTaskInputs`, `package.json` + `pnpm-workspace.yaml` in
  `globalDependencies`; `apps/desktop/turbo.json` test inputs `$TURBO_ROOT$/deploy/**`.
- `ci.yml`: `changes` job; `verify` uses `--affected` on PRs; `swift client` gated by `if:`.
- docs/16 §8 CI, docs/13 Swift line.
- Probes (`turbo run build lint typecheck test --affected --dry-run=json`, base = parent commit
  with this branch's turbo.json; full run = 52 tasks):
  - docs-only (README.md, docs/14): 0 tasks
  - docs/glossary.md: 3 (`@diwan/i18n#test` + the builds it needs) — was 0 before the flag
  - one package (packages/policy/src/index.ts): 5 (policy build/lint/test/typecheck)
  - test-only (packages/policy/src/index.test.ts): 4 (no build)
  - contracts (packages/contracts/src/index.ts): 25 (contracts + adapters, desktop, i18n,
    runner, server)
  - tsconfig.base.json / pnpm-workspace.yaml / root package.json / pnpm-lock.yaml: 52
  - .prettierrc.json, ci.yml: 0 (format:check always runs; ci.yml forces `all`)
  - deploy/docker-compose.yaml: 8 (`@diwan/desktop#test` + its builds)
  - depth-2 clone of a simulated merge commit: `--affected` works (glossary → i18n only)
- This branch vs main: 52 tasks (turbo.json changed).

- PR #38 opened. Real runs (throwaway draft PRs #39–#41 based on this branch, now closed):
  | Case | changes | verify (turbo step) | swift client |
  | --- | --- | --- | --- |
  | #38 itself (ci.yml + turbo.json → all) | 16 s | 311 s (280 s, 49 tasks) | 127 s |
  | docs-only (README.md), #39 | 10 s | 32 s (0 s, 0 tasks) | skipped |
  | one package (packages/policy), #40 | 19 s | 34 s (2 s, 4 tasks) | skipped |
  | contracts (packages/contracts/src), #41 | 11 s | 259 s (222 s, 24 tasks) | 124 s |
- Merged origin/main 25bd950 (#33 runner git hardening, #36 packages/policy). No new
  out-of-package reads. Re-probed on the merged tree: docs 0, glossary 3, policy src 7 (policy now
  depends on contracts + i18n, so their builds), policy test-helper 6 (no build), contracts 29
  (now includes policy), tsconfig.base 52, deploy 8; branch vs main 52.
- `pnpm verify` on the merged tree: `Tasks: 49 successful, 49 total`, exit 0.

- Merged origin/main f6629e9 (#37): docs/16 §7 is Licence, CI is now §8 (refs in ci.yml,
  docs/13, CONTRIBUTING step 5 updated). Commits signed off from here (`git commit -s`).
  `pnpm verify`: `Tasks: 49 successful, 49 total`, exit 0. Branch vs main: 52 tasks.

- Codex review (at 9955a70), fixed:
  - R1: `git diff --name-only` quotes non-ASCII names (`"packages/contracts/\330\271…"`), so
    `grep '^packages/contracts/'` missed them and skipped Swift (reproduced locally). The decision
    moved to `.github/scripts/ci-changes.sh`: `git diff -z --no-renames`, read with
    `while IFS= read -r -d ''`, matched with `case`. `ci-changes.test.sh` (15 cases: non-ASCII,
    space, newline, newline faking a contracts path, moves out of / into contracts, ci.yml and
    script changes, non-merge checkout, push known/unknown) runs in the changes job. Against the
    old line-based parsing it fails 3 cases (non-ASCII, newline, move-out).
  - R2: verify and swift client trust the outputs only when `needs.changes.result == 'success'`;
    outputs are written last and the summary cannot fail the step.

## Next

- Independent review; coordinator removes HANDOFF.md and merges.

## Open questions

- None.

## Final state (coordinator, 2026-11-09)
- Codex r1 CHANGES REQUIRED (R1 quoted non-ASCII names skip Swift; R2 stale outputs) → r2 APPROVE at 9f008e6. Main 8f49f52 (DIW-113) merged in; coordinator checked new cross-package reads (tsconfig.base.json global, deploy/** declared, server drizzle journal via dependency). ci-changes.test.sh 15/15; dry-run selects 52 on this branch (ci.yml changed → full).
- Owner decision pending: make `verify` and `swift client` required checks once public (both report success when skipped).

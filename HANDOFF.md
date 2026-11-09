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
   - `full` — run everything: push to `main`, `ci.yml` changed, or the checkout is not a merge
     commit (fail safe).
   - `swift` — run the Swift client job: `full`, or anything under `packages/contracts/**`
     (push: compared with `github.event.before`; if that commit cannot be fetched, run).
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

## Done

## Next

## Open questions

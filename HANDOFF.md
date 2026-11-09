# HANDOFF — fix/runner-git-untrusted-worktree

Unplanned security fix (no task key, docs/16 §2). Finding: automated security review, MEDIUM —
command execution via agent-controlled git config / sandbox escape in `apps/runner/src/runs.ts`
(merged with DIW-108, PR #29). The runner ran git inside the agent's worktree with the runner's
whole environment, so the agent could redirect git (the worktree's `.git` file, repo config,
`.gitattributes`) and make the **runner** run agent-chosen programs with the runner's environment.

## Plan

Rule: **the runner treats the worktree as untrusted input to git.**

### Git used: 2.56.0 (Homebrew); minimum supported 2.40 (`MIN_GIT_VERSION`)
Every flag below is checked against the git-config / git docs of 2.56 and the behaviour is
reproduced with real git in the regression tests.

### Audit of every git call (before the fix)
| Where | Call | Runs in |
|---|---|---|
| home.ts `git()` helper | env `{...process.env}` | — |
| home.ts prepareWorktree | `rev-parse --is-inside-work-tree` (raw runProgram, process.env) | main clone |
| home.ts prepareWorktree | `worktree list --porcelain`, `worktree prune`, `worktree add [-b]` | main clone |
| home.ts prepareWorktree / resolveBase | `show-ref --verify --quiet` ×3 (raw runProgram) | main clone |
| runs.ts launch | `rev-parse HEAD` (baseline) | **sandbox** |
| runs.ts checkpoint | `status --porcelain`, `config --get user.email` (raw), `add --all`, `commit --no-verify`, `rev-parse HEAD` | **sandbox** |
| runs.ts handoffUpdated | `cat-file -s`, `diff --quiet` (raw runProgram) | **sandbox** |
| scan.ts | `git --version` | runner cwd, no repo: not affected (no config-driven execution) |
| packages/adapters | no git | — |

### Design
- New `apps/runner/src/git.ts`: `HardenedGit` — the only way the runner runs git.
  - Explicit `--git-dir` and `--work-tree` on every call, from the runner's records: the main
    clone's `.git` (must be a real directory) or the sandbox's admin dir
    `<mainClone>/.git/worktrees/<name>`, found at prepare time from the main clone's registry
    (its `gitdir` back-link), never from the worktree's `.git` file.
  - Sandbox check before every call: worktree `.git` is a regular file (lstat, no link) whose
    content is exactly `gitdir: <adminDir>` (absolute or the relative form); admin dir is a real
    directory whose `gitdir` points back at `<workdir>/.git` and whose `commondir` points at the
    main clone's `.git`. Otherwise `UntrustedSandboxError` (a `WorktreeError`), run failure code
    `GIT_REFUSED`, not retryable, message says what to do.
  - Minimal env: `PATH`, `HOME`/`XDG_CONFIG_HOME` → runner-owned empty `.diwan/cache/git-home`,
    `LC_ALL=C`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=<devNull>`, `GIT_ATTR_NOSYSTEM=1`,
    `GIT_TERMINAL_PROMPT=0`, `GIT_NO_LAZY_FETCH=1`, `GIT_NO_REPLACE_OBJECTS=1`, and overrides as
    `GIT_CONFIG_COUNT/KEY_n/VALUE_n` (command scope = highest precedence; exact key names, so
    odd subsection names can't break `-c` parsing).
  - Static overrides: `core.fsmonitor=false`, `core.hooksPath=<devNull>`, `core.pager=cat`,
    `core.editor=false`, `core.attributesFile=<devNull>`, `diff.external=`,
    `commit.gpgSign=false`, `gc.auto=0`, `maintenance.auto=false`, `submodule.recurse=false`,
    `diff.ignoreSubmodules=all`, `status.submoduleSummary=false`, `protocol.allow=never`,
    `color.ui=false`, `worktree.useRelativePaths=false`; plus `--no-pager` and per-command
    `--no-ext-diff --no-textconv`, `--no-verify --no-gpg-sign`, `--ignore-submodules=all`.
  - Dynamic overrides: before each call, `git config --list --show-scope -z --includes` (same
    git-dir/env, so the same files and includes git will read) and every driver key it defines
    outside command scope — `filter.<d>.clean|smudge|process`, `diff.<d>.textconv|command`,
    `merge.<d>.driver` — is overridden to empty (verified: an empty value disables the driver).
  - Checkpoint correctness: drivers never run, so a changed path with a `filter` attribute (Git
    LFS) would be committed raw. `check-attr filter` on the changed paths; if any is set, the
    checkpoint is refused (`CHECKPOINT_FAILED`, actionable message) instead of committing wrong
    content.
  - Owner identity and global excludes: read as *values* from the owner's global config
    (`git config --global --get`, nothing executed), passed as overrides.
- home.ts / runs.ts: every call site moves to `HardenedGit`; the old `git()` helper is removed.

### Tests (real git, written first and seen failing)
- (a) agent rewrites `.git` to an attacker gitdir with `core.fsmonitor` → marker not written,
  run fails `GIT_REFUSED`.
- (b) attacker `.gitattributes` + filter driver in config git reads (worktree config via
  `extensions.worktreeConfig` + `include.path`) → not executed.
- (c) `core.hooksPath`, default hooks, `diff.external`, textconv → not executed; checkpoint ok.
- (d) env leak: a PATH-wrapper `git` records its env → no runner-only variable, HOME is the
  runner-owned folder.
- Layout: `.git` symlink, changed content, changed `commondir` → refused; prepareWorktree of a
  tampered registered sandbox → `UntrustedSandboxError`.

### Docs
docs/14 threat table (new row), docs/03 §2.4 run lifecycle + §2.5 failure codes. ADR-0015 is
about runner identity and the channel: not affected.

## Plan — review round (R1–R4, coordinator status comment on PR #33)

Defensive changes only, each with an ordinary regression test.
1. Merge origin/main (27194ff); `pnpm verify --force` green. **Done** (5c6b287).
2. **R1 worktree creation:** `git worktree add --no-checkout`, then the files are written by the
   sandbox's own `HardenedGit` (`reset --hard` with the sandbox's git-dir), so its settings, its
   driver turn-off and its layout check apply to the checkout too. Test: the checkout goes
   through `HardenedGit` on the sandbox target; a filter driver defined only through an
   `includeIf "onbranch:diwan/**"` include is not used while the sandbox is created.
3. **R2 transports:** `GIT_ALLOW_PROTOCOL=` (empty list) in the runner's Git environment:
   git(1) "behave as if protocol.allow is set to never, and each of the listed protocols has
   protocol.<name>.allow set to always (overriding any existing configuration)"; checked with git
   2.56 that the empty list refuses `file` even with `-c protocol.file.allow=always`. Keep
   `GIT_NO_LAZY_FETCH=1`. Tests: environment unit test; a partial clone's missing object is not
   fetched.
4. **R3 narrower window:** right before each call, driver names from the settings listing *and*
   from the `filter`/`diff`/`merge` attributes of the paths the call touches are turned off at
   command scope; after the call the listing and those attributes are read again and a change
   fails the run (`GitSettingsChangedError` → `GIT_CHANGED`, not retryable). docs/14 and docs/03
   state that a concurrent agent can still race this until DIW-402; docs/15 DIW-402 row gets the
   requirement that agents can't write the shared gitdir's `config`, `config.worktree`, `info/`,
   `hooks/`.
5. **R4 docs:** docs/14 and docs/03 say exactly what is and isn't covered.

### Review round — done
- R1 (c1b8a96): `worktree add --no-checkout` (+ `--no-track` since aa695b4), files written by the
  sandbox's `HardenedGit` (`reset --hard --quiet --no-recurse-submodules`, `paths: "all"`,
  `attributesFrom: "HEAD"`); a failed checkout removes the sandbox (or says to delete it); a
  registered sandbox with no index (start stopped midway) gets its files on reuse. Tests
  (git.test.ts › sandbox creation): `writes the sandbox's files through the sandbox's
  HardenedGit`, `never runs a filter driver included only for the sandbox's branch` (both seen
  failing first, the second with the payload marker written), `writes the files of a sandbox an
  earlier start left without them`.
- R2 (359c4a6): `GIT_ALLOW_PROTOCOL=""`, `GIT_NO_LAZY_FETCH=1` kept. Tests (git.test.ts ›
  transports): environment; `doesn't fetch an object missing from a partial clone`; `refuses
  every transport, even one the repository allows` (fetch succeeded before the fix).
- R3 (aa695b4): `GitCall.paths` / `attributesFrom`; `snapshot()` collects driver keys from the
  listing and from `check-attr filter diff merge` (batches of 5000 paths), fingerprints both
  (sha256); after the call the layout check and the fingerprint run again →
  `GitSettingsChangedError` → `GIT_CHANGED` (not retryable). Call sites: checkout `all`/HEAD,
  status/add/commit `all`, handoff diff `["HANDOFF.md"]`. Tests: git.test.ts › settings or
  attributes that change during a call (3); runs.test.ts › `(e) settings that change while the
  checkpoint runs Git fail the run (GIT_CHANGED)`. The attribute test was seen failing with the
  attribute-derived turn-off disabled.
- R3/R4 docs: docs/14 §2 row rewritten (*Covered* / *Not covered (DIW-402)*), docs/03 run
  lifecycle + failure codes, docs/15 DIW-402 row.

## Done
- `apps/runner/src/git.ts`: `HardenedGit` (+ `UntrustedSandboxError`, `GitFilterError`,
  `ownerGitDefaults`); `WorktreeError` moved here (re-exported from home.ts).
- Every git call in home.ts (main clone) and runs.ts (sandbox) moved to it; old `git()` helper
  and raw `runProgram("git", …)` calls removed. scan.ts `git --version` unchanged (no repo).
- New run failure code `GIT_REFUSED` (not retryable).
- Tests: runs.test.ts "the worktree is untrusted input to git" (a)–(d), seen failing first on
  2985faa (commit `test(runner): reproduce …`); git.test.ts (10 tests: layout, drivers by any
  name incl. `=` in the name, fsmonitor/hooks/pager incl. `config.worktree`, filter refusal,
  prepareWorktree refusal).
- Docs: docs/14 §2 threat row; docs/03 §2.4 run lifecycle and §2.5 failure codes.

## Next
- Coordinator review; then remove HANDOFF.md before merge.

- Review notes on aa695b4 (coordinator): (1) no skip list any more: every `check-attr` value
  is turned off as `<attr>.<value>.<role>` (test: `turns off drivers named like Git's own states
  and built-in drivers too`); (2) the after-snapshot re-lists the paths and a new one counts as a
  change (test: `fails when a path appears during the call`). Both seen failing on aa695b4.
- Approval notes on 2d67189 (coordinator): N1 `attr.tree=` locked at command scope (empty is
  ignored, checked with 2.56) and calls with `attributesFrom` get `--attr-source`, so Git and
  the runner's `check-attr --source` read the same attributes; N2 a reused sandbox with no index
  is filled in only if it holds nothing but `.git`, else `UnfinishedSandboxError` (folder kept,
  nothing reset or removed); perf: one `check-attr --stdin` per snapshot (no batches). Tests:
  `keeps files in a sandbox an earlier start left without Git's files, and refuses it`, attribute
  sources › `ignores a repository's attr.tree…`, `gives Git the tree a call reads its attributes
  from`; all three seen failing on 2d67189.

## Decisions
- **Checkpoint staging stays on `add`/`commit` behind the snapshot, not plumbing** (review note
  2, "better" option). Plumbing (`hash-object --no-filters -w` + `update-index --index-info` +
  `write-tree`/`commit-tree`) would avoid drivers by construction, but needs the runner to
  reproduce what `add --all` does: modes, executable bits, symlinks, deletions, renames,
  `core.autocrlf`/`eol` conversion (which `--no-filters` also skips), ignore rules and the index
  refresh; `status` before it can still run a clean filter on a stat-dirty file, so the snapshot
  would be needed anyway. Too large and risky for this fix; proposed as a follow-up. Cost if
  wrong: the checkpoint stays exposed to the DIW-402 race described in docs/14.
- **`GIT_CHANGED` is not retryable**: a change during a call most likely comes from an agent; the
  owner should look before retrying. Cost if wrong: a coincidental owner `git config` edit fails a
  run that a retry would have fixed.
- **`--no-track` for new sandbox branches**: creating a branch from `origin/<base>` would write
  `branch.<name>.*` settings, which the after-call check would read as a change. Cost: the
  sandbox branch has no upstream (nothing in the runner uses one; pushing sets its own).
- **`paths: "all"` for status/add/commit**: they can run a clean filter on any stat-dirty
  tracked file, not only the changed ones. Cost: two extra Git calls per batch of 5000 paths on
  each of those calls.
- **Turn drivers off by name rather than refuse repos that define them.** Verified with git
  2.56 that an empty `filter.<d>.clean/smudge/process` (command scope) disables the driver for
  add and checkout. Refusing would block every repo with `git lfs install --local`. Cost if
  wrong: a driver key shape not in the list runs (list follows git-config(1) and gitattributes(5)).
- **Refuse a checkpoint that needs a filter** (`CHECKPOINT_FAILED`, retryable) instead of
  committing raw content. Cost: LFS repos must commit LFS files during the run.
- **No global/system config at all**; identity and global ignore file read as values. Cost: owner
  global settings that changed checkpoint behaviour (e.g. `core.autocrlf` in global) no longer
  apply to checkpoints.
- **Accept both `gitdir:` spellings** (absolute or the relative form) computed from the runner's
  records, since owners may set `worktree.useRelativePaths`; new sandboxes are created absolute.
- No ADR: ADR-0015 is identity/channel; this is a runner rule documented in docs/03 and docs/14.

## Open questions
- None. Follow-up proposal: an owner-approved filter allow-list (e.g. `git-lfs` at a fixed
  path) so LFS sandboxes get real content.

## Verification
- Approval notes round (N1, N2, perf): `pnpm verify --force` → `Tasks: 49 successful, 49 total`;
  runner `Tests 130 passed (130)`, desktop `137 passed | 11 skipped`.
- Review round, head 55bb1c6 (origin/main 27194ff merged): `pnpm verify --force` →
  `Tasks: 49 successful, 49 total`; runner `Tests 127 passed (127)`. One earlier run had the
  desktop e2e (`e2e/app.e2e.test.ts`, control plane `start_failed`) fail once; it passed on the
  next full run with no desktop change (likely a port/timing flake with other agents running).
- `pnpm verify` on the branch (origin/main 2985faa already merged): `Tasks: 49 successful, 49 total`.
- Runner: `Test Files 11 passed (11)`, `Tests 113 passed (113)`.
- Fail-first on the old runner: (a)–(c) `expected '<marker path…>' to be ''` (payload ran),
  (d) `expected 'MODE=test…' not to contain 'runner-only-value-7f3a'`.

## Final state (coordinator, 2026-11-09)
- Review history: r1 (7f8152f) CHANGES REQUIRED R1–R4 → fix builder stopped by platform safeguards ([cyber]) → one narrow defensive attempt completed → verify review APPROVE at 2d67189 → nits N1 (attr.tree / --attr-source), N2 (never destroy work on reuse), perf (single check-attr --stdin) at 0a9e840. Coordinator uncached runner tests at 0a9e840: 130 passed. CI green.
- Not covered (tracked for DIW-402, docs/14 §2): a concurrent same-user process can still race the window between the runner's read and git's read; DIW-402's sandbox must deny agent writes to the shared gitdir's config, config.worktree, info/, hooks/. LFS sandboxes hold pointer files; partial clones can't lazy-fetch.

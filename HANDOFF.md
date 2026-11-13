# HANDOFF — fix/sonar-issues-swf

## Done
- Cleared Sonar SWF bugs/vulns and code smells (first passes, before the review below).
- Sonar job: Node 24 LTS; `agent-text.ts` comments use `�` / U+FFFD (no literal glyph).
- **Timeouts (root causes, not re-runs):**
  - R11 guarded: preload matched `"ps"` after guard moved to `/bin/ps` — hook never fired.
  - Adapters vitest default 5 s → 30 s (fake-CLI under turbo).
  - Runner reconnect e2e describe → 90 s (multi-MB backlog ~16 s alone).
  - Server vitest 20 s → 60 s (starts ~12 s alone; starved under turbo).
- **CI `verify` (runner):** test helpers and governance scripts ran a hardcoded `/usr/bin/git`, older than CI's
  `/usr/local/bin/git` 2.56.1. `apps/runner/test/real-git.ts` and `scripts/governance/git-path.mjs` now resolve
  the first `git` on absolute PATH entries once, without a shell.

### Review fixes
- **Loops again, not promise chains.** `__poll_*`, reduce/then chains, `pullQueue` and `collectAsync` kept
  every step until a loop ended (~115 MB after 2M steps vs ~4.5 MB flat). They are plain `for`/`while` loops
  again; `packages/adapters/src/async-iter.ts` is gone. The supervisor health check is split into
  `checkRound`/`checkEntry` for complexity.
- **Session (N1):** a 401 whose refresh or retry ended after a move signed the new place out. Now only that
  call is refused; a 5xx refresh keeps the session (as `doRefresh` intends). Tests in `session.test.ts`.
- **Sort order:** `localeCompare` comparators made generated output depend on the locale; code-unit
  comparators again. `openapi.json` matches `main` again.
- **Docs:** doc comments moved back above their functions; docs/14 and the DIW-106 plan say SHA-256.
- **Sign-in Esc:** scoped to the screen's element again (was a window listener); `escapeMode` tested.
- Removed the unrelated `.impeccable/` entry from `.prettierignore`.

### Deep review after merging main (14 November 2026)
- **Merge:** `main` (DIW-102/104/105/115 realign) merged; conflicts in `server-connection.ts` (PR's
  `readJsonBody` + main's guard-403 check) and both adapters (PR's helper split + main's `code: null`).
- **Runner R18:** `terminateRegistered` took a snapshot, so a group the adapter registered while another
  stopped (cleanup timeout) was never ended. Now stops in rounds until none is left; test
  `R18: a group the adapter registers while the runner stops another is ended too` (fails on the snapshot).
- **Adapters:** `AgentProcess.output()` is the plain `async *` loop again (the hand-made iterator only
  dodged S9382 and lost a second `next()`'s wake and `return()`). Filler `name` tests replaced with real
  checks (transcripts exist; the Codex capture opens with thread.started, turn.started). Version regex
  anchored after a digit.
- **Contracts:** `RunSecret` now refuses `GIT_CONFIG_KEY_0`, `LD_LIBRARY_PATH_64`, `LC_` (old regex let
  digits through: a Git config injection); tested.
- **Desktop:** owner email check matches the old rule again (any white space refused, `a@.b.c` allowed;
  table test); ↵ from the composer's Send button picks the default answer again (listener on the box);
  e2e session-cover focus check finds `<dialog>`; R11 guard test proves its kill lands inside the hold
  (`.done` marker); N1 test for a refused refresh (signed out, expired, token cleared); padding asserts
  and a wrong test comment fixed; comments lost in splits restored.
- `export-variables.js` back to its plain loops; server vitest comment corrected.
- **Desktop launch deadlock:** `main.ts` had moved to a top-level `await app.whenReady()`. Electron emits
  `ready` only after the ESM entry's top-level awaits finish (docs/tutorial/esm.md), so the app never
  started: every Electron e2e timed out at 120 s on the Mac (Linux CI skips them). Back to
  `void app.whenReady().then(...)`; the e2e launch budgets the PR had doubled are 60 s again (`main`'s).
- **Sonar** (scratch project `SWF-pr64`, scan of this tree): 418 open on main → 53, all S9382
  await-in-loop on loops that must stay sequential (owner decision). No bugs, vulnerabilities or other smells.

## Decisions
- Sequential awaits stay loops: they run in one transaction or in event/output order. Sonar's
  await-in-loop findings on them are settled in Sonar (owner), never with `NOSONAR` in code.
- Governance/CI changes stay in this PR (owner's call).

## Verify (local, Linux, Node 26.13.0, pnpm 12.18.0, Git 2.43)
- `pnpm verify`: 49/49 tasks. Tests: adapters 195 (6 skipped), contracts 354, desktop 450 (42 skipped: the
  macOS-only Electron e2e and Compose suites), i18n 10209, policy 403, runner 144 (1 skipped), server 409,
  tokens 249, ui 66, cli/codehosts/workflows 2 each.
## Verify (owner's Mac, macOS arm64, Node 26.13.1, Swift 6.4.2, Xcode 27.2, at eced8ed)
- `swift test --package-path packages/tokens/swift` (what the blocked `swift tokens` job runs): 7/7.
- Desktop without `e2e/`: 451 passed, 11 skipped (Compose, opt-in) — including
  `control-plane.integration.test.ts` 20/20, `guarded.test.ts` 11/11, `teardown.test.ts` 2/2.
- Compose (`DIWAN_COMPOSE_TEST=1`, Lima Docker 29.9.2, Compose 5.7.1): 11/11; nothing left behind.
- Desktop e2e (Electron, 31 tests): not run. The Mac's screen was locked, so no window is drawn and the
  first-run e2e stopped at its first screenshot; stopped cleanly. Needs an unlocked, awake display.

## Open questions
- `vendor.test.ts` › "downloads, verifies, extracts…" failed once on the Mac in the full parallel run
  (fetch to its own 127.0.0.1 test server: connect timeout after 10 s), then passed alone (6/6) and in a
  second full run. The vendor code is unchanged by this branch and passes on Linux. Cause not found: the
  test's worker was likely starved while the control-plane integration ran, or the Mac's network filter
  delayed Node (on that Mac Node's `fetch` cannot reach the internet while `curl` can). Watch for it.

## Next
1. Owner: in Sonar, settle the await-in-loop rule for sequential loops (quality profile or accept the issues
   with a reason); then a frozen-tree Sonar scan of this branch.
2. Desktop e2e on an unlocked Mac (worktree `~/Sources/diwan-wt/pr-64` is ready, vendor cache in place).
3. Fix GitHub billing so `swift tokens` (macOS) can run in CI; it passes locally (above).
4. CI green + review; remove this `HANDOFF.md` before merge.

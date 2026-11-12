# HANDOFF — fix/sonar-issues-swf

## Done
- Cleared Sonar SWF bugs/vulns and code smells; adapters share `pullQueue` (dedupe).
- Sonar job: Node 24 LTS; `agent-text.ts` comments use `\ufffd` / U+FFFD (no literal glyph).
- Remaining smells fixed: governance heading helpers, supervisor health poll, explicit `DbTransaction`.
- **Timeouts (root causes, not re-runs):**
  - R11 guarded: preload matched `"ps"` after guard moved to `/bin/ps` — hook never fired.
  - Adapters vitest default 5 s → 30 s (fake-CLI under turbo).
  - Runner reconnect e2e describe → 90 s (multi-MB backlog ~16 s alone).
  - Server vitest 20 s → 60 s (starts ~12 s alone; starved under turbo).
  - Desktop Electron launch 60 s → 120 s (same busy-machine headroom as READY_MS).

- **CI `verify` (runner) fix:** test helpers and governance scripts had `/usr/bin/git` hardcoded (Sonar PATH hotspot).
  CI's Git is `/usr/local/bin/git` 2.56.1; `/usr/bin/git` is older (no `check-attr --source`, ignores `attr.tree`),
  so `git.test.ts` (attr.tree) and `runs.test.ts` (Git 2.41.0 fake) failed. Now `apps/runner/test/real-git.ts` and
  `scripts/governance/git-path.mjs` resolve the first absolute-PATH `git` once, without a shell, and run it by path.
- **CI `swift tokens`:** never started — GitHub billing/spending limit on the account, not code.

## Verify
- Runner: 144 passed, 1 skipped (local Git 2.43); format, governance, mermaid, runner lint/typecheck pass.
- Format / governance / mermaid: pass.
- Server 409/409 with 60 s budget; adapters 195; guarded R11 green.
- Full `pnpm verify` under parallel turbo: re-run after Electron launch bump.

## Next
1. Fix GitHub billing so `swift tokens` (macOS) can run; re-run it.
2. Frozen-tree Sonar scan after push.
3. CI green + review; remove this `HANDOFF.md` before merge.

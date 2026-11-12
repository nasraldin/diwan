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

## Verify
- Format / governance / mermaid: pass.
- Server 409/409 with 60 s budget; adapters 195; guarded R11 green.
- Full `pnpm verify` under parallel turbo: re-run after Electron launch bump.

## Next
1. Frozen-tree Sonar scan after push.
2. CI green + review; remove this `HANDOFF.md` before merge.

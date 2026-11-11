# HANDOFF: follow-up to the foundation audit (PR #49)

Branch `docs/foundation-audit-followup`, from `main` at `0829db6`. Remove this file in a final commit before merge (AGENTS.md §3).

## Why this branch exists

The audit was asked to commit to PR #49. PR #49 had already been squash-merged (`9349fef`, 11 November 2026) and its branch deleted, so nothing could be added to it. The maintainer chose a new follow-up pull request.

## Done

- **Roadmap (docs/15).** DIW-701 and DIW-702 are Done now that PR #49 is merged, so they no longer block the platform tasks. Build order corrected (P08 before P26, which depends on it; P06's review step waits for DIW-214). Statuses outside the defined twelve replaced. DIW-859 and DIW-860 are Implemented, DIW-748 is Blocked, DIW-755 is Implemented. The snapshot names the Usage route.
- **Diagrams and README match the code.** DIW-114 merged after PR #49 without them: `usage_records` and `limit_events` added to the data diagram (migration `0006`), Usage added to the container table, the component diagram and the README; Temporal's store drawn as its own (a SQLite file on the desktop, PostgreSQL under Compose).
- **Agent governance.** How each tool loads the rules was verified against the vendors' documentation on 12 November 2026. Two rows were wrong: Cursor does not include a file that a rule names, so the Cursor rule now carries the essential points itself; several Copilot surfaces read `AGENTS.md` directly. The bootstrap authorization is marked ended.
- **Checks.** `pnpm check:governance` now fails when the data diagram does not name the latest migration, when an `AGENTS.override.md` exists, or when `AGENTS.md` passes 32 KiB. Each was tested both ways.
- **Recorded, not decided.** Nine Proposed tasks (DIW-873–881) and an Open decisions table in docs/15.

## Checks run

- `pnpm format:check`: passed.
- `pnpm check:governance`: passed (190 Markdown files, 44 plan tasks, 16 policy tests).
- All 77 Mermaid diagrams parsed and rendered with Mermaid 12.2.0 outside the repository; the three changed diagrams were looked at.
- **Not run:** `turbo run build lint typecheck test`. No application source changed, and on macOS the desktop end-to-end tests rewrite about 200 committed snapshots (DIW-751).

## Open questions for the owner

1. Presets: one set or two (DIW-873).
2. What a sandbox is, and the default isolation (DIW-874).
3. What remains of ADR-0014 (DIW-875).
4. Artifact store, and whether Neo4j is required (DIW-876).
5. Approve, change or drop the Proposed tasks DIW-873–881.

## Next

Review and merge. Then DIW-877 for the four tasks at the top of "What to build next" (DIW-112, 216, 402, 403), which are still one-line rows.

# HANDOFF · chore/phase1-followups

Follow-ups from the review of DIW-101–105 on `main` (2026-11-08), before DIW-106. No task key (docs/16 §2).

## Status
- Done; PR open. Remove this file before merge.

## Done
1. Turbo passes `DIWAN_TEST_DATABASE_URL` (in the cache key) and `DIWAN_TEST_LOG` to the server tests (`apps/server/turbo.json`). Before, Turbo's strict env mode dropped them, so the tests silently used embedded Postgres. Server test files no longer invalidate the server build cache.
2. README: Phase 1 status; pnpm via `npm install -g pnpm@12` (Node 26 ships no corepack); server test and migration notes.
3. `.env.example` lists the test variables.
4. `error.<ApiErrorCode>` text in EN/AR, with tests that tie `ApiErrorCode` and `StatusBadge` to the catalogs (both directions). docs/13 §4 lists the namespace.
5. Copy: S06, docs/02, docs/10, docs/20 say Info instead of FYI (design HANDOFF 2026-11-08); Arabic stall-timeout helper matches Figma: «يتفقّد ديوان الوكيل إذا مضت هذه المدة دون أي تقدّم».
6. docs/13 §2 marks folders that don't exist yet with the task that creates them.
7. docs/15: DIW-106 must protect every route including `/v1/events/stream` and close a revoked device's stream; DIW-407 owns the scope-level and "Local only" labels.

## Evidence
- `pnpm verify`: 49/49 tasks; i18n 2246 tests.
- `DIWAN_TEST_DATABASE_URL=postgres://nobody@127.0.0.1:1/x pnpm turbo run test --filter=@diwan/server` now fails with `ECONNREFUSED 127.0.0.1:1` (the variable reaches vitest).

## Next
- Merge, then DIW-106 with the owner's decisions (2026-11-08).

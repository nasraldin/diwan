# HANDOFF — fix/test-flakes-under-load

Unplanned fix (docs/16 §2): tests that fail only when the machine is busy. Find each root cause,
reproduce it under artificial load, fix the cause (no skips, retries-until-pass, or weaker
assertions), and show ≥10 passing runs under the same load.

## Plan
| # | Flake | Approach |
|---|---|---|
| 1 | server `totp.test.ts` "regenerating recovery codes invalidates the old ones" (20 s timeout) | Time each phase; fix what is slow |
| 2 | desktop `control-plane.integration.test.ts` kill/restart ("no temporal process", `start_failed`) | Capture control-plane logs of failing runs; fix the cause |
| 3 | desktop `app.e2e.test.ts` `start_failed` | Same cause as 2? confirm |
| 4 | desktop `shell.e2e.test.ts` R1 runner-restart | Reproduce in a loop under load |
| 5 | runner `reconnect.e2e.test.ts` large backlog | Re-check under load |

Load: `yes > /dev/null` × 30–40 on a 10-core Mac, on top of other builders (load average 60–200),
plus parallel runs of the same test file.

## Done
- **1** — not argon2 (sign-up 0.3–0.8 s). `findEverywhere` opened a new Postgres connection per
  column × needle: 10.7 s of 11 s on a quiet machine, > 20 s under load. Now one connection, one
  query per column (`LIKE ANY`, `unnest` for bytea), plus positive controls so the scan can never
  pass vacuously. 11 s → 0.66 s under load. Commit d294489.
- **2/3** — every test control plane, every checkout's test run and the app all preferred API
  port 4310; the port is checked free, then bound ≥ 1 s later (after migrations), so parallel
  runs collided → `port_in_use` → `start_failed`. The kill -9 tests ignored `start()`'s result,
  so the same failure surfaced as "no temporal/server/postgres process". Fixes (4e89fa8, ef728fe):
  production `ServerComponent` moves to another free port on `port_in_use` (≤ 3 ports; regression
  test seen failing first); tests use any free port (`preferredServerPort: null`); e2e data folders
  record their own port; `startReady()` makes a failed start report itself. docs/03 §2.7a updated.

- **3 (also)** — app e2e once hit its bare 120 s test limit (one launch alone may take 60 s + 120 s);
  named phase limits, test limit = their sum, phases fail by name (0312abc).
- **4** — R1 not reproduced in 21 shell e2e runs under load; its app now has its own API port.
- **5** — fine: large backlog 7.7–9.5 s of 30 s at load 115–290; unchanged.
- Merged origin/main a42dc06; `pnpm verify` 49/49 under 40 hogs.

## Review (d72c718, APPROVE) follow-ups — done in f5810fa
- R1 coverage note on `emptyAppDataDir`; R2/R3 docs/03 §2.7a wording and stream-cursor reset;
  N1 duplicate JSDoc removed; N2 44 regenerated screenshots restored.

## Next
- Coordinator review; remove this file before merge.

## Decisions
- Port race fixed in production, not only tests: a Mac where another program grabs 4310 during
  the ~1–2 s API start would otherwise show "failed" until Try again. Cost if wrong: none for
  users (only a different local port; the URL is recorded and kept).
- `preferredServerPort` option rather than an env variable: no new app surface; only tests set it.

## Open questions
None.

## Verification
Final head, 40 `yes` hogs + other agents (load average 115–290): server 10/10, runner 10/10,
control-plane integration full file 10/10 (2 copies side by side), desktop e2e 10/10. Before/after
counts per flake are in the PR body.

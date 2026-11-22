# HANDOFF — Go node migration (owner's hand-off of 22 November 2026)

The owner asked for the whole migration plan to be finished and merged while away, with full approval. Only Claude forks are used (AGENTS.md §2: no unverifiable external agents).

## Decisions by the owner (22 November 2026)

1. Neo4j: Community Edition only; the edition-change case is not run (rebuild time measured instead).
2. Neo4j size: size from the user's machine; 16 GB is the measured assumption.
3. Sonar: spikes in scope, generated code excluded.
4. ARM64 now; x64 later on Proxmox (DIW-1010).
5. GHSA-q7gw-24fr-5p69 (OpenTelemetry 1.45 via embedded Temporal; no Temporal release builds with 1.47): ignored in `osv-scanner.toml` until 31 December 2026, approved on PR #93.

## State

- **PR #93** (`spikes/DIW-949-951`, commits DIW-950, DIW-949, DIW-951): verify and Sonar green; security green once this push runs. Desktop e2e jobs were queued for hours waiting for CI runner VMs. Merge when green.
- **Stacked branches** (pushed, no PRs yet), each in its own worktree next to this checkout, in order:
  `feat/DIW-953-schema-tooling` (../diwan-953) → `feat/DIW-954-entities-in-schema` → `feat/DIW-955-database-layer` (../diwan-955) → `feat/DIW-956-identity` (../diwan-956-identity) → `feat/DIW-968-flows` (../diwan-968-flows) → `feat/DIW-969-supervisor` (../diwan-969-supervisor) → `feat/DIW-957-second-factors` (../diwan-957-second-factors) → `feat/DIW-958-api-core` (../diwan-958-api-core; also holds `docs(DIW-1011)`).
  `feat/DIW-970-service-install` (../diwan-970-service-install) is on DIW-969 and still running its final VM tests in a fork; rebase it onto DIW-958 when committed.
- Migrations in the Go node: 0007 identity, 0008 people, 0009 step_results, 0010 second factors.
- After #93 merges: rebase the stack onto main (each with `git rebase --onto <new parent> <old parent> <branch>`), open one PR per task in order, wait for CI green and Sonar clean, merge, pull main, repeat.

## For the owner to review

- DIW-956: sign-in locks now forget after 24 quiet hours (TypeScript keeps them until a successful sign-in), so unknown-address locks stay indistinguishable after pruning.
- DIW-957: the `diwan:` labels in encryption and key derivation are kept so data the TypeScript server wrote still opens.
- DIW-958: the access rule of every method is declared in the schema; sign-in work is limited per client address (IPv6 by /64).

## Next tasks

DIW-959 (event log and stream), DIW-960–967, DIW-971–978 in the plan's order; DIW-1011 (tests that fail under load); DIW-1010 (x64).

## Environment notes

- Go programs on this Mac sometimes cannot reach the network while curl can (VPN filtering); then run govulncheck with `-db file://` on a curl-fetched `vulndb.zip`.
- VM measurements need a quiet host.
- `rm` and `cp` are interactive aliases here: use `/bin/rm`, `/bin/cp -f`.

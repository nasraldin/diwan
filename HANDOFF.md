# HANDOFF — spikes DIW-949, DIW-950, DIW-951

Branch `spikes/DIW-949-951`; one PR, one commit per spike, in the order DIW-950, DIW-949, DIW-951. Launched by the maintainer on 22 November 2026.

## Owner's decisions (22 November 2026)

1. **Neo4j:** Community Edition only. The Enterprise edition is not run, so "does a store written by the commercial edition open under Community" is not tested; the plan's fallback (rebuild time from an event log of stated size) is measured instead.
2. **Graph size:** 16 GB is the assumption for the measurement; the product should size Neo4j from the user's machine and leave the user room. The spike measures several limits and proposes a rule.
3. **Sonar:** do what is best: `spikes` added to the Sonar scope (generated code excluded); each spike module linted, tested with the race detector and checked with govulncheck.
4. **Architectures:** ARM64 now (the existing e2e VMs); x64 later on the owner's Proxmox. x64 is reported as not run, with a follow-up task.

## Status

- [x] DIW-950 schema-clients: measured, linted (check.mjs: build, cross-builds, golangci-lint, race tests pass; govulncheck offline only, see below), README, plan outcome, docs/15 Done. Committed.
- [ ] DIW-949 node-temporal: measured on macOS, Ubuntu, Windows 11; linted; VM evidence being rerun with the linted code
- [ ] DIW-951 graph-footprint: measured on the 16 GB VM; linted; VM evidence being rerun with the linted code
- [ ] `pnpm verify`, Sonar on the branch, self-review, PR, merge (owner's hand-off of 22 November 2026: finish and merge when verified)

## Findings so far

- DIW-950: every client (Go Connect and gRPC, curl, Chrome, Firefox, Safari, Electron main with a sandboxed page, iOS simulator) receives every event once, in order, through resets and stalls. Over HTTP/2 a client that cannot ping a dead connection waits until something else kills it: Chrome about 25 s, iOS URLSession 51 s, Go defaults until TCP died (122 s); with pings or HTTP/1.1, 5–7 s. iOS with a new URLSession after a silence: 5.5 s.
- DIW-949: on Ubuntu 24.04 (VM, 6 vCPU, 12 GB) the embedded node passes the kill-during-timer test; release binary 101 MB (node), or 20 MB + 100 MB (node + temporald). PostgreSQL is adopted after the crash.
- DIW-951: Neo4j 2026.10.2 runs two JVMs (launcher + server); the GDS jar in products/ carries a "pre-release agreement" LICENSE.txt (recorded for P01, no conclusion).
- The host is the owner's Mac in use (browser, Transmission, Spotlight) with idle CI runner VMs: recorded next to every timing.

## Open questions and blockers

- Go programs on this Mac cannot reach the network at the moment (curl can; NordVPN or a filter is the likely cause), so govulncheck's online database fails locally. Run here against the official `vulndb.zip` fetched with curl (`-db file://…`): no vulnerabilities in the three spikes after two transitive upgrades in node-temporal. CI runs the online check.
- Safari's cleartext run passed with the owner present and stalls with the screen locked (hidden page): recorded; an unlocked rerun is in DIW-1010.
- The owner asked (22 November 2026, away) for the whole migration plan to be finished and merged. External agents (OpenCode/GLM, agy, Cursor) are not used: AGENTS.md §2 forbids delegating writes to models that cannot be verified.

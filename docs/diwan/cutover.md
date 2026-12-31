# Cutover register

[ADR-0062](../adr/0062-clean-cutover.md) · [G0–G6](delivery.md) · DIW-1016 · PR #177

## Consumer and removal gates

| Gate and owner | Final consumer and behavior | Replacement and required absence |
|---|---|---|
| G0 · API | Desktop setup, sessions, owner, devices, workspaces, events, runners, runs and usage | Generated Connect methods. Router tests reject retired JSON endpoints in both configurations. Keep the health probe, integration APIs and authenticated runner socket. |
| G0 · Client | Desktop transport validation, live shell tests and Swift decoding | Desktop connection module, shipped runner and NodeAPI. Remove TypeScript daemons, duplicate policy, adapters, AppAPI, generators, package roots and dependency edges. Verify URL trust, credential handling, cancellation, permission changes and regenerated outputs. |
| G0 · Operations | Unused workflow experiment, build preparation and packaged helpers | Historical measurement data only. Reject a patched module, preparer, vendor binaries or deployment dependency. No engine selection pending a qualified comparison. |
| G1 · Core | Current Go reads, storage and command handlers | Replace each consumer with a validated Rust operation. Check offline replay, current contracts, stale revisions and graph bindings. Reject duplicate handlers and old writer grants. |
| G2 · Clients | Current Electron shell, installer and renderer | GPUI and web must pass the same live-run, RTL, keyboard, accessibility and performance cases. Delete replaced renderer, bundler, packaging targets and Electron dependencies when the last screen moves. |
| G3 · Authority | Existing owner-only server and policy | Verify membership, grants, revocation and one committed ledger. Reject superseded procedures, credentials and writers. |
| G4 · Runtime | Go runner, adapters and run orchestration | Remove the corresponding Go commands, dependencies and service registrations after fenced transfer, cancellation, restart and durable ACK tests. |
| G5 · Knowledge | Existing projections | Rebuild permission-filtered Neo4j and lightweight views. Reject obsolete producers and duplicate authoritative data. |
| G6 · Release | Remaining beta product build and artifacts | Require clean archive, installed-service and restore evidence per platform. Remove retired build jobs and package manifests. Fail promotion on any surviving obsolete path. |

## Review evidence

| Findings | Executable check or qualification |
|---|---|
| 1, 11–13 | Service version and collision checks at installation, activation and desktop connection, environment parser, package allowlist and release bump tests. Verify restore on a real prior installation before release. |
| 2–4 | Contract input tests, Go policy and runner checks, Rust expiry and replay tests. The runner reserves each attempt before local authorization. Test a stop, a pause and a changed folder during approval. Distributed identity enforcement and real channel approval remain gated at G3. |
| 5–7 | [Record writers](review-ownership.md#record-writers), fenced SQL contention, delayed provider settlement, persistent charge replay and correction checks. Qualify PostgreSQL failover separately. |
| 8–10 | Governance rejects missing links, cycles, multiple writers, retired dependencies and suppressed lint policy. CI runs on untrusted contributions without granting repository write credentials. |
| 14–15 | Resolve the published issue fixture and contend across workflow definitions. Test recovery with a missing independent journal. Measure actual usable recovery in a destroy-and-restore drill. |
| 16–17 | The [runner channel tests](../../node/internal/runner/channel/hub_test.go) reject gaps and changed payloads on replay. The [persisted run tests](../../node/internal/runs/control_failure_test.go) hold uncertain dispatches and preserve terminal outcomes. |
| 18–21 | Router absence, desktop generated client, Swift decoding, mandatory usage fields including an explicit null cost for unpriced usage, Go module verification and retirement checks. |

The [historical DIW-977 inventory](../engineering/diw-977-parity.md) is a dated comparison. Historical counts do not establish present coverage. Tests for retired implementation details have no runtime consumer. G0 records any remaining behavioral gaps before promoting a replacement.

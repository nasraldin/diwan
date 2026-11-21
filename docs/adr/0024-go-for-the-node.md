# ADR-0024 · Go for the node; TypeScript for the interface only

**Status:** Accepted target · 2026-11-22 (owner, DIW-948: all ten records ADR-0023 to ADR-0032 accepted as recommended). Background: The owner chose Go over Rust and over keeping TypeScript in discussion on 20–21 November 2026. It supersedes [ADR-0001](0001-typescript-monorepo.md) for the server, the runner and the command line. [ADR-0016](0016-community-and-enterprise.md) said it did not authorise another language stack; this record is that authorisation, by the owner. Nothing here is built.

## Context

[ADR-0001](0001-typescript-monorepo.md) chose TypeScript everywhere outside iOS because the agent SDKs were TypeScript-first and one language suited one owner. Three things have changed.

1. **The node must be one small program that runs for weeks on any machine** ([ADR-0023](0023-headless-node.md)). Today a personal installation vendors Node.js, PostgreSQL and the Temporal command line into the desktop package, about 875 MB unpacked ([03 §2.7a](../03-architecture.md#27a-embedded-control-plane-appsdesktopsrccontrol-plane-diw-107)), and the app starts PostgreSQL, Temporal and a Node.js server under a guard process.
2. **The adapters do not use an SDK in process.** They start the agent's command-line program and read its JSON output (`packages/adapters`). Any language does that.
3. **Nothing is released.** The owner accepts a rewrite now to avoid one later.

What is built in TypeScript, counted on `main` (d238031) without tests: server 9,042 lines, runner 4,689, adapters 4,545, policy 1,271, contracts 5,187, and the control plane inside the desktop app. Their designs are sound and are kept.

## Decision

1. **The node is written in Go**: server, runner, command line, supervisor, policy engine and adapters, in one module and one binary per operating system and architecture.
2. **TypeScript stays for the interface**: `packages/ui`, `packages/tokens`, `packages/i18n`, the desktop shell, the web client and the Notch views. Swift and Kotlin stay for the native mobile clients ([ADR-0010](0010-ipad-and-android.md)).
3. **Designs carry over; code is ported, not redesigned.** Runner identity and channel ([ADR-0015](0015-runner-identity-and-channel.md)), the durable outbox, the append-only event log, the policy decision rules ([ADR-0005](0005-policy-engine.md)), the hardened Git path and the adapter contract keep their behaviour. The existing tests are the specification: each ported component passes the same cases before the TypeScript one is removed.
4. **No second implementation is kept.** When a component's Go port has its evidence, the TypeScript component is deleted in the same task ([migration plan](../superpowers/plans/2026-11-21-go-node-migration.md)).
5. **The engineering standards apply unchanged** to Go: lint, tests, static analysis and vulnerability checks run in `pnpm verify` and in CI; the tools are chosen in the first migration task and recorded in [13](../13-tech-stack.md).

Why Go and not Rust:

| | Go | Rust |
|---|---|---|
| Temporal | The server is a Go program that can be embedded as a library; the Go SDK is the longest established | Cannot embed the server; its SDK became generally available in September 2026 |
| Infrastructure the product drives | Kubernetes, containers, virtual machines, SSH and Git tooling are written in Go first | Bindings exist; fewer are first-party |
| Build and test loop | Seconds, which matters when agents write most of the code | Minutes |
| People who will operate and extend it | The language of most self-hosted infrastructure | Smaller pool |
| Memory | Low | Lowest, with no collector pauses |

The memory difference is small beside what agents, builds and virtual machines use.

## Consequences

- Two toolchains in one repository (Go and Node), each with its own lint and test step. The contract between them is generated ([ADR-0025](0025-schema-first-api.md)), so neither side hand-writes the other's types.
- A personal installation runs the node and PostgreSQL, plus Temporal as a separate program if it cannot be embedded, plus the knowledge graph when it is on ([ADR-0026](0026-replaceable-engines.md)).
- `packages/contracts`, `packages/policy`, `packages/adapters`, `apps/server`, `apps/runner`, `apps/cli` and `apps/workflows` are retired as their ports land. `AGENTS.md` §7 and [13](../13-tech-stack.md) carry the note since acceptance (22 November 2026) and are rewritten as each port lands.
- The desktop app no longer needs `node-pty` or an in-process runner, which were ADR-0004's main reasons for Electron; see [ADR-0029](0029-thin-desktop-shell.md).
- Cross-compiling for Windows on ARM no longer depends on vendored x64 programs for the node itself; PostgreSQL remains a separate program with its own packaging.

## Alternatives considered

- **Keep TypeScript and only move the control plane out of the desktop app.** The cheapest path, and it reaches a headless system. Rejected by the owner for the long term: it keeps a vendored Node.js runtime and several processes on every machine, against the stated priorities of speed, long uptime and running anywhere.
- **Rust.** Viable; see the table. Rejected for the node because Temporal cannot be embedded and the build loop is slower.
- **Rust with GPUI for the interface.** Rejected: GPUI would split desktop and web into two interfaces and has no ready embedded browser ([ADR-0029](0029-thin-desktop-shell.md)).

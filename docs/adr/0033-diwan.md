# ADR-0033 · Persistent agents and replaceable execution and presentation

Accepted direction · 28 December 2026 · DIW-1016 · [Target specifications](../diwan/README.md)

## Why change

A developer can close a laptop while a team task is waiting for approval. The project must retain its work, a supervisor must be able to recover it and the developer must keep control of their machine. A new model, a different OS or an entirely different desktop layout must preserve the same task identity and authority. Long sessions, startup time and predictable resource use drive the technology choice. Comparative performance still needs evidence.

## Decision and supersession

| Earlier decision | Retain | Replace for future work |
|---|---|---|
| 0001, 0023–0025 | Headless operation, versioned schema, existing Connect compatibility | Rust for core, CLI, runner and server. Keep TypeScript for web and compatibility clients. |
| 0004, 0029–0030 | Thin views, separate lifetimes, optional companion surfaces | Native Rust and GPUI across macOS, Windows and Linux. No required Electron process, fixed shell, Notch layout or Figma frame. |
| 0002, 0017, 0026 | Durable workflows, replaceable engines, rebuildable projections | PostgreSQL for shared authority, SQLite for standalone. Start with relational edges. Reopen Temporal vs Rust/PostgreSQL. Neither Temporal nor Neo4j is a required personal dependency. |
| 0003, 0005, 0014–0015, 0018–0019, 0032 | Deterministic enforcement, device authentication, scoped project authority and evidence | Separate persistent agent, human member, machine grant and disposable attempt. Supervisor is a scoped assignment, never an implicit admin. |
| 0016, 0027, 0031 | Complete Community core, compatible optional modules and editions | Prioritise the end-to-end continuity and replaceable UI tests before porting the wider feature backlog. |

The old records remain immutable. The [delivery gates](../diwan/delivery.md) govern sequencing. Keep released formats, CLI behavior, authentication and recovery usable until parity, migration and rollback have evidence. This decision changes the target only.

## Trade-offs and open choices

Rust adds porting and toolchain cost. GPUI requires platform, accessibility and driver tests and version isolation. One contract with multiple layouts costs more conformance testing. Persisting small checkpoints bounds replay at the cost of storage and synchronization. A provider can still refuse a session or limit use to one account.

Use a new ADR for the workflow winner, breaking wire changes, selecting a heavier store, changing the desktop framework or altering isolation. The exact thresholds, rollout phases, package fields and example style names below are engineering proposals. Human approval of an architecture does not provision credentials, consent to sharing or authorize production actions.

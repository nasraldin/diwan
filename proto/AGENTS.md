# proto/ — the one contract

The rules for every agent are in the root [`AGENTS.md`](../AGENTS.md); read it first. This file only adds what is particular to this folder.

- This folder will hold the Protocol Buffers schema of [ADR-0025](../docs/adr/0025-schema-first-api.md): services, messages, events and error details, with their lint and breaking-change configuration. No other file defines a public shape.
- It is empty until DIW-953 in the [migration plan](../docs/superpowers/plans/2026-11-21-go-node-migration.md). Until each part is ported, `packages/contracts` stays the contract of the built code.

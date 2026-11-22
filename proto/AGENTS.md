# proto/ — the one contract

The rules for every agent are in the root [`AGENTS.md`](../AGENTS.md); read it first. This file only adds what is particular to this folder.

- This folder will hold the Protocol Buffers schema of [ADR-0025](../docs/adr/0025-schema-first-api.md): services, messages, events and error details, with their lint and breaking-change configuration. No other file defines a public shape.
- One package per area and version: `app.<area>.v1` in `app/<area>/v1/` (DIW-953). No name carries the product name ([ADR-0022](../docs/adr/0022-product-name-in-one-place.md)). Every string field has a `(buf.validate.field).string` rule; `node/internal/api` has the test.
- After a change, run `pnpm proto` and commit the generated code with it; `pnpm check:proto` fails on stale code and on a change that breaks what `main` published. Never edit generated code or `buf/validate/` (vendored; its README says how to update it).
- Until each part is ported, `packages/contracts` stays the contract of the built code ([migration plan](../docs/superpowers/plans/2026-11-21-go-node-migration.md)).

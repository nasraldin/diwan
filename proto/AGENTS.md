# proto/ — the one contract

The rules for every agent are in the root [`AGENTS.md`](../AGENTS.md); read it first. This file only adds what is particular to this folder.

- This folder will hold the Protocol Buffers schema of [ADR-0025](../docs/adr/0025-schema-first-api.md): services, messages, events and error details, with their lint and breaking-change configuration. No other file defines a public shape.
- One package per area and version: `app.<area>.v1` in `app/<area>/v1/` (DIW-953). No name carries the product name ([ADR-0022](../docs/adr/0022-product-name-in-one-place.md)). Every string field has a `(buf.validate.field).string` rule, and every method an `(app.options.v1.access)` rule; `node/internal/api` has the tests.
- JSON stays what `packages/contracts` writes until it is retired (DIW-954): a value set is a `string` with an `in` rule (not a proto `enum`); an integer is `int32` when it fits, otherwise `double` with the `integer` rule; a timestamp is a `string` with the RFC 3339 rule; a field Zod writes as `null` has `(app.options.v1.json).nullable = true`, and an optional list or map has `(app.options.v1.json).omit_empty = true` (with `ignore = IGNORE_IF_ZERO_VALUE` when it has rules). The parity tests in `node/internal/schema` and `packages/api-client` fail when the two drift.
- After a change, run `pnpm proto` and commit the generated code with it; `pnpm check:proto` fails on stale code and on a change that breaks what `main` published. Never edit generated code or `buf/validate/` (vendored; its README says how to update it).
- Until each part is ported, `packages/contracts` stays the contract of the built code ([migration plan](../docs/superpowers/plans/2026-11-21-go-node-migration.md)).

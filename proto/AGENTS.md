# proto/ — the one contract

The rules for every agent are in the root [`AGENTS.md`](../AGENTS.md); read it first. This file only adds what is particular to this folder.

- This folder owns the Protocol Buffers schema of [ADR-0025](../docs/adr/0025-schema-first-api.md): services, messages, events and error details, with their lint and breaking-change configuration. No other file defines a public shape.
- One package per area and version: `app.<area>.v1` in `app/<area>/v1/` (DIW-953). No name carries the product name ([ADR-0022](../docs/adr/0022-product-name-in-one-place.md)). Every string field has a `(buf.validate.field).string` rule, and every method an `(app.options.v1.access)` rule; `node/internal/api` has the tests.
- Use Protobuf and field validation as the service contract. Keep JSON serialization options only for consumed fields. Regenerate all clients together. Local form validators consume this contract. Reject unsupported versions.
- After a change, run `pnpm proto` and commit the generated code with it; `pnpm check:proto` fails on stale code and on a change that breaks what `main` published. Never edit generated code or `buf/validate/` (vendored; its README says how to update it).
- [ADR-0062](../docs/adr/0062-clean-cutover.md) governs replacement. A reviewed internal break requires atomic caller regeneration, rejection tests and data recovery evidence. Preserve published obligations.

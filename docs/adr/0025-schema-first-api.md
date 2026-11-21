# ADR-0025 · One schema-first API in Protocol Buffers, served with Connect

**Status:** Accepted target · 2026-11-22 (owner, DIW-948: all ten records ADR-0023 to ADR-0032 accepted as recommended). Background: Agreed by the owner in discussion on 20–21 November 2026. Nothing here is built. The contract that exists today (`packages/contracts`: Zod schemas, an OpenAPI document and a generated Swift client) stays the truth for the built code until each part is ported.

## Context

Today the contract is written in TypeScript: Zod schemas define entities, events and routes, an OpenAPI document is generated from them, and a Swift client is generated from that ([03 §2.1](../03-architecture.md#21-api-server-appsserver)). With the node in Go ([ADR-0024](0024-go-for-the-node.md)), a contract written in TypeScript would have the interface's language define the server's types.

The contract now has more consumers than when it was designed: a Go server and runner, a TypeScript interface for desktop and web, Swift and Kotlin clients, a command line that must cover every method ([ADR-0023](0023-headless-node.md)), a Model Context Protocol server, and modules written by other people ([ADR-0027](0027-modules-and-component-manifest.md)). Enterprise modules need a compatibility promise that a tool can check ([24](../24-extensions-and-distributions.md)).

## Decision

1. **The contract is written once, in Protocol Buffers**, in the repository's `proto/` folder: services, messages, events and error details. No other file defines a public shape.
2. **It is served with Connect.** One handler answers gRPC, gRPC-Web and plain HTTP with JSON, so browsers, scripts and `curl` need no proxy and no special client.
3. **Clients are generated**: Go (server stubs and client), TypeScript (desktop, web, the Notch, module SDK), Swift (iOS) and Kotlin (Android, when it resumes). Generated code is committed or reproducibly built, and a check fails when it is stale, as `openapi.json` is checked today.
4. **Events stream over the same contract.** The live event stream is a server-streaming method that resumes from a sequence number, with the behaviour of today's `WS /v1/events` (replay, `caught_up`, resume without gaps or repeats). If the stream cannot be made reliable on every client, the stream alone stays on WebSocket and the rest of the API stays on Connect; the migration plan's second spike decides.
5. **Compatibility is enforced by tooling.** Lint and a breaking-change check run on every change. A published method or field is never removed or renumbered within a major version; deprecation follows the rule already written in [automation interface](../platform/automation-interface.md).
6. **The command line and the MCP server are generated from the same descriptors**, which is how command-line parity is checked.
7. **Validation stays fail-closed.** Field rules are declared in the schema and enforced by the server before a handler runs, as `packages/contracts` schemas are today ([secure development](../engineering/secure-development.md)).

## Consequences

- An OpenAPI document can still be published from the same schema for people who want one; it is an output, not a source.
- The stable validation-message keys that the interface maps to English and Arabic text ([03 §2.1](../03-architecture.md#21-api-server-appsserver)) become error details in the schema, with the same keys, so `packages/i18n` does not change.
- The runner channel ([ADR-0015](0015-runner-identity-and-channel.md)) keeps its messages and its outbound-only direction; its frames move into the schema.
- Field names and numbers become a public contract earlier than they would have. The first schema is marked as a pre-release version until release 1.
- The Kotlin client for Connect is still marked beta by its maintainers; acceptable while Android is on hold ([ADR-0010](0010-ipad-and-android.md)).

## Alternatives considered

- **Keep Zod as the source and generate Go from OpenAPI.** Rejected: the server's types would be defined in the interface's language, and streaming and breaking-change checks are weaker.
- **OpenAPI written by hand as the source.** Rejected: no first-class streaming, and generated clients differ in quality by language.
- **gRPC without Connect.** Rejected: browsers need a proxy, and plain HTTP with JSON would be lost for scripts.
- **GraphQL.** Rejected: one more query language for agents and scripts to learn, and no gain for a command-shaped API.

# ADR-0001 · TypeScript monorepo for everything except iOS

**Status:** Accepted · 2026-10-29

## Context
Diwan drives agent CLIs/SDKs, embeds terminals, renders a rich UI and serves an API. The agent ecosystem (Claude Agent SDK, Codex SDK, opencode SDK, MCP SDK, node-pty, xterm.js) is TypeScript-first.

## Decision
Use TypeScript on Node.js LTS for server, workflows, runner, adapters, desktop, web and CLI, in a pnpm + Turborepo monorepo with shared Zod contracts. iOS is native SwiftUI using a client generated from the same OpenAPI.

## Consequences
- One language and one set of types from database to UI.
- Swift client is generated, so iOS never drifts from the API.
- Go/Rust performance is not needed at single-user scale.

## Alternatives
Go (great daemons, weaker agent SDK support), Python (strong AI libs, weaker desktop/terminal story), Rust/Tauri (smaller binaries, no native node-pty).

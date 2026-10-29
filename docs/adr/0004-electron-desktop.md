# ADR-0004 · Electron for the desktop app

**Status:** Accepted · 2026-10-29

## Context
The desktop app embeds terminals (node-pty + xterm.js), a Monaco diff viewer and optionally a local runner written in Node.

## Decision
Electron + React + Vite. The same React UI package builds the web client.

## Consequences
- Native node-pty and in-process runner; one UI codebase for desktop and web.
- Larger binary than Tauri — irrelevant for a personal tool.

## Alternatives
Tauri (Rust backend, no native node-pty), native SwiftUI for macOS (duplicates the web UI).

# CLAUDE.md — rules for Claude Code working on Diwan (same as AGENTS.md)

You are working on **Diwan**, an AI software engineering platform with an open-source Community Edition and optional commercial Enterprise extensions. Read this file fully before making changes.

## 1. Read first
1. [`README.md`](README.md) — what Diwan is.
2. [`docs/01-vision-and-principles.md`](docs/01-vision-and-principles.md) — principles P1–P10. They override convenience.
3. The doc for the area you are changing (see the map in README).
4. [`docs/glossary.md`](docs/glossary.md) — use these exact terms and identifiers.
5. [`docs/19-voice-and-copy.md`](docs/19-voice-and-copy.md) — how to write every user-facing string: natural English, and natural Modern Standard Arabic with no dialect and no word-for-word translation.
6. [`docs/16-conventions.md`](docs/16-conventions.md) — git, code, i18n and test rules.
7. [`docs/23-editions-and-commercial-boundary.md`](docs/23-editions-and-commercial-boundary.md) and [`docs/adr/0016-community-and-enterprise.md`](docs/adr/0016-community-and-enterprise.md) — edition boundaries and the adopted product scope. Do not confuse planned Community features with the current single-owner implementation.

## 2. How to work
- Work only inside your task branch/worktree. Never push to `main`.
- Keep `HANDOFF.md` at the repo root of your branch up to date before you stop for any reason (done, next, decisions, open questions). Commit it.
- When the PR is otherwise ready to merge (CI green, review done), remove the root `HANDOFF.md` in a final commit (`chore(<KEY>): remove HANDOFF.md before merge`) and push it, without being asked. Its notes stay in the branch history and the PR, and must not reach `main` (docs/16 §2).
- Design work (Figma) records its status in `docs/design/HANDOFF.md` instead, which stays on `main` permanently. Read it before design work; don't remove it.
- Commit early and often with Conventional Commits that reference the task key.
- If a product decision is unclear, **ask** (Diwan `ask` tool or PR comment) instead of guessing.
- Every acceptance criterion needs evidence: a test name, a CI log line or a screenshot.
- If you change behaviour, update the matching doc in the same PR.
- Never add dependencies, touch `infra/**`, `.github/**`, `deploy/**` or migrations without the task explicitly asking for it.
- Never read, print or commit secrets.

## 3. Definition of Done
- [ ] Tests added/updated and passing locally and in CI.
- [ ] Lint and type-check clean.
- [ ] UI changes: EN-LTR and AR-RTL snapshots updated; no hard-coded strings; logical CSS properties.
- [ ] Every new or changed string passes the checklist in `docs/19-voice-and-copy.md` §6 in both languages.
- [ ] Docs and glossary updated where needed.
- [ ] `HANDOFF.md` final state written, then removed in a final commit before merge.

## 4. Project facts
- Language: TypeScript (Node LTS) except `apps/ios` (SwiftUI).
- Package manager: pnpm; build: Turborepo.
- Orchestration: Temporal. Database: PostgreSQL via Drizzle.
- Fonts: Geist (EN), Readex Pro (AR), Geist Mono (code).
- Design source: Figma library *Diwan — Design System*.

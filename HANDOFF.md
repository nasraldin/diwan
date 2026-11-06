# HANDOFF — DIW-101 Monorepo scaffold

Branch: `diwan/DIW-101-monorepo-scaffold` (from `main` at `92fa4cc`). Task row: [docs/15](docs/15-roadmap-and-tasks.md) Phase 1.

The design handoff (DIW-001 … DIW-017, DESIGN-REFINE) that was in this file on `main` is in git history at `92fa4cc:HANDOFF.md`. Its *Next* item (iOS design) is not affected by this task.

## Status
- **Done.** PR [#8](https://github.com/nasraldin/diwan/pull/8) is green in CI and waits for owner review and merge.

## Acceptance criteria
| # | Criterion | Evidence |
|---|---|---|
| AC1 | `pnpm build test lint` (plus `typecheck`) green in CI | Local `pnpm verify`: Prettier clean, `Tasks: 49 successful, 49 total`. CI run `42252926760`, job `verify` (53 s): `Lockfile is up to date` · `All matched files use Prettier code style!` · `Tasks: 49 successful, 49 total` · `Cached: 0 cached, 49 total` |
| AC2 | Layout per [13 §2](docs/13-tech-stack.md) | `pnpm -r ls --depth -1` lists `apps/{cli,desktop,runner,server,workflows}` and `packages/{adapters,codehosts,contracts,eslint-config,i18n,policy,tokens,ui}`; docs/13 §2 updated for `eslint-config` |

## What exists
- **Workspaces:** the 12 Phase 1 packages named `@diwan/<folder>`, private, ESM. Each has `tsconfig.json` (typecheck, includes tests), `tsconfig.build.json` (emits `dist`, excludes tests), an empty `src/index.ts` and `src/index.test.ts` (entry loads; manifest name/private/type). Server-side packages get Node types; `contracts`, `policy`, `ui`, `i18n`, `tokens` stay platform-neutral (`types: []`).
- **`packages/eslint-config`:** shared ESLint 10 flat config (`strictTypeChecked` + `stylisticTypeChecked`, type imports, exhaustive switches, explicit module boundary types, Prettier last). Root `eslint.config.js` re-exports it.
- **Root:** `pnpm-workspace.yaml` (one catalog of exact versions, `catalogMode: strict`, `saveExact`, `engineStrict`, `strictDepBuilds`, `minimumReleaseAge: 1440`), `turbo.json`, `tsconfig.base.json`, Prettier, EditorConfig, `.nvmrc`, `.env.example` (no variables yet), `renovate.json`.
- **CI:** `.github/workflows/ci.yml` — frozen install, Prettier check, `turbo run build lint typecheck test`, Node from `.nvmrc`, pnpm from `packageManager`, actions pinned to SHAs, read-only token.

## Commands
- `pnpm install` · `pnpm verify` (everything CI runs) · `pnpm build|lint|typecheck|test` · `pnpm format`.

## Versions (latest stable on 2026-11-06)
Node 26.13.0 LTS · pnpm 12.18.0 · turbo 2.11.10 · TypeScript 7.0.2 (6.0.3 for lint only) · Vitest 5.1.0 · Vite 8.3.6 · ESLint 10.14.0 · @eslint/js 10.0.1 · typescript-eslint 8.72.1 · eslint-config-prettier 10.1.8 · globals 17.14.0 · Prettier 3.9.10 · @types/node 26.6.6 · actions/checkout v7.0.1 · actions/setup-node v7.1.0 · pnpm/action-setup v6.1.1.

## Decisions
- Owner: use the latest version of everything; go with the plan's recommendations (Q1–Q4).
- **TypeScript 7 + 6 split.** TS 7 has no classic compiler API, and typescript-eslint 8.72 needs TS < 6.1. TS 7.0.2 builds and type-checks; `@diwan/eslint-config` depends on TS 6.0.3 (catalog `lint`) so its peer resolves there. pnpm `overrides`/`packageExtensions` cannot redirect a peer, so a separate package is the clean way. Renovate is told to keep that one below 6.1. Remove the split when typescript-eslint supports TS 7.
- **Layout addition:** `packages/eslint-config`, needed for the split above; recorded in docs/13 §2. docs/13 §1 gains a *Lint & format* row and §4 the version rules.
- Electron, React and Vite app setup wait for DIW-107 / DIW-113; `apps/desktop` and `packages/ui` are plain TS packages now.
- Toolchain and workspaces are one commit, because the lockfile covers both and a split commit would fail a frozen install.
- Prettier ignores Markdown, `docs/` and `brand/`, so hand-written docs stay as authored.
- Lint does not catch what typecheck misses for `any` alone (TS allows explicit `any`); ESLint `no-explicit-any` and `no-unsafe-*` do. Checked by hand: an `any` in `apps/server` fails lint; a wrong manifest name fails the smoke test.

## Open items
- **Renovate app** must be installed on `nasraldin/diwan` for `renovate.json` to take effect (owner action).
- **Branch protection:** make `ci / verify` a required check on `main` (owner action; `.github` settings are outside this task).

## Next
- Owner reviews and merges the PR. Then DIW-102 `packages/contracts` in a new session from the new `main`.

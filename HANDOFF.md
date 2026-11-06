# HANDOFF — DIW-101 Monorepo scaffold

Branch: `diwan/DIW-101-monorepo-scaffold` (from `main` at `92fa4cc`). Task row: [docs/15](docs/15-roadmap-and-tasks.md) Phase 1.

The design handoff (DIW-001 … DIW-017, DESIGN-REFINE) that was in this file on `main` is in git history at `92fa4cc:HANDOFF.md`. Its *Next* item (iOS design) is not affected by this task.

## Status
- **Plan written, waiting for owner review.** No code yet.

## Acceptance criteria (contract)
| # | Criterion | Evidence planned |
|---|---|---|
| AC1 | `pnpm build test lint` green in CI (plus `typecheck`, per Part B) | CI job `ci / verify` log lines for each Turborepo task; local summary pasted in PR |
| AC2 | Layout per [13 §2](docs/13-tech-stack.md) | `pnpm -r ls --depth -1` output in PR; tree matches §2 for the Phase 1 folders |

## Plan

### Workspaces (each: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `src/index.ts`, `src/index.test.ts`)
| Path | Package name | Notes |
|---|---|---|
| `apps/server` | `@diwan/server` | |
| `apps/workflows` | `@diwan/workflows` | |
| `apps/runner` | `@diwan/runner` | |
| `apps/desktop` | `@diwan/desktop` | Plain TS package for now, see Q3 |
| `apps/cli` | `@diwan/cli` | No `bin` yet (no feature code) |
| `packages/contracts` | `@diwan/contracts` | |
| `packages/policy` | `@diwan/policy` | |
| `packages/adapters` | `@diwan/adapters` | |
| `packages/codehosts` | `@diwan/codehosts` | |
| `packages/ui` | `@diwan/ui` | Plain TS package for now, see Q3 |
| `packages/i18n` | `@diwan/i18n` | |
| `packages/tokens` | `@diwan/tokens` | |

Not created (not Phase 1 or not TypeScript): `apps/web`, `apps/ios`, `apps/android`, `packages/assistant`, `packages/templates`, `packages/skills`, `deploy/`. docs/13 §2 stays unchanged: the real layout is a subset of it, with no different names or places.

All packages: `"private": true`, `"type": "module"` (ESM), `exports` → `./dist/index.js` + types. Every package is `private`; nothing is published.

### Root files
- `package.json` — `packageManager: pnpm@<pin>`, `engines.node`, scripts `build`, `lint`, `typecheck`, `test`, `format`, `format:check` (all through `turbo run`, except Prettier which runs once at the root).
- `pnpm-workspace.yaml` — `apps/*`, `packages/*`; `saveExact: true`; `minimumReleaseAge: 20160` (14 days, supply-chain guard); `strictDepBuilds` / no allowed build scripts (none needed yet).
- `pnpm-lock.yaml` — committed.
- `turbo.json` — tasks `build` (dependsOn `^build`, outputs `dist/**`), `typecheck` (dependsOn `^build`), `lint` (dependsOn `^build`, for type-aware rules across packages), `test` (dependsOn `^build`). No remote cache.
- `tsconfig.base.json` — `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `verbatimModuleSyntax`, `isolatedModules`, `module`/`moduleResolution: NodeNext`, `target: ES2024`, `declaration`, `sourceMap`. Each package `tsconfig.json` extends it (includes tests, `noEmit` for typecheck); `tsconfig.build.json` excludes tests and emits to `dist`.
- `eslint.config.js` — flat config: `@eslint/js` recommended + `typescript-eslint` `strictTypeChecked` with project service, `eslint-config-prettier` last. `no-explicit-any` is an error (covers "no `any` in exported APIs").
- `.prettierrc.json`, `.prettierignore`.
- `vitest.config.ts` per package is not needed; each package runs `vitest run` with defaults. A shared `vitest.shared.ts` only if defaults prove wrong.
- `.nvmrc` — exact Node version.
- `.env.example` — header comment only. No setting is defined in the docs yet, so it has no variable names; later tasks add names with empty values.
- `.gitignore` — add `coverage/`, `*.tsbuildinfo`.
- `.github/workflows/ci.yml` — on `pull_request` and `push` to `main`: checkout → `pnpm/action-setup` (reads `packageManager`) → `actions/setup-node` (`node-version-file: .nvmrc`, pnpm cache) → `pnpm install --frozen-lockfile` → `pnpm format:check` → `pnpm turbo run build lint typecheck test`. Actions pinned to full commit SHAs. `permissions: contents: read`. `concurrency` cancels superseded runs.

### Smoke tests (one per package)
`src/index.test.ts` checks that the package entry module loads and that the built `package.json` facts hold (name `@diwan/<folder>`, `private`, `type: module`). `src/index.ts` is an empty ES module (`export {};`) — no exported placeholder values, no feature code. See Q4.

### Versions (exact; newest stable release published at least 14 days before 2026-11-06)
| Tool | Version | Named in docs/13? |
|---|---|---|
| Node.js | 26.13.0 (Active LTS "Lithium") | yes (Node LTS) |
| pnpm | 12.15.0 | yes |
| turbo | 2.11.10 | yes (Turborepo) |
| typescript | 6.0.3 — see Q1 | yes |
| vitest | 5.0.5 | yes |
| vite | 8.3.5 (peer of Vitest 5) | yes (desktop layer) |
| @types/node | 26.6.5 | no — see Q2 |
| eslint | 10.13.0 | no — Part B asks for it; see Q2 |
| @eslint/js | 10.0.1 | no — see Q2 |
| typescript-eslint | 8.72.0 | no — see Q2 |
| eslint-config-prettier | 10.1.8 | no — see Q2 |
| globals | 17.13.0 | no — see Q2 |
| prettier | 3.9.10 | no — Part B asks for it; see Q2 |
| GitHub Actions | `actions/checkout`, `actions/setup-node`, `pnpm/action-setup` at full SHAs | n/a |

### Commit steps (each leaves the branch green)
1. `docs(DIW-101): plan in HANDOFF.md`
2. `chore(DIW-101): root toolchain (pnpm, Turborepo, TypeScript, ESLint, Prettier, Vitest)`
3. `chore(DIW-101): Phase 1 workspaces with smoke tests`
4. `ci(DIW-101): build, lint, typecheck and test on Node LTS`
5. `docs(DIW-101): handoff final state` (+ docs/13 row if Q2 = yes)

Then: full local run, fresh-context review subagent against AC + P1–P10 + Part A, push branch, open PR `DIW-101 Monorepo scaffold`.

## Open questions (need owner answer before code)
- **Q1 · TypeScript 6.0.3 or 7.0.2?** TS 7 (native compiler) is latest, but `typescript-eslint` 8.72 supports only `typescript >=4.8.4 <6.1.0`, so type-aware linting would not work on 7. Recommend **6.0.3**, and move to 7 when typescript-eslint supports it.
- **Q2 · Lint/format tools not named in docs/13.** Part A §4 allows only dependencies docs/13 names; Part B explicitly asks for ESLint and Prettier, and §4 says DIW-101 "may add the toolchain". I read ESLint, Prettier, typescript-eslint, @eslint/js, eslint-config-prettier, globals and @types/node as that toolchain. Recommend adding one row to docs/13 §1 (*Lint & format: ESLint + typescript-eslint, Prettier*) in this PR so the two docs agree. OK?
- **Q3 · Framework deps now or later?** Recommend `apps/desktop` and `packages/ui` stay plain TS packages here; Electron, React and Vite app config arrive with DIW-107/DIW-113, so this PR adds no dependency that no code uses.
- **Q4 · Smoke test shape.** Recommend an empty entry module plus a test that it loads and that the manifest is correct (above), rather than exporting a dummy value, which Part A §5 would count as a placeholder.

## Done
- Read Part A/B, 01, 13, 15, 16, ADR-0001 … 0011, 03 (§1–2), 14, README, CLAUDE.md. Checked latest package versions and peer ranges on npm.

## Next
- Owner answers Q1–Q4 → implement commit steps 2–5.

## Decisions
- Branch upstream unset so nothing can be pushed to `main` by accident.
- Version rule: newest stable ≥ 14 days old, enforced going forward by `minimumReleaseAge`.

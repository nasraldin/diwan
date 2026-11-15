# Neutral names Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** the product name appears in one configuration file and in the brand assets, and nowhere else in code or configuration, so that choosing the final name changes nothing but that file.

**Decision:** [ADR-0022](../../adr/0022-product-name-in-one-place.md) (proposed; the rule is the owner's, 16 November 2026). It answers DIW-899.

**Plan status:** proposed on 16 November 2026. The design system file is already done (below). No code task is approved and nothing in code is changed.

**Architecture:** no new container, store or service. One new configuration file, `config/brand.json`, with its schema in `packages/contracts`.

## What exists today

Checked on 16 November 2026 against `main` (17254bb): the name appears about 2,360 times in 374 of 969 code and configuration files. The breakdown is in [ADR-0022](../../adr/0022-product-name-in-one-place.md#context).

Already done in the design system file (unpublished):

- All 323 variables' code syntax is `var(--ds-…)` (was `var(--eg-…)`).
- No part, variant, layer, style, variable or page name contains the name (161 renamed: *Ask Assistant Button*, *Assistant Avatar*, `Sender=Assistant` and others).
- Variables `brand/name`, `brand/name-latin` and `brand/name-arabic` hold the name; 78 text layers that show exactly the name are bound to them.

## Global constraints

- **Mechanical and behaviour-preserving.** Each task renames; none changes behaviour. `pnpm verify` and `pnpm e2e` pass before and after, with no test changed except for the names in it.
- **No aliases.** Nothing is released, so old names are removed, not kept beside the new ones.
- **One kind per pull request**, so a failure points at one kind of change.
- **`infra/**`, `.github/**`, `deploy/**` and migrations** are touched only by the task that names them below; that task asks for it explicitly.
- **Generated files are regenerated, not edited:** the token CSS and Swift packages, the OpenAPI document and the Swift client, the lockfile.
- **No dependency is added.**

## Order

```mermaid
flowchart LR
  T918["DIW-918<br/>brand configuration"]
  T919["DIW-919<br/>tokens to --ds-*"]
  T920["DIW-920<br/>packages to @repo/*"]
  T921["DIW-921<br/>environment to APP_*"]
  T922["DIW-922<br/>system identifiers from brand config"]
  T923["DIW-923<br/>strings interpolate the name"]
  T924["DIW-924<br/>documents and the check"]
  T925["DIW-925<br/>design: remaining text"]

  T918 --> T922
  T918 --> T923
  T919 --> T924
  T920 --> T924
  T921 --> T924
  T922 --> T924
  T923 --> T924
```

DIW-919, DIW-920 and DIW-921 do not depend on each other; they touch many of the same files, so they are done one after another, not in parallel.

## DIW-918: Brand configuration

### Files and ownership

`config/brand.json` (new), `packages/contracts` (its schema and a typed reader), tests.

### Interfaces

```ts
type Brand = {
  name: { en: string; ar: string };
  cliName: string;          // the command people type
  appId: string;            // reverse-DNS id for the desktop app
  urlScheme: string;        // without "://"
  dataDirName: string;
  databaseName: string;
  temporalNamespace: string;
  keychainService: string;
  domains: { app: string; docs: string };
};
```

### Acceptance cases

- [ ] The file holds today's values, so nothing changes yet.
- [ ] The schema refuses a missing or empty field, a scheme or id with characters the systems do not allow, and unknown fields; the reader fails closed.
- [ ] The reader works in the main process, the server, the runner, the CLI and build scripts, and adds no dependency.

## DIW-919: Tokens to `--ds-*`

**Depends on:** the design system library is published with the new code syntax (already set).

### Files and ownership

`packages/tokens` (the generator, its tests and its generated CSS and Swift output), every file that uses `var(--dw-…)` in `packages/ui` and `apps/*`, [13 §3](../../13-tech-stack.md).

### Acceptance cases

- [ ] The generator accepts `--ds-*` and refuses any other prefix; the snapshot of Figma variables is refreshed from the library.
- [ ] No `--dw-` remains in the repository; visual snapshots are unchanged pixel for pixel.
- [ ] The Swift token package is regenerated; its type and member names carry no product name.

### Implementation steps

- [ ] **1.** Refresh the Figma snapshot; update the generator's prefix and tests; regenerate.
- [ ] **2.** Replace every use (about 2,020) by script; review the diff by file type.
- [ ] **3.** `pnpm verify` and `pnpm e2e`; compare snapshots.

## DIW-920: Packages to `@repo/*`

### Files and ownership

Every `package.json`, import, `tsconfig` path, Turborepo filter, ESLint configuration and CI filter that names a workspace package; the lockfile (regenerated).

### Acceptance cases

- [ ] The eleven workspace packages are `@repo/<name>`; no `@diwan/` remains.
- [ ] `pnpm install --frozen-lockfile` works from a clean checkout; build, lint, type-check and tests pass in every workspace.
- [ ] Package `author` and `license` fields still pass `pnpm check:governance`.

## DIW-921: Environment variables to `APP_*`

**This task is asked to change `deploy/**`, `infra/**` and `.github/**`** where they name these variables.

### Files and ownership

Every reader of a `DIWAN_*` variable in `apps/*` and `scripts/`, the Compose files and deployment documents, CI workflows, [13](../../13-tech-stack.md), [03](../../03-architecture.md), [14](../../14-security-and-privacy.md).

### Acceptance cases

- [ ] Each of the variables (about thirty) is `APP_<same suffix>`; a table in the pull request lists old and new.
- [ ] The server refuses to start with a clear message when it sees an old `DIWAN_*` variable set, so a stale deployment file is noticed and not silently ignored.
- [ ] The secret-file and backup variables keep their fail-closed behaviour; their tests pass with only the names changed.
- [ ] Documents and examples show the new names only.

## DIW-922: System identifiers from the brand configuration

**Depends on:** DIW-918.

### Files and ownership

`apps/desktop` (electron-builder configuration, protocol registration, the data folder, Keychain use, passkey RP ID), `apps/server` and `apps/runner` (database and Temporal names, data folder), `apps/cli`, their tests.

### Acceptance cases

- [ ] `productName`, the app id, the URL scheme, the data folder, the database and Temporal names and the Keychain service are read from the brand configuration and written nowhere else.
- [ ] Changing a value in a test fixture changes the built app's name, id and scheme, proving nothing is hard-coded.
- [ ] The passkey RP ID and signing identifiers follow [ADR-0014](../../adr/0014-owner-account-and-device-sessions.md) unchanged; only where they are read from moves.
- [ ] A note for developers says the local data folder is recreated; nothing is migrated because nothing is released.

## DIW-923: Strings interpolate the name

**Depends on:** DIW-918.

### Files and ownership

`packages/i18n` catalogs and their tests, the [glossary](../../glossary.md), [19](../../19-voice-and-copy.md).

### Acceptance cases

- [ ] No catalog entry in any language spells the name; each uses `{brand}`, filled from the brand configuration in that language.
- [ ] Feature terms do not contain the name: the glossary's assistant, entry point and notch terms are renamed by role, with the Arabic checked by [19 §6](../../19-voice-and-copy.md).
- [ ] Arabic sentences still read naturally with the name interpolated (gender and prepositions checked for each sentence, since a new name may differ).
- [ ] Notification templates and channel messages follow the same rule.

## DIW-924: Documents and the check

**Depends on:** DIW-919–923.

### Acceptance cases

- [ ] `pnpm check:governance` fails when the name appears in a code or configuration file outside `config/brand.json`; the allowlist is that file and `docs/`.
- [ ] Document file names carry no product name; links are updated; prose keeps the working name.
- [ ] `AGENTS.md`, `README.md` and [16 §6](../../16-conventions.md#6-naming) state the rule.
- [ ] The *Names* notes in the specifications written on 16 November are removed.

## DIW-925: Design: the remaining text

A design task: status in [`docs/design/HANDOFF.md`](../../design/HANDOFF.md).

- [ ] **1.** When the name is chosen: change `brand/name`, `brand/name-latin` and `brand/name-arabic`, then replace the name in the text layers that contain it inside a longer string (393 on 16 November, 51 of them on the brand pages) with one script, and review the Arabic sentences.
- [ ] **2.** Twenty text properties whose default is the name: set the default from the variable.
- [ ] **3.** The file's own name and the other Figma files (Desktop App, iOS & iPadOS, Mockups): by the owner, in Figma.
- [ ] **4.** The logo, wordmark and app icons on the brand pages.

## Risks

| Risk | Mitigation |
|---|---|
| A 2,000-line mechanical diff hides a real change | One kind per pull request; scripted replacement; snapshots must match exactly |
| A deployment keeps old variable names and starts with defaults | The server refuses to start when it sees an old name (DIW-921) |
| A neutral name collides with a tool's own (`APP_*`, `@repo/*`) | Checked in each task before replacing; the prefix is one constant in the generator and one scope in the workspace file |
| The name creeps back in | The governance check (DIW-924) |
| Arabic grammar breaks when the name is interpolated | Each sentence reviewed in DIW-923, and again when the name changes |

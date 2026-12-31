# 13 · Tech stack

[Workflow automation](diwan/workflow-events.md) · Authenticate event sources.

[Interaction Engine](diwan/interaction-surfaces.md) · Qualify OS consent and isolated input.

[Infrastructure Engine](diwan/infrastructure-platforms.md) · Qualify integrations by capability.

[Delivery Engine](diwan/devops-infrastructure.md) · Qualify each provider capability independently.

[Quality Engine](diwan/quality-platforms.md) · Discover test adapters and load only approved tooling.

[Execution environments](diwan/environment-providers.md) · Support standalone operation and optional Marsa.

[Project architecture](diwan/project-git.md) · Keep hardened Git for writes. Qualify gix for reads.

[Session architecture](diwan/session-terminal.md) · Qualify Rust terminal adapters on Unix and Windows.

[Workspace architecture](diwan/ui-design.md) · Use Rust contracts with GPUI, React, SwiftUI and Jetpack Compose adapters.

[Identity architecture](diwan/identity-access.md) · Use a unified Rust policy evaluator and tenant-scoped data paths.

[Recovery architecture](diwan/recovery-benchmarks.md) · Separate service recovery time from hydration.

[Distribution architecture](diwan/distribution-benchmarks.md) · Track transfer, installed and transient size separately.

[Reliability architecture](diwan/telemetry.md) · Use Rust tracing and optional OpenTelemetry export.

[Communication architecture](diwan/communication.md) · Connect streams serve clients and secure outbound WebSockets serve runners.

[Extension architecture](diwan/extensions.md) · Qualify optional WASM hosts before adoption.

[On-demand local inference](diwan/ai-context.md) · ADR-0040

[Database selection and scaling](diwan/storage.md) · ADR-0039

[Platform enforcement and capability probes](diwan/resources.md) · ADR-0038

[Security evaluation](diwan/security-benchmarks.md) compares embedded Rust, Cedar and applicable OPA/Rego integration. [Execution providers](diwan/isolation.md) include optional Marsa. No selection or supported host matrix is implied by candidate names.

The [workflow evaluation](diwan/delivery.md#required-experiments) covers embedded Rust for lightweight personal use and server candidates for shared use. [ADR-0036](adr/0036-supervision.md) selects the control boundary and leaves engine selection open.

## Target stack

[ADR-0033](adr/0033-diwan.md) adopts Rust for service, runner, CLI and native core, GPUI for desktop and React for web. Use [component contracts](diwan/system.md) and [parity gates](diwan/delivery.md). Preserve the existing schema during transition. The entries below record historical and installed dependencies unless updated in section 7.

This table includes both implemented and planned technology choices. Installed dependencies are defined by the workspace manifests and `pnpm-workspace.yaml`; a choice listed here is not evidence that its integration exists. Current implementation boundaries are in the [roadmap snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot). Rationale lives in the [ADRs](adr/README.md).

## 1. Summary

| Boundary | Current source | New work |
|---|---|---|
| Domain | Rust decision library, existing Go operations | One modular Rust core with pure rules and transactional application commands |
| UI | Electron and React beta | GPUI desktop, React web and native mobile clients |
| Authority | Go node serving desktop and Compose | Rust service and CLI using the same versioned Protobuf boundary |
| Execution | Go outbound runner, Claude Code and Codex | Rust runner with explicit capability, isolation and grant checks |
| Storage | Beta PostgreSQL | Personal SQLite WAL, server PostgreSQL, Neo4j primary on demand and an intentional lightweight graph |
| Workflows | No installed engine | Qualify replay, effects, timers, cancellation and resource use before choosing an engine |
| Distribution | One `diwan` executable and a separately managed service | Verify identity, provenance, clean install, backup and removal on every platform |

[ADR-0062](adr/0062-clean-cutover.md) supersedes previous package layouts. The [decision index](adr/README.md) preserves historical evidence.

## 2. Repository layout

| Path | Scope |
|---|---|
| `crates/domain` | Dependency-free Rust decisions and executable examples |
| `proto/app` and `scripts/proto` | Service contract, permission annotations, pinned generators and checks |
| `node` | Current node, CLI, runner, adapters, migrations and generated Go bindings |
| `packages/api-client` | Generated TypeScript client, service OpenAPI and desktop transport |
| `packages/contracts` | Local validation and generated Swift messages and client |
| `apps/desktop` | Working beta UI, integration and installer tests |
| `packages/ui`, `packages/tokens`, `packages/i18n` | Client presentation assets and localization |
| `deploy` and `.github` | Self-hosted deployment, recovery and qualification |

## 3. Design tokens pipeline

Figma variables (Primitives, Color Light/Dark, Dimension, Language English/العربية) → exported JSON → `packages/tokens` build. Every name comes from the variable's **code syntax** in Figma (WEB `var(--ds-…)`, iOS `Color.dw.…`), so Dev Mode and code use the same names. The generator fails if a variable has no code syntax, a name is used twice or an alias is broken.

| Step | File |
|---|---|
| Export (read-only, through the Figma Plugin API, e.g. Figma MCP `use_figma`) | `packages/tokens/figma/export-variables.js` |
| Committed export | `packages/tokens/figma/variables.json` |
| Generate (`pnpm --filter @diwan/tokens generate`) | `css/tokens.css`, `src/generated/tokens.ts`, `swift/Sources/DesignTokens/Tokens.swift` |

Outputs (all committed; a test fails when they don't match the export):

- `tokens.css` (`@diwan/tokens/tokens.css`) — `--ds-*` CSS variables. Primitives and dimensions on `:root`; semantic colours alias primitives (`--ds-bg-canvas: var(--ds-ink-50)`). Colour follows the OS (`prefers-color-scheme`) unless `data-theme="light"|"dark"` is set (S09 theme System/Light/Dark). Language values follow direction: `[dir="rtl"]` is العربية (Readex Pro, taller line heights, letter-spacing 0), `[dir="ltr"]` and the root are English. `--ds-font-sans` is the font chosen for the language (`--ds-font-default-ui-en` or `--ds-font-default-ui-ar`, Readex Pro by default), then `"Readex Pro"` and the system sans; `--ds-font-mono` is the chosen code font (IBM Plex Mono by default), then the system monospace. The fallbacks are added by the generator; Figma keeps one family per mode. An LTR island inside Arabic (`<bdi dir="ltr">` for code, keys, paths) gets the English values; code uses the code font anyway.
- `DesignTokens` Swift package (`packages/tokens/swift`) — `Color.dw.*` (dynamic light/dark), `CGFloat.dw.*` (spacing, radius, layout) and `DWLanguage` (`.english`, `.arabic`, read as `@Environment(\.dwLanguage)`). Primitives stay internal: Swift exposes semantic colours only. Minimums iOS 16 / macOS 13 (`Locale.Language`); apps/ios sets its own, higher target. Test: `pnpm --filter @diwan/tokens swift:test` (needs SwiftUI, so macOS). CI runs it as the `tokens swift (macos)` job in `.github/workflows/ci.yml` on macOS, after Verify, only when `packages/tokens/**` changes; it is not a required check.
- TypeScript constants (`@diwan/tokens`) — the same tokens with resolved values, keyed by Figma name, for charts; `cssVar(name)` returns the code syntax.

To change a token: edit the variable in Figma (set its code syntax if it is new), run the export script, save the result as `figma/variables.json`, then run `generate`.

## 4. Message catalogs (`packages/i18n`)

- `src/locales/en.json` and `src/locales/ar.json` (also exported as `@diwan/i18n/en.json` and `@diwan/i18n/ar.json`). Keys are flat and dotted, values are ICU MessageFormat. Both files have the same keys; a test fails otherwise.
- Key namespaces: `glossary.<codeIdentifier>` for the [glossary](glossary.md) concepts (where one identifier names two concepts, or one concept has two terms, the key names the term: `glossary.machine` and `glossary.runner`, `glossary.dependsOn` and `glossary.blocks`). Terms that are values of a list have their own namespace: `mode.*`, `preset.*`, `approval.*`, `status.<StatusBadge id>`, `severity.<Severity id>`, `severityGroup.<Severity id>` (the plural group labels of the notification routing rows: Updates / «التحديثات»), `nav.*`, `layout.*`, `risk.*`, `count.<noun>` (plurals), `textCheck.<code>` (the reasons `validateCatalog` reports), `settings.<setting key>.label|description`, `validation.<ValidationMessage>`, `validation.issue.<Zod issue code>`, `error.<ApiErrorCode>` (what a failed API call says) and `scope.<ScopeLevel>`. `src/contracts.test.ts` ties each namespace that mirrors a contract list to that list, in both directions (every value has text, and no key is left over): `mode.*` to `AutonomyMode`, `preset.*` to `PresetId`, `risk.*` to `Risk`, `scope.*` to `ScopeLevel`, `status.*` to `StatusBadge`, `error.*` to `ApiErrorCode`, `settings.*` to the settings catalog and `validation.*` to `ValidationMessage`; `severity.*` and `severityGroup.*` have text for every `Severity`. `approval.*`, `nav.*`, `layout.*` and `count.*` are labels with no contract list. The auth notifications have `notification.auth.*` and `notificationAction.*`.
- Each built feature adds its own namespace, owned by the task that built it: `controlPlane.*` (DIW-107), `firstRun.*` and `signIn.*` (DIW-111), `shell.*`, `runner.*`, `home.*`, `run.*` and `start.*` (DIW-113), `usage.*` (DIW-114) and `policy.*` (DIW-401). Every key in every namespace passes the same catalog and copy tests.
- Bidi: in Arabic messages every Latin, code or symbol run (`Telegram`, `09:30`, `<50`, `a–f`, `https://`) sits in a left-to-right isolate, U+2066 … U+2069, written as `\u2066` / `\u2069` escapes in `ar.json`. Plain numbers and sentence punctuation stay outside. Setting descriptions are one-line helpers with no full stop.
- Plurals: Arabic messages carry all six forms (`zero`, `one`, `two`, `few`, `many`, `other`); English uses `=0`, `one` and `other`, so both say "No projects" / «لا مشاريع» at zero.
- `createI18n(locale)` returns a configured i18next instance (i18next-icu, flat keys, no fallback to English, Western digits). `intlLocale(locale)` gives the tag for `Intl` (`en-GB`, `ar-u-nu-latn`); `direction(locale)` the `dir`. `validationMessageKey(issue)` turns a Zod issue into a key: the contract's own `validation.*` key, or the generic one for its code.
- `validateCatalog(tag, messages, { base, context, resolved })` checks any catalog, pack or custom text against [21 §5](21-languages-and-text.md) (errors and warnings with `textCheck.*` reasons); `src/context.json` holds translator context, protected groups and argument samples; `parseMessage` reads the ICU subset ([21 §3](21-languages-and-text.md)); `fixtures/icu-format.json` is the shared format fixture for other formatters (Swift).
- Tests keep the catalogs honest: every `ValidationMessage` key and every setting label and description from `@diwan/contracts` has text in both languages; every term in `docs/glossary.md` has a key with exactly its English and Arabic; both built-in catalogs pass `validateCatalog` with no errors and no warnings; and the machine-checkable rules of [19 §6](19-voice-and-copy.md) in `src/copy.test.ts`: Latin in Arabic only for allowed names and always isolated, no joined prefixes, «» quotes and Arabic punctuation, Western digits, none of the calques in the 19 §4 table, curly quotes and apostrophes, British spelling for the words 19 §3 gives as examples, none of the words in 19 §1 rule 5 and the §3 list of words to avoid, and none of the button labels 19 §3 rules out (“OK”, “Submit”, “Yes”, “Click here”). The other rules of 19 need a reader: register, verbal nouns on Arabic buttons, sentence case, length, digits for numbers, full stops, em dashes, exclamation marks, and the vague words of 19 §1 rule 4 (“item”, “entity”, “operation”; “work item” is a glossary term, so no test can ban the word).

## 5. Versions policy

Pin exact versions in lockfiles; Renovate opens weekly PRs (handled by Diwan itself once phase 2 lands). Renovate signs off its commits (`commitBody` in `renovate.json`), so its PRs pass the DCO check; the maintainer reviews and merges them like any other. Agent CLIs/SDKs are upgraded only after adapter contract tests pass.

- Every dependency version is exact and lives once, in the pnpm catalog in `pnpm-workspace.yaml`. Workspaces refer to it with `catalog:`.
- `engines` in the root `package.json` are minimums (`>=`, `^`), enforced by `engineStrict`; Renovate widens them instead of pinning. The exact versions live in `.nvmrc` and `packageManager`.
- Security `overrides` live in `pnpm-workspace.yaml`. Each has a comment with the advisory, the condition for removing it, and a tracking issue (e.g. minimatch → #13).
- Security fix PRs come from Renovate (`vulnerabilityAlerts`), without the release-age wait. Dependabot alerts stay on as Renovate's input; Dependabot's own security-update PRs are off.
- Swift packages (`packages/contracts/swift`) are pinned with `exact:` in `Package.swift`, and `Package.resolved` is committed. CI runs the portable tests on Linux and the Apple client tests on macOS for trusted Swift changes ([16 §8](16-conventions.md)).
- Node.js version: `.nvmrc` (current LTS). pnpm version: `packageManager` in the root `package.json`.
- Go version: `.go-version`, exact; `node/go.mod` states only its minor as the language version. The Go tools are pinned by module version in `scripts/go/check.mjs` and checked against the Go checksum database when `go run` fetches them. Go module dependencies are pinned in `node/go.mod` and `node/go.sum`.
- pnpm refuses releases younger than 24 hours (`minimumReleaseAge`); Renovate uses the same delay.
- Install scripts run only for packages set to `true` under `allowBuilds` in `pnpm-workspace.yaml` (`strictDepBuilds` fails the install on any other). Today: `@embedded-postgres/*` (restores the symlinks in its Postgres binaries). esbuild is set to `false`: its script only re-checks a binary that is already in place. electron-winstaller (brought by electron-builder for Squirrel.Windows installers) is set to `false`: its script only picks a 7-Zip binary, and the Windows package is an NSIS installer, not Squirrel. Electron 45 has no install script: it downloads its binary on first use and checks it against the `checksums.json` inside its npm tarball, whose integrity the lockfile pins.
- **Beta packaging.** Use the desktop build manifest and the [implementation snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot) to verify bundled services.
- Beta schema changes use ordered SQL in `node/internal/store/migrations`. Test an empty database and the supported upgrade path. The [cutover rules](adr/0062-clean-cutover.md) govern retired formats.
- TypeScript 7 builds and type-checks every workspace. `packages/eslint-config` alone uses TypeScript 6.0 (catalog `lint`), because typescript-eslint needs the classic compiler API that TypeScript 7 no longer ships. Move it to 7 when typescript-eslint supports it.

## 6. Community dependency and platform rules

Mandatory Community dependencies must be open source, self-hostable and usable without a paid scale/collaboration tier or required hosted account. Prefer permissive licences where practical. Review every new runtime, driver, image, viewer and bundled tool for compatibility, redistribution, offline installation and attribution before adding it. Optional cloud connectors use the user's own service accounts; they do not become core requirements.

The [platform requirements](02-product-requirements.md#217-community-platform-expansion) identify new capabilities, not an approved dependency list. Tart, QEMU, containers, Android SDK, xtool, Monaco and LibreOffice are integration targets subject to host/toolchain and licence review. [ADR-0034](adr/0034-knowledge-graph.md) selects Neo4j from the first graph milestone. Vector storage, environment adapters, database drivers and extension loading remain subject to their own evaluation. Do not create the illustrative package tree from the product discussion as empty packages.

Public extension APIs and their SDK remain Community. Commercial modules belong in a separate repository and must not enter Community's dependency graph. See [24](24-extensions-and-distributions.md).

## 7. Approved target tools

| Area | Selection and status |
|---|---|
| Operational state | SQLite WAL for Lite, Balanced and Local AI by default. PostgreSQL for Pro, Team Server and Distributed. [Custom choices](diwan/setup.md) must respect authority requirements. |
| Orchestration | Compare Temporal and Rust/PostgreSQL under the same recovery fixtures before selection |
| Architecture graph | [Neo4j](diwan/graph.md) on demand for managed services. Lite defaults to Relational Graph and supports Neo4j independently. Remote endpoints remain externally managed. |
| Semantic vectors | pgvector proposed, not installed/approved by implication |
| Indexing | Evaluate Tree-sitter/SCIP and Enola against actual extraction coverage |
| Isolation | Supported Tart, QEMU/WHPX, KVM/libvirt and selectable alternatives under capability/policy routing |
| Web tools | Playwright planned default repeatable tests; ego-lite selected optional agent-browser integration |
| Mobile tooling | Official Android SDK/Emulator/ADB; Xcode on eligible Mac; xtool for compatible build/device paths |
| Files/Office | Monaco and LibreOffice selected integration targets; safe PDF/media renderers and evaluated workbook extraction |

Selections describe the target, not installed dependencies or universal platform support. See the focused platform specifications and [delivery tasks](15-roadmap-and-tasks.md#approved-platform-implementation-backlog).

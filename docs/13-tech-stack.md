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

| Layer | Choice | Why |
|---|---|---|
| Beta languages | Go, TypeScript and generated Swift packages | Keep the existing build until parity is proven |
| Beta node | Go as pinned in .go-version | Compatibility and deployment baseline |
| Compatibility contract | **Protocol Buffers** in `proto/`, checked by **buf 1.76.0** (lint `STANDARD`, breaking changes `FILE` against main) and validated by **protovalidate** (rules declared in the schema; `buf.build/go/protovalidate` 1.4.1 behind `connectrpc.com/validate` 0.9.0 on the server). Served with **Connect v2.0.2** (Go). Generated and committed: Go (`node/internal/gen`), TypeScript (`@diwan/api-client`: protobuf-es 2.17.0, connect-es 2.3.0), Swift (in `packages/contracts/swift`: the messages in `NodeAPI`, swift-protobuf 1.42.1, built on every platform; the Connect client in `NodeAPIClient`, connect-swift 1.2.3, Apple platforms only) and an OpenAPI 3.1 document (protoc-gen-connect-openapi 0.30.0). `pnpm proto` regenerates; `pnpm check:proto` fails on a stale file. Tools pinned in `scripts/proto/go.mod` | ADR-0025; DIW-950 (Connect on every client), DIW-953. Connect v2 rather than v1: the current major since 7 October 2026, the same wire protocol the DIW-950 spike measured, and the one the validation interceptor is built on |
| Runtime | **Node.js LTS** | Best compatibility with node-pty and agent SDKs |
| Monorepo | **pnpm + Turborepo** | Shared contracts across server, runner, desktop, web |
| API | **Fastify + Zod**, OpenAPI generated, **`@fastify/rate-limit`** for the TypeScript server's request budget ([PR #158](https://github.com/nasraldin/diwan/pull/158)) | Fast, mature; one schema source |
| Realtime | **WebSocket** (`@fastify/websocket`) | Live runs, board, notifications |
| Database (Go baseline) | **PostgreSQL 18** through **pgx 5.13.0** (`github.com/jackc/pgx/v5`); migrations are SQL files embedded in the node and applied by its own migrator, forward only (`node/internal/store`). Tests start a throwaway PostgreSQL 18.7.0 from zonky's pinned builds, unpacked with `github.com/ulikunitz/xz` 0.5.17 (`node/internal/store/pgtest`) | DIW-955 |
| Identity (Go baseline) | Passwords: **argon2id** from `golang.org/x/crypto` 0.59.0 (`argon2`), with the TypeScript server's parameters (64 MiB, 3 passes, 4 lanes) and PHC format; NFC from `golang.org/x/text` 0.44.0 (`unicode/norm`). The node's connection pool is `pgxpool` (pgx 5.13.0). The breached-password list is the TypeScript server's file, embedded (`node/internal/auth`). Passkeys: **go-webauthn 0.18.2** (`github.com/go-webauthn/webauthn`; CBOR through `fxamacker/cbor/v2` 2.9.4), with the TypeScript server's settings (discoverable, user verification required, no attestation, only the configured origins) and a counter that must move up; TOTP (RFC 6238, HMAC-SHA-1, 6 digits, 30 s), recovery-code hashing (HKDF and HMAC-SHA-256) and AES-256-GCM for secrets on the standard library | DIW-956, DIW-957 |
| Supervisor (Go baseline) | `node/internal/supervisor`: process identity (exact argument vector and start time) through **gopsutil 4.26.10** (`github.com/shirou/gopsutil/v4`) on macOS, Linux and Windows; the data-folder lock through `flock` (macOS, Linux) and an unshared lock file via **golang.org/x/sys 0.50.0** (Windows); PostgreSQL from the pinned build (`supervisor/pgdist`, shared with the store's tests) started with `pg_ctl` so it outlives the node | ADR-0023 point 3; DIW-969 |
| Database | **PostgreSQL + Drizzle ORM** (driver `pg`; `drizzle-kit` generates migrations) | Relational state + append-only events; `LISTEN/NOTIFY` wakes the event stream ([03 §2.1](03-architecture.md)) |
| Orchestration | Compare Temporal and Rust/PostgreSQL under the same recovery fixtures before selection |
| Orchestration (Go baseline) | **Temporal server 1.32.2** as a library in the node's process, on two databases of the node's PostgreSQL, with the **Go SDK 1.50.0** (API 1.63.5), behind `node/internal/flows` (the only package that may import Temporal; `flows/temporal`). Every Temporal port requires mutual TLS with certificates made in memory at each start; the frontend serves no HTTP. OpenTelemetry 1.45.0 comes with it; Temporal holds it below the 1.47 fix of GHSA-q7gw-24fr-5p69 (owner's decision pending, PR #93) | ADR-0026 points 1–6; DIW-949 (inside the node), DIW-968 |
| Policy | Own TS rules engine → Cedar later | ADR-0005 |
| Auth (current owner model) | **argon2id** from `node:crypto` (passwords, `m=65536,t=3,p=4`), **`@simplewebauthn/server`** 14.1.0 (passkeys/Touch ID; the only auth dependency), TOTP (RFC 6238) on `node:crypto`, **AES-256-GCM** from `node:crypto` for secrets kept at rest (TOTP secrets, code-host tokens), rotating refresh tokens | Single owner, strong defaults, one dependency — [ADR-0014](adr/0014-owner-account-and-device-sessions.md) |
| Code hosts | **Octokit** + GitHub App (manifest flow), **@gitbeaker/rest** (GitLab REST v4, self-hosted), `simple-git` + git CLI | `packages/codehosts` behind one interface — ADR-0008 |
| Desktop and the node | Electron **45.2.3** finds or installs **diwan** (Go) and talks to it over the local socket. The package does not contain PostgreSQL, Temporal or Node.js. The node starts PostgreSQL on the machine and keeps running after the app quits | [03 §2.7a](03-architecture.md); DIW-975 |
| Assistant | Same adapters + direct provider SDKs for quick tier; MCP tool host; optional **Ollama** for local model | ADR-0009 |
| Runner | Node daemon (launchd/systemd, or embedded in the desktop app) + adapters; **`ws`** for its outbound channel (Node's built-in WebSocket cannot set request options the runner needs), **pino** logs, keys in the OS keychain via `security` / `secret-tool` | [ADR-0015](adr/0015-runner-identity-and-channel.md) |
| Desktop | **Electron + React + Vite** | node-pty + xterm.js native; same stack as VS Code/Cursor — ADR-0004 |
| UI kit | **Tailwind + shadcn/ui (Radix)**, TanStack Query, Zustand, dnd-kit, Monaco diff, xterm.js. In use (DIW-113): **React 19.3.1**, **@radix-ui/react-dialog 1.3.1**, **@xterm/xterm 6.0.0**, fonts from **@fontsource** and **@fontsource-variable** (Readex Pro 5.3.0, IBM Plex Mono 5.3.2 and the other Figma font options in [12 §3](12-design-system-and-brand.md#3-typography), pinned in the pnpm catalog); `packages/ui` styles are plain CSS files on the `--ds-*` tokens (logical properties only, a test checks), not Tailwind | Accessible primitives with RTL support |
| i18n (web/desktop) | **i18next** + ICU messages, `dir="rtl"`, CSS logical properties | Arabic/English |
| iOS & iPadOS | **SwiftUI (Swift 6)**, `NavigationSplitView`, `swift-openapi-generator` (+ `swift-openapi-runtime`, `swift-openapi-urlsession`, which the generated client needs), ActivityKit, WidgetKit, LocalAuthentication | One app, adaptive iPhone/iPad layouts — ADR-0010 |
| Android (Phase 6, on hold) | **Kotlin + Jetpack Compose** (Material 3), OpenAPI-generated client, FCM, BiometricPrompt, Glance widgets | ADR-0010 |
| Push | APNs (token-based) via `@parse/node-apn` or `apns2` | |
| Telegram | **grammY** | |
| WhatsApp | WhatsApp Business Cloud API | |
| Email | SMTP / Resend + **React Email** | |
| Logs/tracing | **pino + OpenTelemetry** | |
| Lint & format | **ESLint** (flat config) + **typescript-eslint** (strict, type-aware), **Prettier** | One shared config in `packages/eslint-config` |
| Tests | **Vitest**, **Playwright** (desktop/web, incl. RTL snapshots; the desktop launch test drives Electron with `playwright-core` 1.65.0), Swift Testing | Server tests run against a real Postgres: `embedded-postgres` (the same engine the desktop embeds), or `APP_TEST_DATABASE_URL` for another one such as the Compose container |
| Packaging | Docker Compose (server), **electron-builder 26.18.0** (desktop: macOS `.app`; Linux AppImage and `.deb` (building the `.deb` needs `ar`, from binutils); Windows NSIS installer; each x64 and arm64, [03 §2.7b](03-architecture.md), DIW-888), Xcode Cloud / TestFlight (iOS) | |
| Network | Current private deployment: **Tailscale** and the transport rules in ADR-0015 | Target Community must also support local/on-premises and air-gapped networks; new transport support needs a security design |

### Temporal: production use and licensing

Temporal is a workflow candidate and part of the existing Compose baseline. The [open-source Temporal Server](https://github.com/temporalio/temporal/blob/main/LICENSE) uses the MIT licence and can be self-hosted in production without a paid Temporal licence. Keep its copyright and licence notices when distributing it. [Temporal Cloud](https://docs.temporal.io/production-deployment) is an optional managed service a consumer may choose; it is not required to run Diwan in production.

The desktop no longer starts `temporal server start-dev` (DIW-975). Compose still runs a Temporal service. A [production deployment](https://docs.temporal.io/production-deployment) uses a properly configured self-hosted Temporal Service or Temporal Cloud. This is a deployment and operations distinction, not a licence upgrade.

## 2. Repository layout

A folder followed by a task key does not exist yet; that task creates it.

```
diwan/
├─ apps/
│  ├─ server/          # Fastify API, WebSocket, notifications, GitHub/Telegram webhooks
│  ├─ runner/          # Runner daemon (runs activities on dev machines)
│  ├─ desktop/         # Electron shell; the node on this Mac is diwan (src/node, DIW-975)
│  ├─ web/             # Browser build of the UI (DIW-503)
│  ├─ ios/             # SwiftUI app for iPhone + iPad (Xcode project; DIW-303)
│  └─ android/         # Kotlin + Compose app (Phase 6, on hold)
├─ packages/
│  ├─ contracts/       # Zod schemas: entities, events, settings, actions → OpenAPI (+ swift/ AppAPI client, and NodeAPI/NodeAPIClient generated from proto/)
│  ├─ api-client/      # The TypeScript client generated from proto/, and its OpenAPI document (DIW-953)
│  ├─ policy/          # Policy engine (pure TS)
│  ├─ adapters/        # claude-code, codex, opencode, gemini-cli, pty-generic
│  ├─ codehosts/       # github, gitlab, local (CodeHost interface)
│  ├─ assistant/       # routing, basic-mode grammar (EN/AR), tool definitions (DIW-217)
│  ├─ templates/       # project templates (Node TS, Next.js, .NET, Python, SwiftUI, Terraform, Helm, docs; DIW-207)
│  ├─ ui/              # React components mirroring the Figma library
│  ├─ i18n/            # Message catalogs en/ar + glossary keys
│  ├─ tokens/          # Design tokens generated from the Figma variables (CSS vars, TS constants, + swift/ DesignTokens)
│  ├─ eslint-config/   # Shared ESLint flat config (tooling only, not shipped)
│  └─ skills/          # Built-in Diwan skills (DIW-501)
├─ node/               # The Go node: cmd/appnode, internal/cli, internal/flows and other internal packages (DIW-952; migration plan layout)
├─ proto/              # The Protocol Buffers contract: buf.yaml, generation templates, app/<area>/v1 (DIW-953)
├─ brand/              # Logo SVG/PNG
├─ deploy/             # docker-compose.yaml, server Dockerfile, Temporal config, backups (deploy/README.md)
└─ docs/
```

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
- Swift packages (`packages/contracts/swift`) are pinned with `exact:` in `Package.swift`, and `Package.resolved` is committed. CI tests them in the `swift:` image pinned by digest, when `packages/contracts/**` or `ci.yml` changes ([16 §8](16-conventions.md)).
- Node.js version: `.nvmrc` (current LTS). pnpm version: `packageManager` in the root `package.json`.
- Go version: `.go-version`, exact; `node/go.mod` states only its minor as the language version. The Go tools are pinned by module version in `scripts/go/check.mjs` and checked against the Go checksum database when `go run` fetches them. Go module dependencies, when the port adds them, are pinned in `node/go.mod` and `node/go.sum`.
- pnpm refuses releases younger than 24 hours (`minimumReleaseAge`); Renovate uses the same delay.
- Install scripts run only for packages set to `true` under `allowBuilds` in `pnpm-workspace.yaml` (`strictDepBuilds` fails the install on any other). Today: `@embedded-postgres/*` (restores the symlinks in its Postgres binaries). esbuild is set to `false`: its script only re-checks a binary that is already in place. electron-winstaller (brought by electron-builder for Squirrel.Windows installers) is set to `false`: its script only picks a 7-Zip binary, and the Windows package is an NSIS installer, not Squirrel. Electron 45 has no install script: it downloads its binary on first use and checks it against the `checksums.json` inside its npm tarball, whose integrity the lockfile pins.
- **Beta packaging.** Use the desktop build manifest and the [implementation snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot) to verify bundled services.
- Schema changes: edit `apps/server/src/db/schema.ts`, run `pnpm --filter @diwan/server db:generate`, commit the SQL in `apps/server/drizzle`. A test fails when the schema and the migrations differ.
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

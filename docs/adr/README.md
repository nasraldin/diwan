# Architecture Decision Records

| ADR | Title | Status |
|---|---|---|
| [0001](0001-typescript-monorepo.md) | TypeScript monorepo for everything except iOS | Accepted |
| [0002](0002-temporal-for-orchestration.md) | Temporal for durable orchestration | Accepted |
| [0003](0003-deterministic-dispatcher.md) | Deterministic dispatcher, LLM planner on demand | Accepted |
| [0004](0004-electron-desktop.md) | Electron for the desktop app | Accepted |
| [0005](0005-policy-engine.md) | Own policy engine, two-layer enforcement | Accepted |
| [0006](0006-single-user-tailscale.md) | Single user, self-hosted, Tailscale-only | Superseded by 0014; product scope broadened by 0016 |
| [0007](0007-bilingual-rtl.md) | Arabic + English with variable-driven typography and direction variants | Accepted |
| [0008](0008-diwan-owns-project-lifecycle.md) | Diwan owns the project lifecycle (GitHub, GitLab, local) | Accepted |
| [0009](0009-assistant-with-basic-mode.md) | Diwan Assistant with provider fallback and deterministic basic mode | Accepted |
| [0010](0010-ipad-and-android.md) | iPadOS in the iOS app; native Android on hold (Phase 6) | Accepted |
| [0011](0011-layout-variants-and-rich-panels.md) | Guided flows: layout variants (Conversation, Step by step) and rich panels | Accepted |
| [0012](0012-owner-languages-and-custom-text.md) | Owner-added languages and custom text, layered over the built-in catalogs | Accepted |
| [0013](0013-notch-host.md) | Notch host: an Electron panel window with a thin native addon | Accepted |
| [0014](0014-owner-account-and-device-sessions.md) | Owner account and per-device sessions | Accepted auth baseline; single-user target scope superseded by 0016 |
| [0015](0015-runner-identity-and-channel.md) | Runner identity (Ed25519 key) and the runner channel | Accepted |
| [0016](0016-community-and-enterprise.md) | Community and Enterprise editions (ADR-PRODUCT-001) | Accepted |

ADR-0016 broadens the target product without changing the current auth schema or transport checks. Earlier ADRs remain historical records.

Template: Context · Decision · Consequences · Alternatives considered.

## Approved platform decisions

| ADR | Title | Status |
|---|---|---|
| [0017](0017-platform-data-and-orchestration.md) | PostgreSQL, Temporal and Neo4j responsibilities | Accepted target |
| [0018](0018-node-authority-and-isolated-execution.md) | Autonomous nodes, shared authority and isolated execution | Accepted target |
| [0019](0019-evidence-and-platform-automation.md) | Evidence, presets, automation tools and integration authority | Accepted target |

ADR-0018 extends the collaboration target beyond ADR-0014's single-owner scope. Existing authentication/runner contracts remain implemented baseline; accepted historical files are unchanged.

## Proposed

| ADR | Title | Status |
|---|---|---|
| [0020](0020-one-desktop-window-on-every-os.md) | One desktop window design on every operating system | Proposed |
| [0021](0021-side-workspace-and-built-in-browser.md) | The side workspace hosts existing tools, and its browser is an isolated view | Proposed |
| [0022](0022-product-name-in-one-place.md) | The product name lives in one place; code and configuration use neutral names | Proposed |

# Architecture Decision Records

**Current decisions** · Follow ADR-0033 through [0062 · Clean cutover](0062-clean-cutover.md) in the table below.

**Foundation** · [0033 · Architecture](0033-diwan.md), [0034 · Knowledge graph](0034-knowledge-graph.md) and [0035 · Installation presets](0035-installation-presets.md), accepted 28 December 2026. ADR-0034 selects Neo4j. ADR-0035 defines editable presets and on-demand startup. [0036 · Supervision](0036-supervision.md) governs autonomous project execution. [0037 · Security](0037-security.md) sets mandatory execution boundaries.

| ADR | Title | Status |
|---|---|---|
| [0001](0001-typescript-monorepo.md) | TypeScript monorepo for everything except iOS | Superseded for new work by [0062](0062-clean-cutover.md). Historical rationale only. |
| [0002](0002-temporal-for-orchestration.md) | Temporal for durable orchestration | Superseded for new work by [0062](0062-clean-cutover.md). Historical rationale only. |
| [0003](0003-deterministic-dispatcher.md) | Deterministic dispatcher, LLM planner on demand | Accepted |
| [0004](0004-electron-desktop.md) | Electron for the desktop app | Superseded for new work by [0062](0062-clean-cutover.md). Historical rationale only. |
| [0005](0005-policy-engine.md) | Own policy engine, two-layer enforcement | Accepted |
| [0006](0006-single-user-tailscale.md) | Single user, self-hosted, Tailscale-only | Superseded by 0014; product scope broadened by 0016 |
| [0007](0007-bilingual-rtl.md) | Arabic + English with variable-driven typography and direction variants | Accepted |
| [0008](0008-diwan-owns-project-lifecycle.md) | Diwan owns the project lifecycle (GitHub, GitLab, local) | Accepted |
| [0009](0009-assistant-with-basic-mode.md) | Diwan Assistant with provider fallback and deterministic basic mode | Accepted |
| [0010](0010-ipad-and-android.md) | iPadOS in the iOS app; native Android on hold (Phase 6) | Accepted |
| [0011](0011-layout-variants-and-rich-panels.md) | Guided flows: layout variants (Conversation, Step by step) and rich panels | Accepted |
| [0012](0012-owner-languages-and-custom-text.md) | Owner-added languages and custom text, layered over the built-in catalogs | Accepted |
| [0013](0013-notch-host.md) | Notch host: an Electron panel window with a thin native addon | Accepted; superseded in part by [0030](0030-standalone-notch-process.md) on where the Notch runs (2026-11-22) |
| [0014](0014-owner-account-and-device-sessions.md) | Owner account and per-device sessions | Authentication retained. Single-user and Tailscale-only target restrictions superseded by [0060](0060-review-governance.md) with 0016, 0042 and 0046. |
| [0015](0015-runner-identity-and-channel.md) | Runner identity (Ed25519 key) and the runner channel | Accepted |
| [0016](0016-community-and-enterprise.md) | Community and Enterprise editions (ADR-PRODUCT-001) | Accepted |

ADR-0016 broadens the target product without changing the current auth schema or transport checks. Earlier ADRs remain historical records.

Template: Context · Decision · Consequences · Alternatives considered.

## Approved platform decisions

| ADR | Title | Status |
|---|---|---|
| [0017](0017-platform-data-and-orchestration.md) | PostgreSQL, Temporal and Neo4j responsibilities | Superseded for new work by [0062](0062-clean-cutover.md). Historical rationale only. |
| [0018](0018-node-authority-and-isolated-execution.md) | Autonomous nodes, shared authority and isolated execution | Accepted target |
| [0019](0019-evidence-and-platform-automation.md) | Evidence, presets, automation tools and integration authority | Accepted target |

ADR-0018 extends the collaboration target beyond ADR-0014's single-owner scope. Existing authentication/runner contracts remain implemented baseline; accepted historical files are unchanged.

## Proposed

| ADR | Title | Status |
|---|---|---|
| [0020](0020-one-desktop-window-on-every-os.md) | One desktop window design on every operating system | Proposed |
| [0021](0021-side-workspace-and-built-in-browser.md) | The side workspace hosts existing tools, and its browser is an isolated view | Proposed |
| [0022](0022-product-name-in-one-place.md) | The product name lives in one place; code and configuration use neutral names | Proposed |
| [0023](0023-headless-node.md) | The node is a headless service; no client owns the system | Accepted target · 2026-11-22 |
| [0024](0024-go-for-the-node.md) | Go for the node; TypeScript for the interface only | Superseded for new work by [0062](0062-clean-cutover.md). Historical rationale only. |
| [0025](0025-schema-first-api.md) | One schema-first API in Protocol Buffers, served with Connect | Accepted target · 2026-11-22 |
| [0026](0026-replaceable-engines.md) | The workflow engine and the knowledge graph sit behind interfaces; Neo4j Community by default | Superseded for new work by [0062](0062-clean-cutover.md). Historical rationale only. |
| [0027](0027-modules-and-component-manifest.md) | Modules extend the platform, and one manifest describes everything the node manages | Accepted target · 2026-11-22 |
| [0028](0028-system-tools.md) | The System area: Processes, Resources and Licences | Accepted target · 2026-11-22 |
| [0029](0029-thin-desktop-shell.md) | Electron stays as a thin desktop shell, under written rules and measured budgets | Superseded for new work by [0062](0062-clean-cutover.md). Historical rationale only. |
| [0030](0030-standalone-notch-process.md) | The Notch is its own process, with one interface on every desktop system | Accepted target · 2026-11-22 · See [0033](0033-diwan.md) |
| [0031](0031-release-1-scope.md) | Release 1 is the core; the project tools are later modules | Accepted target · 2026-11-22 |
| [0032](0032-member-roles.md) | Four member roles for an installation | Accepted · 2026-11-22 |
| [0033](0033-diwan.md) | Persistent agents and replaceable execution and presentation | Accepted target · graph sequencing superseded by 0034 |
| [0034](0034-knowledge-graph.md) | Primary Neo4j and lightweight Relational Graph | Accepted target · 2026-12-28 |
| [0035](0035-installation-presets.md) | Personal Balanced and configurable component lifecycles | Accepted target · 2026-12-28 |
| [0036](0036-supervision.md) | Hybrid supervision, mission authority, budgets, quality and recovery | Accepted target · 2026-12-28 |
| [0037](0037-security.md) | Device ownership, least privilege and isolated execution | Accepted target · 2026-12-28 |
| [0038](0038-resources.md) | Adaptive resource management and endurance qualification | Accepted target · 2026-12-28 |
| [0039](0039-storage.md) | Storage, lifecycle, synchronization and recovery | Accepted target · 2026-12-28 |
| [0040](0040-ai-routing.md) | AI providers, Balanced routing, context and accepted cost | Accepted target · 2026-12-28 |
| [0041](0041-extensions.md) | Tooling, MCP, skills, plugins and extension lifecycle | Accepted target · 2026-12-28 |
| [0042](0042-communication.md) | Communication, networking, API and real-time events | Accepted target · 2026-12-29 |
| [0043](0043-observability.md) | Observability, diagnostics, reliability and self-healing | Accepted target · 2026-12-29 |
| [0044](0044-distribution.md) | Deployment, installation, updates, distribution and releases | Accepted target · 2026-12-30 |
| [0045](0045-recovery.md) | Backup, restore, disaster recovery and business continuity | Accepted target · 2026-12-30 |
| [0046](0046-identity.md) | Multi-user identity, organizations, teams and administration | Accepted target · 2026-12-30 |
| [0047](0047-workspace.md) | Workspace, UI architecture, design system and customization | Accepted target · 2026-12-30 |
| [0048](0048-sessions.md) | Conversations, terminals and interactive sessions | Accepted target · 2026-12-30 |
| [0049](0049-projects.md) | Project management, Git, worktrees and code collaboration | Accepted target · 2026-12-30 |
| [0050](0050-environments.md) | Execution environments and optional Marsa integration | Accepted target · 2026-12-30 |
| [0051](0051-quality.md) | Quality assurance, testing, review and verification | Accepted target · 2026-12-30 |
| [0052](0052-delivery.md) | DevOps, CI/CD, deployment and release management | Accepted target · 2026-12-30 |
| [0053](0053-infrastructure.md) | Infrastructure intelligence, servers, Kubernetes, cloud and operations | Accepted target · 2026-12-30 |
| [0054](0054-interaction.md) | Browser automation, computer use and visual intelligence | Accepted target · 2026-12-30 |
| [0055](0055-workflows.md) | Workflow automation, scheduling, triggers and event-driven execution | Accepted target · 2026-12-30 |
| [0056](0056-review-intelligence.md) | Intelligence, economics and agents | Accepted target · 2026-12-30 |
| [0057](0057-review-tools.md) | Workspace tools and authoring | Accepted target · 2026-12-30 |
| [0058](0058-review-connections.md) | Communication and integrations | Accepted target · 2026-12-30 |
| [0059](0059-review-clients.md) | Clients and experience | Accepted target · 2026-12-30 |
| [0060](0060-review-governance.md) | Administration and ecosystem | Accepted target · 2026-12-30 |
| [0061](0061-review-integration.md) | Final cross-domain audits | Accepted target · 2026-12-30 |
| [0062](0062-clean-cutover.md) | Clean cutover and single-writer enforcement | Accepted · 31 December 2026 |

ADR-0023 to ADR-0032 record the owner's architecture decisions of 20–21 November 2026. The owner accepted all ten on 22 November 2026 (DIW-948). ADR-0024 supersedes ADR-0001 for the server, the runner and the command line, ADR-0029 replaces the reasons of ADR-0004 and keeps its choice, and ADR-0030 supersedes ADR-0013 on where the Notch runs. The earlier files are not edited; the table above records the change. *Accepted target* means the decision is made and nothing of it is built yet.

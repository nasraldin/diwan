<p align="center">
  <img src="brand/svg/diwan-symbol-color.svg" width="96" alt="Diwan logo" />
</p>

<h1 align="center">Diwan · ديوان</h1>

<p align="center"><b>Your council of agents.</b><br/>
An AI software engineering platform — plan, build, review, test and deliver with the agents you choose.</p>

<p align="center">
  <a href="https://www.bestpractices.dev/projects/18240"><img src="https://www.bestpractices.dev/projects/18240/badge" alt="OpenSSF Best Practices – Passing" /></a>
</p>

---

Diwan is a self-hosted workspace for software teams and AI agents. Plan a change, assign work, follow progress and verify the result. The project keeps the evidence when people, models and machines change.

**[Architecture and product decisions](docs/diwan/README.md) · [Review tracker](ARCHITECTURE_REVIEW_TRACKER.md) · [Current implementation](#what-works-today) · [Delivery gates](docs/diwan/delivery.md) · [Contributor setup](#quick-start-for-contributors)**

> **Early development.** The [desktop beta](https://github.com/nasraldin/diwan/releases/tag/v0.1.0-beta.82) uses Electron and a Go node. The current server has one owner. Rust, GPUI, team failover and personalized shells describe the target. The beta remains available while we validate migration.

## Why Diwan exists

A project should keep moving when a laptop sleeps or a provider reaches its limit. A person can share an agent with the team while keeping private files and credentials local. A supervisor can resolve a blocker within policy, transfer work or ask for a decision. A second agent should find the tested solution months later.

## Core ideas in one minute

| Target capability | Contract |
|---|---|
| [Choose your setup](docs/diwan/setup.md) | Personal Balanced starts with SQLite, Neo4j on demand and Majlis. Customize any compatible component during setup or later. [Lifecycle diagrams](docs/diwan/lifecycle.md) |
| [Run locally or with a team](docs/diwan/system.md) | Use one background service locally or connect several runners to a self-hosted authority. |
| [Supervise unattended work](docs/diwan/teams.md) | Assign a person, AI supervisor or both. Permissions, deadlines and budgets stay enforceable. |
| [Keep an agent identity](docs/diwan/runtime.md) | Replace a model, tool or machine without changing the assigned role or rewriting history. |
| [Resume safely](docs/diwan/transfer.md) | Restore confirmed work and reconcile external writes before retrying. |
| [Trace dependencies and decisions](docs/diwan/graph.md) | Neo4j is the primary graph from the first implementation. Personal Lite defaults to a lightweight relational graph and can enable Neo4j independently. |
| [Retain project expertise](docs/diwan/memory.md) | Share verified lessons with authorized agents and isolate personal data. |
| [Choose a workspace](docs/diwan/workspaces.md) | Start in Majlis, choose Rukn, Studio or Marsad, or install a layout designed by an agent. Keep drafts, running tasks and trusted controls. |
| [Stay responsive](docs/diwan/performance.md) | Measure startup, memory, streaming, search and long sessions across three desktop systems. |

Community remains Apache-2.0 with personal and team use, optional local inference and no commercial scale caps. Enterprise extends governance and fleet capabilities under the [edition boundary](docs/23-editions-and-commercial-boundary.md).

## What works today

Phase 1 builds the foundation. The following implementations are present in source (see the [implementation snapshot](docs/15-roadmap-and-tasks.md#current-implementation-snapshot) for evidence and limits):

- **Monorepo and contracts:** pnpm and Turborepo workspace, Zod schemas for every entity, generated OpenAPI and a Swift client, design tokens from Figma (CSS and Swift), and English and Arabic message catalogues.
- **Go node:** The bundled service serves the desktop API, including owner authentication, devices, workspaces, usage, events and run controls. PostgreSQL stores the data. The TypeScript backend remains in the repository during the [migration](docs/superpowers/plans/2026-11-21-go-node-migration.md#order).
- **Desktop connection:** Electron installs or finds the local node and connects over a local socket. The node keeps running after the window and app close.
- **Runner daemon:** registers a machine, sends heartbeats, scans the installed agent CLIs, creates the home folder, runs agents and streams their logs.
- **Adapters:** Claude Code and Codex, with live events, token usage and rate-limit detection.
- **Desktop UI:** first-run setup and sign-in (S12), Home’s Running now section and a Run view with timeline, read-only terminal, changed-file list, pause, resume, retry and stop; a Usage view for today by account (DIW-114). Both guided layouts and EN/AR × light/dark are implemented; the screen specs list remaining features.
- **Policy and text validation:** a standalone deterministic policy engine and the catalog validator. Policy decisions are not yet integrated into the application’s run path; runtime custom text and language packs are not built.
- **Server deploy:** Docker Compose for Postgres, Temporal and the API, with nightly backups ([deploy/README.md](deploy/README.md)).

Temporal’s open-source server can be self-hosted in production without a paid Temporal licence. The desktop does not start a Temporal development server. Production uses a properly configured self-hosted service or optional Temporal Cloud. See [deployment and licensing](docs/13-tech-stack.md#temporal-production-use-and-licensing).

Workspace Overview tracks setup steps C1–C3. The Board displays runs and the new-project wizard accepts a draft. Project creation and the work-item board still need backend support.

Remaining work includes the rest of the Usage view (period filter, charts and budgets: DIW-507), the Assistant, mobile/web apps, notification routing and delivery, and the Notch. The Go node provides the `diwan` CLI and the Temporal engine. The code-host package is a scaffold. Automatic dispatch, provider failover and end-to-end policy/approval gates remain planned. Auth notification records/events already exist, but the general notification service does not. Use the [current workspace contract](docs/diwan/workspaces.md) for future design.

## Command line

The [standalone CLI](docs/user-guide/README.md#command-line) is `diwan` on macOS, Linux and Windows. Run `diwan version` to check your download and `diwan --help` for commands in this build. The desktop and CLI are separate downloads.

## Quick start (for contributors)

You need Node (version in `.nvmrc`) and pnpm (any pnpm 12 switches itself to the version in `packageManager`; Node 26 no longer ships corepack). The Go node (`node/`) needs Go, the exact version in `.go-version`, first on `PATH`; the first `pnpm verify` also fetches the pinned Go linters from the Go module proxy. The Swift packages also need a Swift 6 toolchain (Xcode on macOS).

```sh
git clone https://github.com/nasraldin/diwan.git
cd diwan
nvm use                 # or any Node manager that reads .nvmrc
npm install -g pnpm@12  # pnpm then uses the pinned version
pnpm install
pnpm check:quality      # tooling lint, policy tests, dependency use and Rust detection
pnpm verify             # format check, governance, tool tests, the Go checks, then build, lint, typecheck and test in every workspace
```

Server tests start an embedded Postgres by themselves, so `pnpm verify` needs no database or Docker.

Then read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request.

### More commands

```sh
pnpm --filter @diwan/contracts openapi   # regenerate openapi.json after changing a schema
pnpm --filter @diwan/contracts swift     # build and test the Swift client
pnpm --filter @diwan/tokens generate     # regenerate the tokens after exporting the Figma variables (docs/13 §3)
pnpm --filter @diwan/tokens swift:test   # test the Swift tokens (macOS)
pnpm --filter @diwan/server db:generate  # write a migration after changing the Drizzle schema
pnpm check:go                            # the Go node: pinned Go, build for every system, lint, race tests, vulnerabilities
pnpm proto                               # regenerate the Go, TypeScript, Swift and OpenAPI code from proto/
pnpm check:proto                         # the schema: lint, breaking changes against main, generated code current
pnpm e2e                                 # desktop end-to-end tests in a fresh VM (see below)
```

For standalone Go commands in a fresh checkout, first run `(cd node && go run ./_tools/preparetemporal)`. The desktop, Compose, release and verification builds prepare the same [Temporal compatibility patch](node/_tools/preparetemporal/README.md) automatically.


`pnpm e2e` runs the desktop end-to-end tests in a VM, never on the machine itself: a snapshot of the working tree goes in, and the log and screenshots come back to `.e2e-results/`. `--os macos|linux|windows` picks the guest (default: this machine's OS); `--keep` leaves the VM running, `--host` runs on this machine instead. The first run builds the guest's image once, then every run starts from a copy-on-write clone of it:

- **macOS** (Apple silicon Mac): Tart. Build the base VM once with [`.github/runners/macos/prepare-base.sh`](.github/runners/macos/README.md).
- **Linux** (Ubuntu 26.04 LTS with GNOME): QEMU (`brew install qemu` on macOS; `qemu-system` and `qemu-utils` on Linux) with HVF, KVM or WHPX, never software emulation. The image is built from Ubuntu's cloud image in about 8 minutes.
- **Windows** (Windows 11 Pro): QEMU, plus `wimlib` and `mtools` (and 7-Zip off macOS) to make fast install media. Download Windows 11 from Microsoft yourself and set `E2E_WINDOWS_ISO` to the ISO's path (the accepted files are listed in `scripts/e2e/windows.mjs`; the ISO and images never go in the repository). The image installs in about 10 minutes, unactivated with Microsoft's generic key, or with yours from `E2E_WINDOWS_PRODUCT_KEY` (never stored).

The same images run CI's Windows jobs on the owner's Mac ([`.github/runners/qemu`](.github/runners/qemu/README.md)).

Desktop and Windows Store packages read the application ID `com.nasraldin.diwan` from the [brand configuration](config/brand.json).

### Run the server yourself

To run the server (`node apps/server/dist/main.js` after `pnpm --filter @diwan/server build`), it needs `DATABASE_URL` and a secret key file outside the repo:

```sh
mkdir -p ~/.config/diwan && (umask 077 && openssl rand -base64 32 > ~/.config/diwan/secret.key)   # 32 random bytes, base64
export APP_SECRET_KEY_FILE=~/.config/diwan/secret.key
```

While no owner exists, the server prints a one-time setup code on stderr; creating the owner from another machine needs it ([14 §3](docs/14-security-and-privacy.md)). `.env.example` lists every variable.

To run server tests against another Postgres, such as the Compose one, set `APP_TEST_DATABASE_URL`; `APP_TEST_LOG=debug` shows the server logs (see `.env.example`). To run the whole control plane on a server, follow [deploy/README.md](deploy/README.md).

## Documentation map

Start with [ADR-0033](docs/adr/0033-diwan.md) and the [current design index](docs/diwan/README.md). The numbered references below include earlier implementation contracts. Use them for compatibility and unaffected feature requirements.

**Installing and using the app?** Read the [user guide](docs/user-guide/README.md): install on macOS, Windows or Linux, first run and everyday use, step by step with screenshots.

Start with the vision, then read in order. Every screen and every line of code should be traceable to one of these documents.

| # | Document | What it answers |
|---|---|---|
| 01 | [Vision & principles](docs/01-vision-and-principles.md) | Why, for whom, and the rules we never break |
| 02 | [Product requirements](docs/02-product-requirements.md) | Features, user stories, non-goals, success criteria |
| 03 | [Architecture](docs/03-architecture.md) | Control plane, runners, clients, data flow |
| 04 | [Domain model](docs/04-domain-model.md) | Entities, fields, state machines, status mapping |
| 05 | [Agentic Scrumban workflow](docs/05-agentic-scrumban.md) | Board columns, Definition of Ready/Done, gates, ceremonies |
| 06 | [Agents & providers](docs/06-agents-and-providers.md) | Agent roles, adapters, failover, handoff, usage tracking |
| 07 | [Settings & policies](docs/07-settings-and-policies.md) | Scopes, autonomy modes, action catalog, approvals, audit |
| 08 | [Notifications](docs/08-notifications.md) | Events, severities, routing, channels (in-app, push, Telegram, WhatsApp, email) |
| 09 | [Skills & plugins](docs/09-skills-and-plugins.md) | One registry, compiled into every agent's native format |
| 10 | [UX & information architecture](docs/10-ux-and-information-architecture.md) | Navigation, UX rules, key flows |
| 11 | [Screen specifications](docs/screens/README.md) | Every screen on desktop, iOS and web, with states |
| 12 | [Design system & brand](docs/12-design-system-and-brand.md) | Figma files, tokens, fonts, bilingual/RTL, logo |
| 13 | [Tech stack](docs/13-tech-stack.md) | Languages, frameworks, libraries and why |
| 14 | [Security & privacy](docs/14-security-and-privacy.md) | Threat model, secrets, remote approvals |
| 15 | [Roadmap & tasks](docs/15-roadmap-and-tasks.md) | Phases, epics, tasks with acceptance criteria |
| 16 | [Conventions](docs/16-conventions.md) | Repo layout, code, git, i18n and doc rules |
| 17 | [First run & project lifecycle](docs/17-first-run-and-project-lifecycle.md) | Owner account, setup checklist, machines, code hosts, creating/importing projects, folder layout |
| 18 | [Diwan Assistant](docs/18-diwan-assistant.md) | The agent you talk to: tools, routing, fallback, basic mode |
| 19 | [Voice & UI copy](docs/19-voice-and-copy.md) | How every user-facing string is written in English and Modern Standard Arabic |
| 20 | [Component coverage](docs/20-component-coverage.md) | Shared library assets versus screen compositions; documentation-derived gaps and evidence |
| 21 | [Languages & text](docs/21-languages-and-text.md) | Owner-added languages, custom text for any string, preview, publish and Diwan translation (planned) |
| 22 | [Diwan Notch](docs/22-diwan-notch.md) | Desktop activity surface, timers, progress, attachments and startup |
| 23 | [Community and Enterprise](docs/23-editions-and-commercial-boundary.md) | Feature allocation, commercial boundary and licence policy |
| 24 | [Extensions and distributions](docs/24-extensions-and-distributions.md) | Independent Community builds, public APIs, Enterprise modules and offline licensing |
| — | [Collaboration and project authority](docs/platform/collaboration-and-authority.md) | Team access, nodes, roles and authoritative project changes |
| — | [Code intelligence and Database Studio](docs/platform/intelligence-and-databases.md) | Graphs, search, architecture, impact analysis and database tools |
| — | [QA and execution environments](docs/platform/quality-and-environments.md) | Isolation, test cases/evidence and DEV/QA/PP/PROD delivery |
| — | [Integrations, sync and migration](docs/platform/integrations-sync-and-migration.md) | Connectors, two-way sync, conflict handling and full migration |
| — | [Documents, files and artifacts](docs/platform/documents-and-artifacts.md) | Editors, viewers, office tools and portable artifacts |
| — | [Workspace styles](docs/diwan/workspaces.md) | User-selected and agent-authored shells, accessible actions and rollback |
| — | [Node service](docs/platform/node-service.md) | Go service, runner and command line. Compose uses the Go API; the desktop connects to the local node (DIW-975) |
| — | [Modules](docs/platform/modules.md) | Proposed: extending the platform with tools, providers and services through one manifest |
| — | [System: Processes](docs/platform/system-processes.md), [Resources](docs/platform/system-resources.md), [Licences](docs/platform/system-licences.md) | Proposed: see, size and license everything the platform runs |
| — | [Project tools](docs/platform/project-tools.md) | Proposed: Database, Design, DevOps, Security and SEO as tool modules after release 1 |
| — | [Glossary (EN / AR)](docs/glossary.md) | One name for every concept, in both languages |
| — | [Architecture decisions](docs/adr/README.md) | ADRs: why we chose what we chose |
| — | [AGENTS.md](AGENTS.md) | Rules for AI agents working on this repository |
| — | [Agent session prompt](docs/prompts/agent-session.md) | The session prompt for implementing a DIW task with any coding agent |
| — | [Engineering standards](docs/engineering/engineering-standards.md) | Quality bar, simplicity rules, one feature per PR, self-review and the Definition of Done |
| — | [Documentation standards](docs/engineering/documentation-standards.md) | Where each kind of truth lives, which document wins, statuses, task definitions and diagram rules |
| — | [Secure development](docs/engineering/secure-development.md), [agent governance](docs/engineering/agent-governance.md), [AI skills](docs/engineering/ai-skills.md), [SonarQube](docs/engineering/sonarqube.md), [branch protection](docs/engineering/branch-protection.md) | Security rules for code and agents; which models may change the repository; Sonar owner setup; `main` protection checklist |
| — | [Architecture diagrams](docs/architecture/README.md) | System context, containers, components, target architecture, platform feature scope, deployment, data, security, lifecycles, scenarios and task [traceability](docs/architecture/traceability.md) |

## Design

The [workspace contract](docs/diwan/workspaces.md) defines how users and their agents can replace navigation, composition and visual styling. Existing [screen records](docs/screens/README.md) document beta behavior and historical design evidence. The [brand assets](brand/README.md) remain available.

## Contributing

Read [Engineering Excellence & Zero Technical Debt](docs/engineering/quality.md) for the local checks, CI gates and review requirements.

Contributions are welcome: code, docs, Arabic and English copy, and bug reports. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Every commit needs a [Developer Certificate of Origin](https://developercertificate.org) sign-off (`git commit -s`); there is no CLA.

AI coding agents follow the same rules as people, written for them in [AGENTS.md](AGENTS.md); each tool's own file (`CLAUDE.md`, `GEMINI.md`, the Copilot and Cursor files) only points there.

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

Please don't report vulnerabilities in public issues. Use GitHub's private vulnerability reporting, as described in the [security policy](SECURITY.md).

## Licence

Diwan is licensed under the [Apache License 2.0](LICENSE). Copyright 2026 Nasr Aldin \<ns@nasraldin.com\> ([nasraldin.com](https://nasraldin.com)); see [NOTICE](NOTICE).

Diwan follows an open-core model: a complete open-source Community Edition with optional commercial Enterprise extensions. Everything in this repository remains Apache-2.0, including Community contributions and public extension APIs. Enterprise implementation will live in a separate repository under a commercial licence. The [edition boundary](docs/23-editions-and-commercial-boundary.md) is accepted; Enterprise implementation, pricing and contract terms are still future work.

## Approved platform specifications

[Visual guide with 215 illustrated examples](docs/diwan/visuals/README.md) · [Try the bilingual Posta simulation](docs/diwan/visuals/README.md#try-the-posta-example)

[ADR-0038](docs/adr/0038-resources.md) · [Adaptive admission](docs/diwan/resources.md) · [Lifecycle](docs/diwan/resource-lifecycle.md) · [Ten features and CLI](docs/diwan/resource-operations.md) · [48 resource views](docs/diwan/resource-registry.md) · [Performance goals and evidence](docs/diwan/performance.md) · [Interactive resource guide](docs/diwan/visuals/README.md#try-the-resource-examples)

[ADR-0039](docs/adr/0039-storage.md) · [Storage engine](docs/diwan/storage.md) · [Lifecycle and recovery](docs/diwan/data-lifecycle.md) · [Adaptive Sync](docs/diwan/synchronization.md) · [Retrieval](docs/diwan/retrieval.md) · [Ten features and CLI](docs/diwan/storage-operations.md) · [48 storage views](docs/diwan/storage-registry.md) · [Benchmarks](docs/diwan/storage-benchmarks.md) · [Storage lab](docs/diwan/visuals/README.md#try-the-storage-examples)

[ADR-0040](docs/adr/0040-ai-routing.md) · [AI providers](docs/diwan/ai-providers.md) · [Balanced routing](docs/diwan/ai-routing.md) · [Context and local models](docs/diwan/ai-context.md) · [Cost and recovery](docs/diwan/ai-economics.md) · [Features and CLI](docs/diwan/ai-operations.md) · [48 AI views](docs/diwan/ai-registry.md) · [Evaluation](docs/diwan/ai-benchmarks.md) · [AI lab](docs/diwan/visuals/README.md#try-the-ai-examples)

[ADR-0041](docs/adr/0041-extensions.md) · [Extensions](docs/diwan/extensions.md) · [Tools and MCP](docs/diwan/tooling.md) · [Skills](docs/diwan/skills.md) · [Features and CLI](docs/diwan/extension-operations.md) · [48 extension views](docs/diwan/extension-registry.md) · [Benchmark](docs/diwan/extension-benchmarks.md) · [Extension lab](docs/diwan/visuals/README.md#try-the-extension-examples)

[ADR-0042](docs/adr/0042-communication.md) · [Communication and API](docs/diwan/communication.md) · [Recovery](docs/diwan/network-recovery.md) · [Events and transfers](docs/diwan/network-streams.md) · [Profiles and CLI](docs/diwan/network-operations.md) · [48 network views](docs/diwan/network-registry.md) · [Qualification](docs/diwan/network-benchmarks.md) · [Network lab](docs/diwan/visuals/README.md#try-the-network-examples)

[ADR-0043](docs/adr/0043-observability.md) · [Health](docs/diwan/observability.md) · [Telemetry](docs/diwan/telemetry.md) · [Self-healing](docs/diwan/self-healing.md) · [SLOs and CLI](docs/diwan/reliability-operations.md) · [48 reliability views](docs/diwan/reliability-registry.md) · [Performance Inspector](docs/diwan/reliability-benchmarks.md) · [Reliability lab](docs/diwan/visuals/README.md#try-the-reliability-examples)

[ADR-0044](docs/adr/0044-distribution.md) · [Installation](docs/diwan/distribution.md) · [Deployment](docs/diwan/distribution-deployment.md) · [Updates](docs/diwan/distribution-updates.md) · [Migration](docs/diwan/distribution-migration.md) · [Operations](docs/diwan/distribution-operations.md) · [48 distribution views](docs/diwan/distribution-registry.md) · [Release gates](docs/diwan/distribution-benchmarks.md) · [Distribution lab](docs/diwan/visuals/README.md#try-the-distribution-examples)

[ADR-0045](docs/adr/0045-recovery.md) · [Backup](docs/diwan/recovery.md) · [Profiles and HA](docs/diwan/recovery-profiles.md) · [Keys and drills](docs/diwan/recovery-trust.md) · [Continuity](docs/diwan/recovery-continuity.md) · [Recovery Center](docs/diwan/recovery-operations.md) · [48 recovery views](docs/diwan/recovery-registry.md) · [Benchmark](docs/diwan/recovery-benchmarks.md) · [Recovery lab](docs/diwan/visuals/README.md#try-the-recovery-examples)

[ADR-0046](docs/adr/0046-identity.md) · [Identity](docs/diwan/identity.md) · [Agent ownership and sharing](docs/diwan/identity-sharing.md) · [Access](docs/diwan/identity-access.md) · [Administration](docs/diwan/identity-administration.md) · [Workspace and CLI](docs/diwan/identity-operations.md) · [48 identity views](docs/diwan/identity-registry.md) · [Benchmark](docs/diwan/identity-benchmarks.md) · [Identity lab](docs/diwan/visuals/README.md#try-the-identity-examples)

[ADR-0047](docs/adr/0047-workspace.md) · [Design system](docs/diwan/ui-design.md) · [Agent packages](docs/diwan/ui-packages.md) · [Live switching](docs/diwan/ui-runtime.md) · [12 features](docs/diwan/ui-operations.md) · [48 UI views](docs/diwan/ui-registry.md) · [Benchmark](docs/diwan/ui-benchmarks.md) · [Workspace lab](docs/diwan/visuals/README.md#try-the-workspace-examples)

[ADR-0048](docs/adr/0048-sessions.md) · [Sessions](docs/diwan/sessions.md) · [Chat](docs/diwan/session-chat.md) · [Streams](docs/diwan/session-streams.md) · [Terminal](docs/diwan/session-terminal.md) · [Recovery](docs/diwan/session-recovery.md) · [12 features and 6 profiles](docs/diwan/session-operations.md) · [48 session views](docs/diwan/session-registry.md) · [Benchmark](docs/diwan/session-benchmarks.md) · [Session lab](docs/diwan/visuals/README.md#try-the-session-examples)

[ADR-0049](docs/adr/0049-projects.md) · [Projects and boards](docs/diwan/projects.md) · [Git](docs/diwan/project-git.md) · [Worktrees](docs/diwan/project-worktrees.md) · [Conflicts](docs/diwan/project-conflicts.md) · [Integration](docs/diwan/project-integration.md) · [12 features and 6 profiles](docs/diwan/project-operations.md) · [48 project views](docs/diwan/project-registry.md) · [Benchmark](docs/diwan/project-benchmarks.md) · [Project lab](docs/diwan/visuals/README.md#try-the-project-examples)

[ADR-0050](docs/adr/0050-environments.md) · [Execution environments](docs/diwan/environments.md) · [Providers and Marsa](docs/diwan/environment-providers.md) · [Provisioning](docs/diwan/environment-provisioning.md) · [Resources](docs/diwan/environment-resources.md) · [Continuity](docs/diwan/environment-continuity.md) · [12 features and 6 profiles](docs/diwan/environment-operations.md) · [48 environment views](docs/diwan/environment-registry.md) · [Benchmark](docs/diwan/environment-benchmarks.md) · [Environment lab](docs/diwan/visuals/README.md#try-the-environment-examples)

[ADR-0051](docs/adr/0051-quality.md) · [Quality Engine](docs/diwan/quality.md) · [Integrity](docs/diwan/quality-integrity.md) · [Regression](docs/diwan/quality-regression.md) · [Review and evidence](docs/diwan/quality-review.md) · [Platform testing](docs/diwan/quality-platforms.md) · [12 features and 6 profiles](docs/diwan/quality-operations.md) · [48 quality views](docs/diwan/quality-registry.md) · [Benchmark](docs/diwan/quality-benchmarks.md) · [Quality lab](docs/diwan/visuals/README.md#try-the-quality-examples)

[ADR-0052](docs/adr/0052-delivery.md) · [Delivery Engine](docs/diwan/devops.md) · [CI/CD and releases](docs/diwan/devops-pipelines.md) · [Infrastructure](docs/diwan/devops-infrastructure.md) · [Authority](docs/diwan/devops-authority.md) · [Health and recovery](docs/diwan/devops-recovery.md) · [12 features and 6 profiles](docs/diwan/devops-operations.md) · [48 delivery views](docs/diwan/devops-registry.md) · [Benchmark](docs/diwan/devops-benchmarks.md) · [Delivery lab](docs/diwan/visuals/README.md#try-the-delivery-examples)

[ADR-0053](docs/adr/0053-infrastructure.md) · [Infrastructure Engine](docs/diwan/infrastructure.md) · [Inventory](docs/diwan/infrastructure-inventory.md) · [Platforms](docs/diwan/infrastructure-platforms.md) · [Forecasts and costs](docs/diwan/infrastructure-intelligence.md) · [Authority](docs/diwan/infrastructure-authority.md) · [12 features and 6 profiles](docs/diwan/infrastructure-operations.md) · [48 views](docs/diwan/infrastructure-registry.md) · [Benchmark](docs/diwan/infrastructure-benchmarks.md) · [Operations lab](docs/diwan/visuals/README.md#try-the-infrastructure-examples)

[ADR-0054](docs/adr/0054-interaction.md) · [Interaction Engine](docs/diwan/interaction.md) · [Browser and desktop](docs/diwan/interaction-surfaces.md) · [Privacy and control](docs/diwan/interaction-authority.md) · [Visual QA](docs/diwan/interaction-vision.md) · [Verification and recovery](docs/diwan/interaction-continuity.md) · [Learning and profiles](docs/diwan/interaction-operations.md) · [48 views](docs/diwan/interaction-registry.md) · [Benchmark](docs/diwan/interaction-benchmarks.md) · [Interaction lab](docs/diwan/visuals/README.md#try-the-interaction-examples)

[ADR-0056–0061 · Cross-domain reviews](docs/diwan/reviews.md) · [Ownership audit](docs/diwan/review-ownership.md) · [Release gates](docs/diwan/review-integration.md#gate-ownership)

[ADR-0055](docs/adr/0055-workflows.md) · [Workflow Engine](docs/diwan/workflows.md) · [Authoring](docs/diwan/workflow-authoring.md) · [Triggers](docs/diwan/workflow-events.md) · [Schedules](docs/diwan/workflow-scheduling.md) · [Runtime](docs/diwan/workflow-runtime.md) · [Recovery](docs/diwan/workflow-recovery.md) · [Authority](docs/diwan/workflow-authority.md) · [Center](docs/diwan/workflow-operations.md) · [48 views](docs/diwan/workflow-registry.md) · [Benchmark](docs/diwan/workflow-benchmarks.md) · [Lab](docs/diwan/visuals/README.md#try-the-workflow-examples)

[Security architecture](docs/diwan/security.md) · [Try device sharing, permissions and isolation](docs/diwan/visuals/README.md#try-the-security-examples)

Follow a [21-day project](docs/diwan/supervision.md#a-21-day-acceptance-exercise) through [planning, cost control, review and recovery diagrams](docs/architecture/README.md#supervisor-and-task-orchestration). These are targets for the architecture transition.

Apply [the supersession table](docs/adr/0033-diwan.md), [the graph decision](docs/adr/0034-knowledge-graph.md), [installation presets](docs/adr/0035-installation-presets.md) and [project supervision](docs/adr/0036-supervision.md) before reusing a plan. Prior delivery order, technology defaults and screen layouts are historical.

The [implementation plan](docs/superpowers/plans/2026-11-10-platform-expansion/README.md) maps to [DIW-701–744](docs/15-roadmap-and-tasks.md#approved-platform-implementation-backlog). The following describe target behaviour, not completed features:

- [Execution environments](docs/platform/execution-environments.md) and [mobile devices/toolchains](docs/platform/devices-and-toolchains.md).
- [Quality Engine](docs/platform/quality-engine.md), including [browser tools and ego-lite](docs/platform/quality-and-environments.md#browser-automation-tools).
- [Architecture intelligence](docs/platform/architecture-intelligence.md), [hybrid retrieval](docs/platform/knowledge-and-retrieval.md) and [Database Studio](docs/platform/database-studio.md).
- [Infrastructure and releases](docs/platform/deployment-and-releases.md), [connector sync/migration](docs/platform/connector-sync-and-migration.md) and [files/artifacts](docs/platform/documents-and-artifacts.md).
- [Node collaboration](docs/platform/collaboration-and-authority.md) and [architecture decisions 0017–0019](docs/adr/README.md#approved-platform-decisions).

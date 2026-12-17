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

Diwan brings coding agents, project work and verification into one place. Run it on your own machine or servers, use the agents and models you choose, and keep control of the work from planning through delivery.

**Diwan Community** is the free, Apache-2.0 platform for developers and teams. Its target scope includes autonomous agents, isolated execution, collaboration, code intelligence, Database Studio, QA, environments, integrations and migration. **Diwan Enterprise** adds optional commercial modules for organisation-wide identity, governance, fleet management, compliance, portfolio reporting and support.

Community must remain complete on its own, with no commercial limits on users, projects, environments, nodes or runners. Both editions are designed for local, on-premises and air-gapped use. Offline AI needs locally available models; cloud agents and external connectors need their own connections. These are product commitments, not claims that every feature is implemented.

Start with the [vision](docs/01-vision-and-principles.md), [edition boundary](docs/23-editions-and-commercial-boundary.md) and [delivery plan](docs/15-roadmap-and-tasks.md#community-and-enterprise-delivery-track).

> **Status: early development.** Phase 1 (Foundation) is in progress. Download the [desktop beta](https://github.com/nasraldin/diwan/releases/tag/v0.1.0-beta.82) for macOS, Windows or Linux. A stable release is still pending. The desktop app has first-run setup, sign-in, and the Home, Run and Usage views; the rest of the interface is still in development. Read [What works today](#what-works-today) before you try it.

## Why Diwan exists

Working with several coding agents today means:

- a terminal window per agent, and no single place to see what each one is doing;
- an agent hits its usage limit mid-task and the work **waits** until the quota resets, because nothing hands it to another agent;
- no way to follow up, answer questions or approve work when you are away from the machine;
- skills, rules and plugins configured separately for every agent;
- no central view of credits and tokens consumed or remaining.

Diwan fixes that with three separations:

| Layer | Owns | Never owns |
|---|---|---|
| **Project management** (the board) | What to build, priority, dependencies, acceptance criteria | Which agent runs, retries, budgets |
| **Agent supervision** (dispatcher + runners) | Which agent executes what, concurrency, retries, failover, budgets | Business priority |
| **Git / GitHub** | Branches, commits, PRs, CI, merge controls | Task status |

Because the three are separate, any agent can be swapped for another without changing how you plan or review work.

## Core ideas in one minute

1. **Agents are disposable, state is not.** The truth lives in the board, in git and in a structured handoff note — never inside an agent session. Any agent can pick up any task.
2. **The supervisor is code, not a chat.** A deterministic dispatcher assigns dependency-ready tasks; an LLM planner is called only for judgement (breaking down features, re-planning, triage). No "manager agent" can run out of credits and strand the project.
3. **Autonomy is a dial you control.** Every action (start run, push, open PR, merge, deploy, add dependency…) has a mode — **Off · Ask · Notify · Auto** — set per workspace, project, agent or task, and enforced by the system, not by prompts.
4. **Trust comes from verification.** Nothing reaches you for approval without green CI, an independent review and evidence for every acceptance criterion.
5. **Attention first.** Every screen answers "what needs me right now?" before anything else. Arabic and English are equal citizens.
6. **Diwan owns your projects.** It creates or imports the repository on GitHub, GitLab or locally, provisions it properly and keeps an organised clone on every machine — agents only ever work in their own sandboxes.
7. **Ask Diwan anything.** A built-in Assistant answers and acts through conversation, switches provider when credits run out, and still works in basic mode with no AI at all.

Most of this is still design. The [implementation snapshot](docs/15-roadmap-and-tasks.md#current-implementation-snapshot) records what exists in source. The [Community and Enterprise track](docs/15-roadmap-and-tasks.md#community-and-enterprise-delivery-track) sets the broader delivery order. The current server still supports one owner; team access and distributed project authority are planned Community work.

## What works today

Phase 1 builds the foundation. The following implementations are present in source (see the [implementation snapshot](docs/15-roadmap-and-tasks.md#current-implementation-snapshot) for evidence and limits):

- **Monorepo and contracts:** pnpm and Turborepo workspace, Zod schemas for every entity, generated OpenAPI and a Swift client, design tokens from Figma (CSS and Swift), and English and Arabic message catalogues.
- **Go node:** `appnode` serves the desktop API, including owner authentication, devices, workspaces, usage, events and run controls. PostgreSQL stores the data. The TypeScript backend remains in the repository during the [migration](docs/superpowers/plans/2026-11-21-go-node-migration.md#order).
- **Desktop connection:** Electron installs or finds the local node and connects over a local socket. The node keeps running after the window and app close.
- **Runner daemon:** registers a machine, sends heartbeats, scans the installed agent CLIs, creates the home folder, runs agents and streams their logs.
- **Adapters:** Claude Code and Codex, with live events, token usage and rate-limit detection.
- **Desktop UI:** first-run setup and sign-in (S12), Home’s Running now section and a Run view with timeline, read-only terminal, changed-file list, pause, resume, retry and stop; a Usage view for today by account (DIW-114). Both guided layouts and EN/AR × light/dark are implemented; the screen specs list remaining features.
- **Policy and text validation:** a standalone deterministic policy engine and the catalog validator. Policy decisions are not yet integrated into the application’s run path; runtime custom text and language packs are not built.
- **Server deploy:** Docker Compose for Postgres, Temporal and the API, with nightly backups ([deploy/README.md](deploy/README.md)).

Temporal’s open-source server can be self-hosted in production without a paid Temporal licence. The desktop does not start a Temporal development server. Production uses a properly configured self-hosted service or optional Temporal Cloud. See [deployment and licensing](docs/13-tech-stack.md#temporal-production-use-and-licensing).

Workspace Overview tracks setup steps C1–C3. The Board displays runs and the new-project wizard accepts a draft. Project creation and the work-item board still need backend support.

Remaining work includes the rest of the Usage view (period filter, charts and budgets: DIW-507), the Assistant, mobile/web apps, notification routing and delivery, and the Notch. The Go node provides the `appnode` CLI and the Temporal engine. The code-host package is a scaffold. Automatic dispatch, provider failover and end-to-end policy/approval gates remain planned. Auth notification records/events already exist, but the general notification service does not. The design for all of them is in the [Figma files](#design) and the [screen specifications](docs/screens/README.md).

## Quick start (for contributors)

You need Node (version in `.nvmrc`) and pnpm (any pnpm 12 switches itself to the version in `packageManager`; Node 26 no longer ships corepack). The Go node (`node/`) needs Go, the exact version in `.go-version`, first on `PATH`; the first `pnpm verify` also fetches the pinned Go linters from the Go module proxy. The Swift packages also need a Swift 6 toolchain (Xcode on macOS).

```sh
git clone https://github.com/nasraldin/diwan.git
cd diwan
nvm use                 # or any Node manager that reads .nvmrc
npm install -g pnpm@12  # pnpm then uses the pinned version
pnpm install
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

Desktop and Windows Store packages read the application ID `com.nasraldin.diwan` from the [brand configuration](packages/contracts/src/brand.json).

### Run the server yourself

To run the server (`node apps/server/dist/main.js` after `pnpm --filter @diwan/server build`), it needs `DATABASE_URL` and a secret key file outside the repo:

```sh
mkdir -p ~/.config/diwan && (umask 077 && openssl rand -base64 32 > ~/.config/diwan/secret.key)   # 32 random bytes, base64
export APP_SECRET_KEY_FILE=~/.config/diwan/secret.key
```

While no owner exists, the server prints a one-time setup code on stderr; creating the owner from another machine needs it ([14 §3](docs/14-security-and-privacy.md)). `.env.example` lists every variable.

To run server tests against another Postgres, such as the Compose one, set `APP_TEST_DATABASE_URL`; `APP_TEST_LOG=debug` shows the server logs (see `.env.example`). To run the whole control plane on a server, follow [deploy/README.md](deploy/README.md).

## Documentation map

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
| — | [Desktop window](docs/platform/desktop-window.md) | Proposed: one window design on every desktop OS, toolbar labels and the window backdrop |
| — | [App shells](docs/platform/app-shells.md) | Proposed: every screen is one shell plus its content; the product name and the assistant's name each live in one place |
| — | [Shell panels](docs/platform/shell-panels.md) | Proposed: the notifications panel and the side workspace (browser, terminal, changes and more beside the page) |
| — | [Project navigation](docs/platform/project-navigation.md) | Proposed: the sidebar becomes a project's navigation, with DevOps, Security, Quality and SEO as project sections |
| — | [Node service](docs/platform/node-service.md) | Go service, runner and command line. Compose uses the Go API; the desktop connects to the local node (DIW-975) |
| — | [Modules](docs/platform/modules.md) | Proposed: extending the platform with tools, providers and services through one manifest |
| — | [System: Processes](docs/platform/system-processes.md), [Resources](docs/platform/system-resources.md), [Licences](docs/platform/system-licences.md) | Proposed: see, size and license everything the platform runs |
| — | [Project tools](docs/platform/project-tools.md) | Proposed: Database, Design, DevOps, Security and SEO as tool modules after release 1 |
| — | [Desktop shell](docs/platform/desktop-shell.md) | Proposed: what the desktop app may contain, its budgets, and the Notch as its own process |
| — | [Glossary (EN / AR)](docs/glossary.md) | One name for every concept, in both languages |
| — | [Architecture decisions](docs/adr/README.md) | ADRs: why we chose what we chose |
| — | [AGENTS.md](AGENTS.md) | Rules for AI agents working on this repository |
| — | [Agent session prompt](docs/prompts/agent-session.md) | The session prompt for implementing a DIW task with any coding agent |
| — | [Engineering standards](docs/engineering/engineering-standards.md) | Quality bar, simplicity rules, one feature per PR, self-review and the Definition of Done |
| — | [Documentation standards](docs/engineering/documentation-standards.md) | Where each kind of truth lives, which document wins, statuses, task definitions and diagram rules |
| — | [Secure development](docs/engineering/secure-development.md), [agent governance](docs/engineering/agent-governance.md), [AI skills](docs/engineering/ai-skills.md), [SonarQube](docs/engineering/sonarqube.md), [branch protection](docs/engineering/branch-protection.md) | Security rules for code and agents; which models may change the repository; Sonar owner setup; `main` protection checklist |
| — | [Architecture diagrams](docs/architecture/README.md) | System context, containers, components, target architecture, platform feature scope, deployment, data, security, lifecycles, scenarios and task [traceability](docs/architecture/traceability.md) |

## Design

| File | Link |
|---|---|
| Design System (library) | [Figma](https://www.figma.com/design/JxR18l6GTSHFpcfXbFd2I2) |
| Diwan Notch | [Figma](https://www.figma.com/design/95jc4vO80BbLmGU7KTux93) |
| Desktop App | [Figma](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU) |
| iOS & iPadOS | [Figma](https://www.figma.com/design/QdwuJKU1XuAwM1mKcXFUMS) |
| Android — phone & tablet (on hold, Phase 6) | [Figma](https://www.figma.com/design/djJVhNVMkKRFw7wMwjyLU6) |
| Web | [Figma](https://www.figma.com/design/ZFszKuWVvrpmZtWZzb3Pf7) |

Diwan and ديوان share the five-petal Bloom. In app screens, use `LogoSymbol` from `@diwan/ui`. For localized lockups, platform artwork, launcher icons and the export instructions, see the [brand asset guide](brand/README.md).

## Contributing

Contributions are welcome: code, docs, Arabic and English copy, and bug reports. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Every commit needs a [Developer Certificate of Origin](https://developercertificate.org) sign-off (`git commit -s`); there is no CLA.

AI coding agents follow the same rules as people, written for them in [AGENTS.md](AGENTS.md); each tool's own file (`CLAUDE.md`, `GEMINI.md`, the Copilot and Cursor files) only points there.

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

Please don't report vulnerabilities in public issues. Use GitHub's private vulnerability reporting, as described in the [security policy](SECURITY.md).

## Licence

Diwan is licensed under the [Apache License 2.0](LICENSE). Copyright 2026 Nasr Aldin \<ns@nasraldin.com\> ([nasraldin.com](https://nasraldin.com)); see [NOTICE](NOTICE).

Diwan follows an open-core model: a complete open-source Community Edition with optional commercial Enterprise extensions. Everything in this repository remains Apache-2.0, including Community contributions and public extension APIs. Enterprise implementation will live in a separate repository under a commercial licence. The [edition boundary](docs/23-editions-and-commercial-boundary.md) is accepted; Enterprise implementation, pricing and contract terms are still future work.

## Approved platform specifications

The [implementation plan](docs/superpowers/plans/2026-11-10-platform-expansion/README.md) maps to [DIW-701–744](docs/15-roadmap-and-tasks.md#approved-platform-implementation-backlog). The following describe target behaviour, not completed features:

- [Execution environments](docs/platform/execution-environments.md) and [mobile devices/toolchains](docs/platform/devices-and-toolchains.md).
- [Quality Engine](docs/platform/quality-engine.md), including [browser tools and ego-lite](docs/platform/quality-and-environments.md#browser-automation-tools).
- [Architecture intelligence](docs/platform/architecture-intelligence.md), [hybrid retrieval](docs/platform/knowledge-and-retrieval.md) and [Database Studio](docs/platform/database-studio.md).
- [Infrastructure and releases](docs/platform/deployment-and-releases.md), [connector sync/migration](docs/platform/connector-sync-and-migration.md) and [files/artifacts](docs/platform/documents-and-artifacts.md).
- [Node collaboration](docs/platform/collaboration-and-authority.md) and [architecture decisions 0017–0019](docs/adr/README.md#approved-platform-decisions).

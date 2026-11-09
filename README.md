<p align="center">
  <img src="brand/svg/diwan-symbol-color.svg" width="96" alt="Diwan logo" />
</p>

<h1 align="center">Diwan · ديوان</h1>

<p align="center"><b>Your council of agents.</b><br/>
A personal control room for AI coding agents — plan, delegate, supervise and approve work across Claude Code, Codex, opencode, Gemini and more, from your desktop, iPad or phone.</p>

---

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

## Documentation map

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
| — | [Glossary (EN / AR)](docs/glossary.md) | One name for every concept, in both languages |
| — | [Architecture decisions](docs/adr/README.md) | ADRs: why we chose what we chose |
| — | [AGENTS.md](AGENTS.md) | Rules for AI agents working on this repository |
| — | [Claude Code build prompt](docs/prompts/claude-code-build.md) | The session prompt for implementing a DIW task with Claude Code |

## Design

| File | Link |
|---|---|
| Design System (library) | [Figma](https://www.figma.com/design/JxR18l6GTSHFpcfXbFd2I2) |
| Diwan Notch | [Figma](https://www.figma.com/design/95jc4vO80BbLmGU7KTux93) |
| Desktop App | [Figma](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU) |
| iOS & iPadOS | [Figma](https://www.figma.com/design/QdwuJKU1XuAwM1mKcXFUMS) |
| Android — phone & tablet (on hold, Phase 6) | [Figma](https://www.figma.com/design/djJVhNVMkKRFw7wMwjyLU6) |
| Web | [Figma](https://www.figma.com/design/ZFszKuWVvrpmZtWZzb3Pf7) |

Brand assets (SVG + transparent PNG) live in [`brand/`](brand/).

## Status

| Area | Status |
|---|---|
| Product & architecture docs | ✅ v0.2 — first run, project lifecycle, Assistant |
| Design system, brand, bilingual foundations | ✅ Published Figma library |
| Screens (desktop) | ✅ Designed in Figma; iOS and iPadOS next |
| Phase 1 code | 🚧 In progress: monorepo, contracts and OpenAPI, tokens, i18n catalogs and the server with its event stream are done (DIW-101–105); owner auth (DIW-106) is next |

## Develop

For security reports and maintainer information, read the [security policy](SECURITY.md).

Needs Node (version in `.nvmrc`) and pnpm (any pnpm 12 switches itself to the version in `packageManager`; Node 26 no longer ships corepack). The Swift packages also need a Swift 6 toolchain (Xcode on macOS).

```sh
nvm use                 # or any Node manager that reads .nvmrc
npm install -g pnpm@12  # pnpm then uses the pinned version
pnpm install
pnpm verify             # format check, then build, lint, typecheck and test in every workspace
pnpm --filter @diwan/contracts openapi   # regenerate openapi.json after changing a schema
pnpm --filter @diwan/contracts swift     # build and test the Swift client
pnpm --filter @diwan/tokens generate     # regenerate the tokens after exporting the Figma variables (docs/13 §3)
pnpm --filter @diwan/tokens swift:test   # test the Swift tokens (macOS)
pnpm --filter @diwan/server db:generate  # write a migration after changing the Drizzle schema
```

To run the server yourself (`node apps/server/dist/main.js` after `pnpm --filter @diwan/server build`), it needs `DATABASE_URL` and a secret key file outside the repo:

```sh
mkdir -p ~/.config/diwan && (umask 077 && openssl rand -base64 32 > ~/.config/diwan/secret.key)   # 32 random bytes, base64
export DIWAN_SECRET_KEY_FILE=~/.config/diwan/secret.key
```

While no owner exists, the server prints a one-time setup code on stderr; creating the owner from another machine needs it ([14 §3](docs/14-security-and-privacy.md)). `.env.example` lists every variable.

Server tests start an embedded Postgres by themselves. To run them against another Postgres, such as the Compose one, set `DIWAN_TEST_DATABASE_URL`; `DIWAN_TEST_LOG=debug` shows the server logs (see `.env.example`).

Before you change code, read [CLAUDE.md](CLAUDE.md) (the same rules apply to people) and [16 · Conventions](docs/16-conventions.md).

Diwan is a personal tool, built by and for one developer. It is not a SaaS product.

# Architecture review tracker

[Architecture](docs/diwan/README.md) · [Decisions](docs/adr/README.md) · [Roadmap](docs/15-roadmap-and-tasks.md) · [Delivery gates](docs/diwan/delivery.md) · [Update checklist](#update-checklist)

**31 December 2026 · DIW-1016 · [PR #177](https://github.com/nasraldin/diwan/pull/177)**

[ADR-0062](docs/adr/0062-clean-cutover.md) revises R01, R05 and the cross-domain integration review. The [cutover register](docs/diwan/cutover.md) maps the 21 findings to owners, removals and proof. The final review covers who commits assignments, service configuration, interruption during local approval, folder identity and replay of unpriced usage. These checks revise existing decisions without adding a review ID.

| Inventory | Count | Meaning |
|---|---:|---|
| [Reviewed topics](#reviewed-topics) | 118 | 58 baseline topics plus 60 cross-domain reviews. Review status is independent of implementation. |
| [Review queue](#review-queue) | 0 | Remaining from the original P01–60 queue. |
| [Decisions and qualification](#decisions-and-qualification) | 16 | Cross-cutting follow-ups include settled design choices and outstanding experiments. These overlap the inventory. |

**Review cycle complete.** Start with G0 fixtures after task approval. [Decisions and fixtures](docs/diwan/reviews.md) · [Integration findings](docs/diwan/review-integration.md). P IDs here refer to review history, independent of platform plan IDs.

## What exists today

The [implementation snapshot](docs/15-roadmap-and-tasks.md#current-implementation-snapshot) records the current Rust decision library, Go service and Electron desktop. The retained [parity inventory](docs/engineering/diw-977-parity.md) is historical.

Reviewed means the design or practice has been recorded. Rust parity, GPUI, the four production shells, team supervision, cross-device transfer, mobile and web clients, workflow authoring and computer use still need implementation evidence. A lab illustrates a choice. Only a linked result for a specific revision and environment can qualify a gate.

## Reviewed topics

Follow the topic link for details and the [evidence map](#evidence-map) for experiments. The identifiers stay stable when a decision changes.

### Foundations and authority

| ID | Review | Decision or practice | Basis |
|---|---|---|---|
| R01 | [Core architecture and technology stack](docs/diwan/system.md) | Rust core, server, runner and diwan CLI. GPUI desktop on macOS, Windows and Linux. TypeScript web client. Keep presentation replaceable. | [ADR-0033](docs/adr/0033-diwan.md) |
| R02 | [Shared intelligence and organizational memory](docs/diwan/memory.md) | Retain approved project knowledge after departure. Keep private experience scoped to its owner and check access on retrieval. | [ADR-0033](docs/adr/0033-diwan.md) |
| R03 | [Agent runtime, identity and capabilities](docs/diwan/runtime.md) | Separate agent identity from host, model and attempt. Recheck capabilities and resume verified checkpoints on [transfer](docs/diwan/transfer.md). | [ADR-0033](docs/adr/0033-diwan.md) |
| R04 | [Knowledge graph](docs/diwan/graph.md) | Neo4j is primary from the first slice. Keep a lightweight relational adapter. Rebuild projections from authorized records. | [ADR-0034](docs/adr/0034-knowledge-graph.md) |
| R05 | [Installation presets and component lifecycle](docs/diwan/setup.md) | Start with Personal Balanced and on-demand Neo4j. Allow explicit changes including graph selection in Personal Lite. Check resources and show lifecycle effects. | [ADR-0035](docs/adr/0035-installation-presets.md) |
| R06 | [Supervisor and task orchestration](docs/diwan/supervision.md) | Delegate across portfolios, projects and teams. Monitor progress independently of heartbeats. Diagnose blocks, retry within limits or hand off to another eligible runner. | [ADR-0036](docs/adr/0036-supervision.md) |
| R07 | [Autonomous decision-making](docs/diwan/controls.md) | Bound autonomy by grants, cost and quality. Keep independent tasks moving during approvals. Escalate unresolved decisions. | [ADR-0036](docs/adr/0036-supervision.md) |
| R08 | [Security, permissions, trust and isolation](docs/diwan/security.md) | Treat retrieved instructions as untrusted. Check policy at the effect boundary, preserve device veto and [isolate execution](docs/diwan/isolation.md). | [ADR-0037](docs/adr/0037-security.md) |

### Resources, data and services

| ID | Review | Decision or practice | Basis |
|---|---|---|---|
| R09 | [Resource management and performance](docs/diwan/resources.md) | Adaptive is the default of six profiles. Bound queues, caches and visible work. Throttle fairly and reclaim idle resources. | [ADR-0038](docs/adr/0038-resources.md) |
| R10 | [Database, storage and data lifecycle](docs/diwan/storage.md) | SQLite for standalone use and PostgreSQL for shared authority. Separate history from working views and apply [retention](docs/diwan/data-lifecycle.md). | [ADR-0039](docs/adr/0039-storage.md) |
| R11 | [Synchronization](docs/diwan/synchronization.md) | Resume from durable cursors, handle gaps and conflicts, scope replay to current rights and avoid duplicate writes. | [ADR-0039](docs/adr/0039-storage.md) |
| R12 | [AI providers, models and intelligent routing](docs/diwan/ai-routing.md) | Filter by eligibility before ranking. Balanced routing has its own default. Recheck provider, model and spend on fallback. | [ADR-0040](docs/adr/0040-ai-routing.md) |
| R13 | [Context management and token optimization](docs/diwan/ai-context.md) | Pack authorized evidence within model limits. Preserve provenance and reserve output space. Account separately for cache usage. | [ADR-0040](docs/adr/0040-ai-routing.md) |
| R14 | [Tooling, MCP, skills and plugins](docs/diwan/extensions.md) | Version manifests, support both MCP roles, scope activation, reauthorize tools and roll back broken extensions. | [ADR-0041](docs/adr/0041-extensions.md) |
| R15 | [Communication and networking](docs/diwan/communication.md) | Authenticate peers and sessions, negotiate capabilities and bound reconnect work on unreliable links. | [ADR-0042](docs/adr/0042-communication.md) |
| R16 | [API, RPC and real-time events](docs/diwan/network-streams.md) | Keep command outcomes and event delivery distinct. Validate envelopes and recover ordered streams with bounded buffering. | [ADR-0042](docs/adr/0042-communication.md) |
| R17 | [Observability and diagnostics](docs/diwan/telemetry.md) | Correlate traces, metrics and logs while controlling sensitive data, cardinality and collection cost. | [ADR-0043](docs/adr/0043-observability.md) |
| R18 | [Reliability and self-healing](docs/diwan/self-healing.md) | Use independent health checks, bounded repair and escalation. Verify recovery before resuming work. | [ADR-0043](docs/adr/0043-observability.md) |

### Installation, identity and workspaces

| ID | Review | Decision or practice | Basis |
|---|---|---|---|
| R19 | [Deployment and installation](docs/diwan/distribution.md) | Support local and self-hosted topologies. Validate dependencies, provenance and offline setup per operating system. | [ADR-0044](docs/adr/0044-distribution.md) |
| R20 | [Updates and software distribution](docs/diwan/distribution-updates.md) | Stage signed updates. Check data compatibility and prove reversal or restore before rollout. | [ADR-0044](docs/adr/0044-distribution.md) |
| R21 | [Backup and restore](docs/diwan/recovery.md) | Coordinate consistent captures, protect keys separately and verify recovery on a clean destination. | [ADR-0045](docs/adr/0045-recovery.md) |
| R22 | [Disaster recovery and business continuity](docs/diwan/recovery-continuity.md) | Use six recovery profiles. Fence old writers, reconcile uncertain work and measure actual recovery time and data loss. | [ADR-0045](docs/adr/0045-recovery.md) |
| R23 | [Multi-user and organizations](docs/diwan/identity.md) | One identity can hold isolated memberships. Resolve tenant context explicitly and revoke access per membership. | [ADR-0046](docs/adr/0046-identity.md) |
| R24 | [Teams, identity and administration](docs/diwan/identity-sharing.md) | Personal, organization and project agents plus shared templates. Grant different rights per team. Revoke bindings on departure. | [ADR-0046](docs/adr/0046-identity.md) |
| R25 | [Workspace architecture](docs/diwan/workspaces.md) | Keep durable work independent of the selected shell. Protect approvals, stop controls and recovery. | [ADR-0047](docs/adr/0047-workspace.md) |
| R26 | [UI architecture and design system](docs/diwan/ui-design.md) | Majlis (مجلس) defaults alongside Rukn (ركن), Studio (استديو) and Marsad (مرصد). Support English, Arabic, both directions and light and dark themes. | [ADR-0047](docs/adr/0047-workspace.md) |
| R27 | [Customization engine](docs/diwan/ui-operations.md) | Validate preferences, bound rendering cost and recover a safe layout after a faulty change. | [ADR-0047](docs/adr/0047-workspace.md) |
| R28 | [Agent-generated interfaces](docs/diwan/ui-packages.md) | Preview inert drafts, obtain consent, register and select without restarting. Verify removal and fallback. | [ADR-0047](docs/adr/0047-workspace.md) |

### Sessions, projects and execution

| ID | Review | Decision or practice | Basis |
|---|---|---|---|
| R29 | [Conversation and chat](docs/diwan/session-chat.md) | Page history, window rendered messages and coalesce streams without losing authoritative output. | [ADR-0048](docs/adr/0048-sessions.md) |
| R30 | [Terminal architecture](docs/diwan/session-terminal.md) | Separate terminal access from chat. Control input ownership, resize, bounded scrollback and safe detach. | [ADR-0048](docs/adr/0048-sessions.md) |
| R31 | [Interactive sessions and continuation](docs/diwan/sessions.md) | Separate session lifetime from the client connection. Reattach to existing work using authorized state. | [ADR-0048](docs/adr/0048-sessions.md) |
| R32 | [Multi-device session recovery](docs/diwan/session-recovery.md) | Recheck access at handoff. Recover missing output, fence stale input and disclose unrecoverable process state. | [ADR-0048](docs/adr/0048-sessions.md) |
| R33 | [Project management and Scrumban](docs/diwan/projects.md) | Link work items, dependencies, capacity and evidence. Keep project state independent of board presentation. | [ADR-0049](docs/adr/0049-projects.md) |
| R34 | [Git branches and worktrees](docs/diwan/project-git.md) | Isolate concurrent changes in [worktrees](docs/diwan/project-worktrees.md), preserve dirty work and verify revisions before cleanup. | [ADR-0049](docs/adr/0049-projects.md) |
| R35 | [Code collaboration](docs/diwan/project-integration.md) | Detect conflicting edits, coordinate integration and invalidate stale approvals when the reviewed revision changes. | [ADR-0049](docs/adr/0049-projects.md) |
| R36 | [Execution environments](docs/diwan/environments.md) | Choose eligible isolated targets, check readiness, constrain resources and recover or retire environments safely. | [ADR-0050](docs/adr/0050-environments.md) |
| R37 | [Optional Marsa integration](docs/diwan/environment-providers.md) | Treat Marsa as an optional provider. Keep independent operation and enforce the same grants during failover. | [ADR-0050](docs/adr/0050-environments.md) |
| R38 | [Quality assurance and testing](docs/diwan/quality.md) | Require meaningful assertions, regression evidence and independent execution. Challenge passing tests with known failures. | [ADR-0051](docs/adr/0051-quality.md) |

### Verification, delivery and automation

| ID | Review | Decision or practice | Basis |
|---|---|---|---|
| R39 | [Code review and independent verification](docs/diwan/quality-review.md) | Separate author and verifier. Bind evidence to exact inputs and block integration on missing or stale proof. | [ADR-0051](docs/adr/0051-quality.md) |
| R40 | [DevOps and CI/CD](docs/diwan/devops-pipelines.md) | Track pipeline identity, provenance and artifacts through explicit environment gates. | [ADR-0052](docs/adr/0052-delivery.md) |
| R41 | [Deployment and release management](docs/diwan/devops.md) | Promote verified artifacts, monitor health and roll back only within delegated limits. Keep production approval protected. | [ADR-0052](docs/adr/0052-delivery.md) |
| R42 | [Infrastructure intelligence](docs/diwan/infrastructure.md) | Discover authorized resources, record freshness and confidence and verify impact before proposing repair. | [ADR-0053](docs/adr/0053-infrastructure.md) |
| R43 | [Servers, Kubernetes and cloud operations](docs/diwan/infrastructure-platforms.md) | Apply scoped provider rights, limit blast radius and independently check remediation outcomes. | [ADR-0053](docs/adr/0053-infrastructure.md) |
| R44 | [Browser automation](docs/diwan/interaction-surfaces.md) | Isolate profiles and origins. Scope browser access and verify outcomes before another effect. | [ADR-0054](docs/adr/0054-interaction.md) |
| R45 | [Computer use and visual intelligence](docs/diwan/interaction-vision.md) | Protect capture and input separately. Redact private content and stop when visual evidence is ambiguous. | [ADR-0054](docs/adr/0054-interaction.md) |
| R46 | [Workflow automation](docs/diwan/workflows.md) | Compile visual and natural-language drafts into a reviewed version. Pin runs and recover durable progress under one authority. | [ADR-0055](docs/adr/0055-workflows.md) |
| R47 | [Scheduling and triggers](docs/diwan/workflow-scheduling.md) | Define time zones, missed runs, overlap and catch-up rules. Recheck authority when a trigger fires. | [ADR-0055](docs/adr/0055-workflows.md) |
| R48 | [Event-driven architecture](docs/diwan/workflow-events.md) | Deduplicate delivery, reconcile ambiguous effects and replay safely after interruption. | [ADR-0055](docs/adr/0055-workflows.md) |

### Engineering and documentation

| ID | Review | Decision or practice | Basis |
|---|---|---|---|
| R49 | [CLI naming and standardization](config/brand.json) | Use `diwan` in commands, packaging, examples and help. Remove obsolete internal aliases at cutover. | DIW-1016 |
| R50 | [Engineering excellence](docs/engineering/engineering-standards.md) | Keep changes scoped, reviewable and verifiable. Assign ownership and prove acceptance before completion. | DIW-1016 |
| R51 | [Zero technical debt policy](docs/engineering/quality.md) | Fix root causes, remove obsolete paths and surface unresolved failures without weakening checks. | DIW-1016 |
| R52 | [ESLint and code quality enforcement](eslint.config.js) | Keep the original 20-warning cleanup covered by strict linting with zero warnings. Reject blanket suppressions. | DIW-1016 |
| R53 | [CI quality gates](package.json) | Follow `pnpm verify` and required CI checks. Record failures and skipped checks separately from passes. | DIW-1016 |
| R54 | [Architecture decision records](docs/adr/README.md) | Preserve accepted records. Change a decision through a new linked ADR and update affected specifications. | DIW-1016 |
| R55 | [Registry-based architecture](docs/diwan/registries.md) | Project multiple logical views from authoritative records. Keep one owner per policy, identity and credential. | DIW-1016 |
| R56 | [Requirements traceability](docs/architecture/traceability.md) | Connect each requirement to its decision, owning contract, implementation task and acceptance evidence. | DIW-1016 |
| R57 | [Benchmark governance](docs/diwan/delivery.md) | Distinguish target budgets from measurements. Record fixtures, controls, failures and rollback before promotion. | DIW-1016 |
| R58 | [Documentation and visual standards](docs/diwan/visuals/README.md) | Maintain diagrams and worked examples with the text. Label simulations separately from measured behavior. | DIW-1016 |

### Intelligence, economics and agents

| ID | Review | Accepted control | Decision |
|---|---|---|---|
| R59 | [P01 · Cost management, FinOps, token economics and budget intelligence](docs/diwan/review-intelligence.md#p01) | Commit plan revision, hold and dispatch intent together under a leadership epoch. | [ADR-0056](docs/adr/0056-review-intelligence.md) |
| R60 | [P02 · Agent intelligence, learning and continuous improvement](docs/diwan/review-intelligence.md#p02) | Promote a sanitized method from verified outcomes through candidate, isolated replay, reviewer approval and limited release. | [ADR-0056](docs/adr/0056-review-intelligence.md) |
| R61 | [P03 · Agent performance, evaluation and leaderboards](docs/diwan/review-intelligence.md#p03) | Compare matched task families, difficulty, budgets and tool access on held-out fixtures. | [ADR-0056](docs/adr/0056-review-intelligence.md) |
| R62 | [P04 · Agent creation, configuration and personality](docs/diwan/review-intelligence.md#p04) | Instantiate an immutable template revision into a fresh identity. | [ADR-0056](docs/adr/0056-review-intelligence.md) |
| R63 | [P05 · Prompt engineering, prompt registry and versioning](docs/diwan/review-intelligence.md#p05) | Store typed variables, locale, provenance, digest and tests per revision. | [ADR-0056](docs/adr/0056-review-intelligence.md) |
| R64 | [P06 · Multi-agent communication, negotiation and consensus](docs/diwan/review-intelligence.md#p06) | Exchange correlated proposals with task revision, dependencies, lease epoch, expiry and cost. | [ADR-0056](docs/adr/0056-review-intelligence.md) |
| R65 | [P07 · Planning, reasoning and problem-solving strategies](docs/diwan/review-intelligence.md#p07) | Use deterministic steps for known procedures and a bounded planner for new dependencies. | [ADR-0056](docs/adr/0056-review-intelligence.md) |
| R66 | [P08 · Human-in-the-loop, feedback and intervention](docs/diwan/review-intelligence.md#p08) | Separate pause, stop, correction and approval. | [ADR-0056](docs/adr/0056-review-intelligence.md) |
| R67 | [P09 · Knowledge retrieval, RAG, embeddings and semantic search](docs/diwan/review-intelligence.md#p09) | Authorize candidates before lexical, vector and graph search. | [ADR-0056](docs/adr/0056-review-intelligence.md) |
| R68 | [P10 · Local AI, GPU, inference and model management](docs/diwan/review-intelligence.md#p10) | Validate license, source, digest and storage before staging weights. | [ADR-0056](docs/adr/0056-review-intelligence.md) |

### Workspace tools and authoring

| ID | Review | Accepted control | Decision |
|---|---|---|---|
| R69 | [P11 · File management and workspace file system](docs/diwan/review-tools.md#p11) | Bind project, node, root, path, revision and requested range to each read. | [ADR-0057](docs/adr/0057-review-tools.md) |
| R70 | [P12 · Universal file viewer and preview engine](docs/diwan/review-tools.md#p12) | Detect content from bounded bytes and declared type. | [ADR-0057](docs/adr/0057-review-tools.md) |
| R71 | [P13 · Documents, artifacts and media management](docs/diwan/review-tools.md#p13) | Store immutable blobs scoped by tenant and digest. | [ADR-0057](docs/adr/0057-review-tools.md) |
| R72 | [P14 · Code editor, IDE and language intelligence](docs/diwan/review-tools.md#p14) | Run optional Monaco views on demand behind the shell boundary. | [ADR-0057](docs/adr/0057-review-tools.md) |
| R73 | [P15 · Codebase intelligence and architecture analysis](docs/diwan/review-tools.md#p15) | Key symbols by repository, revision, language, qualified name and extractor version. | [ADR-0057](docs/adr/0057-review-tools.md) |
| R74 | [P16 · Database Studio and data management](docs/diwan/review-tools.md#p16) | Discover definitions statically. | [ADR-0057](docs/adr/0057-review-tools.md) |
| R75 | [P17 · API Studio, HTTP, GraphQL and gRPC testing](docs/diwan/review-tools.md#p17) | Store versioned HTTP templates, GraphQL operations and pinned gRPC descriptors. | [ADR-0057](docs/adr/0057-review-tools.md) |
| R76 | [P18 · Requirements, specifications and product planning](docs/diwan/review-tools.md#p18) | Adopt one configurable project folder with stable FR identifiers in headings or tables, ordered criteria and versioned links to tests and tasks. | [ADR-0057](docs/adr/0057-review-tools.md) |
| R77 | [P19 · Documentation generation and release notes](docs/diwan/review-tools.md#p19) | Generate a reviewed repository changelog and release record from the same frozen manifest. | [ADR-0057](docs/adr/0057-review-tools.md) |
| R78 | [P20 · Universal search, command palette and navigation](docs/diwan/review-tools.md#p20) | Fan out a cancellable query to authorized providers. | [ADR-0057](docs/adr/0057-review-tools.md) |

### Communication and integrations

| ID | Review | Accepted control | Decision |
|---|---|---|---|
| R79 | [P21 · Notifications, attention and escalation management](docs/diwan/review-connections.md#p21) | Group events by tenant, object, condition and severity. | [ADR-0058](docs/adr/0058-review-connections.md) |
| R80 | [P22 · Telegram, WhatsApp, email and messaging integration](docs/diwan/review-connections.md#p22) | Bind a channel account to a signed-in identity by explicit challenge. | [ADR-0058](docs/adr/0058-review-connections.md) |
| R81 | [P23 · Voice, speech and multimodal interaction](docs/diwan/review-connections.md#p23) | Accept optional push-to-talk with visible recording state, local transcription first and explicit per-session consent before remote processing. | [ADR-0058](docs/adr/0058-review-connections.md) |
| R82 | [P24 · External integrations and connector SDK](docs/diwan/review-connections.md#p24) | Declare supported operations, modes, field schemas, pagination, rate policy and secret references in a versioned manifest. | [ADR-0058](docs/adr/0058-review-connections.md) |
| R83 | [P25 · Jira, Linear, ClickUp and project system integration](docs/diwan/review-connections.md#p25) | Map installation, external project, type and stable ID independently from display title. | [ADR-0058](docs/adr/0058-review-connections.md) |
| R84 | [P26 · GitHub, GitLab, Bitbucket and code host integration](docs/diwan/review-connections.md#p26) | Separate work API access from repository, check and merge rights. | [ADR-0058](docs/adr/0058-review-connections.md) |
| R85 | [P27 · Import, export and external data migration](docs/diwan/review-connections.md#p27) | Start with a dry-run manifest containing source IDs, schema, counts, digest, restrictions and unresolved mappings. | [ADR-0058](docs/adr/0058-review-connections.md) |
| R86 | [P28 · Real-time human collaboration and discussions](docs/diwan/review-connections.md#p28) | Use durable threaded comments with revision history and expiring presence. | [ADR-0058](docs/adr/0058-review-connections.md) |
| R87 | [P29 · Calendar, meetings and time management](docs/diwan/review-connections.md#p29) | Accept optional read-only free/busy windows by default after consent. | [ADR-0058](docs/adr/0058-review-connections.md) |
| R88 | [P30 · Reports, dashboards and business intelligence](docs/diwan/review-connections.md#p30) | Version metric definitions, denominator, source watermark, time zone and exclusions. | [ADR-0058](docs/adr/0058-review-connections.md) |

### Clients and experience

| ID | Review | Accepted control | Decision |
|---|---|---|---|
| R89 | [P31 · Desktop application and native OS integration](docs/diwan/review-clients.md#p31) | Use GPUI behind a platform adapter for windows, tray, shortcuts, notifications and secure storage. | [ADR-0059](docs/adr/0059-review-clients.md) |
| R90 | [P32 · Web application and remote access](docs/diwan/review-clients.md#p32) | Use React and TypeScript over the same versioned command and event interfaces. | [ADR-0059](docs/adr/0059-review-clients.md) |
| R91 | [P33 · iOS, iPadOS and mobile companion](docs/diwan/review-clients.md#p33) | Use SwiftUI after release one. | [ADR-0059](docs/adr/0059-review-clients.md) |
| R92 | [P34 · Android and tablet architecture](docs/diwan/review-clients.md#p34) | Keep native delivery on hold under [release scope](docs/adr/0031-release-1-scope.md). | [ADR-0059](docs/adr/0059-review-clients.md) |
| R93 | [P35 · Diwan Notch, floating assistant and quick access](docs/diwan/review-clients.md#p35) | Retain the independent lifetime of ADR-0030 under [ADR-0033](docs/adr/0033-diwan.md). | [ADR-0059](docs/adr/0059-review-clients.md) |
| R94 | [P36 · Settings, preferences and configuration center](docs/diwan/review-clients.md#p36) | Declare type, owner, scope, default and restart impact per setting. | [ADR-0059](docs/adr/0059-review-clients.md) |
| R95 | [P37 · Onboarding, setup wizard and first run](docs/diwan/review-clients.md#p37) | Offer create local, host or join existing service. | [ADR-0059](docs/adr/0059-review-clients.md) |
| R96 | [P38 · Accessibility, internationalization and RTL](docs/diwan/review-clients.md#p38) | Require named roles, logical focus order, visible focus, reduced motion, keyboard access, high contrast and text scaling. | [ADR-0059](docs/adr/0059-review-clients.md) |
| R97 | [P39 · Design identity, branding and iconography](docs/diwan/review-clients.md#p39) | Use [repository assets](brand/README.md) and semantic tokens for the Diwan name, glyph, typography, focus and status. | [ADR-0059](docs/adr/0059-review-clients.md) |
| R98 | [P40 · Client feature parity and adaptive UX](docs/diwan/review-clients.md#p40) | Maintain the matrix above per negotiated client capability. | [ADR-0059](docs/adr/0059-review-clients.md) |

### Administration and ecosystem

| ID | Review | Accepted control | Decision |
|---|---|---|---|
| R99 | [P41 · Enterprise architecture and Community boundaries](docs/diwan/review-governance.md#p41) | Build Community from this repository without commercial imports or activation. | [ADR-0060](docs/adr/0060-review-governance.md) |
| R100 | [P42 · Licensing, entitlements and offline activation](docs/diwan/review-governance.md#p42) | Exchange an offline challenge containing installation identity, module set and nonce for an authenticated, versioned response. | [ADR-0060](docs/adr/0060-review-governance.md) |
| R101 | [P43 · Marketplace and extension distribution](docs/diwan/review-governance.md#p43) | Separate listing, publisher verification, package integrity and project activation. | [ADR-0060](docs/adr/0060-review-governance.md) |
| R102 | [P44 · Secrets, credentials, vault and key management](docs/diwan/review-governance.md#p44) | Keep references in settings and executable grants in the authorized vault. | [ADR-0060](docs/adr/0060-review-governance.md) |
| R103 | [P45 · Compliance, privacy and data governance](docs/diwan/review-governance.md#p45) | Classify each object by owner, tenant, permitted region, purpose, retention and lawful hold reference. | [ADR-0060](docs/adr/0060-review-governance.md) |
| R104 | [P46 · Audit, evidence and accountability](docs/diwan/review-governance.md#p46) | Correlate initiating person, agent, effective grant, device, plan, effect ID, policy revision, artifact digest and disposition. | [ADR-0060](docs/adr/0060-review-governance.md) |
| R105 | [P47 · Distributed systems, clustering and high availability](docs/diwan/review-governance.md#p47) | Use the authoritative transactional store for renewable leadership and monotonically increasing fencing epochs per partition. | [ADR-0060](docs/adr/0060-review-governance.md) |
| R106 | [P48 · Device management and fleet administration](docs/diwan/review-governance.md#p48) | Enroll with a single-use challenge and independent device consent. | [ADR-0060](docs/adr/0060-review-governance.md) |
| R107 | [P49 · Public SDKs, developer platform and API governance](docs/diwan/review-governance.md#p49) | Generate supported client bindings from the approved schema. | [ADR-0060](docs/adr/0060-review-governance.md) |
| R108 | [P50 · Open-source governance and contribution model](docs/diwan/review-governance.md#p50) | Follow [contribution rules](CONTRIBUTING.md), signed-off commits and task-scoped PRs. | [ADR-0060](docs/adr/0060-review-governance.md) |

### Final cross-domain audits

| ID | Review | Accepted control | Decision |
|---|---|---|---|
| R109 | [P51 · Architecture consistency and dependency audit](docs/diwan/review-integration.md#p51) | Use the findings table to apply explicit successor decisions without editing accepted history. | [ADR-0061](docs/adr/0061-review-integration.md) |
| R110 | [P52 · Registry consolidation and ownership audit](docs/diwan/review-integration.md#p52) | The catalogue audit expands 192 compact and 864 individual views. | [ADR-0061](docs/adr/0061-review-integration.md) |
| R111 | [P53 · Technology stack and dependency finalization](docs/diwan/review-integration.md#p53) | Retain Rust, GPUI, React and TypeScript, Connect and Protobuf, SQLite, PostgreSQL and primary Neo4j. | [ADR-0061](docs/adr/0061-review-integration.md) |
| R112 | [P54 · Monorepo, Rust workspace and package boundaries](docs/diwan/review-integration.md#p54) | Keep the existing pnpm workspace for web and generated clients. | [ADR-0061](docs/adr/0061-review-integration.md) |
| R113 | [P55 · Unified domain model and data contracts](docs/diwan/review-integration.md#p55) | Separate tenant, principal, agent, task, run, attempt and effect IDs. | [ADR-0061](docs/adr/0061-review-integration.md) |
| R114 | [P56 · Global performance and resource budget audit](docs/diwan/review-integration.md#p56) | Apply [global targets](docs/diwan/performance.md) together. | [ADR-0061](docs/adr/0061-review-integration.md) |
| R115 | [P57 · Threat modeling and security architecture audit](docs/diwan/review-integration.md#p57) | Apply the threat table to both first-party and agent-generated paths. | [ADR-0061](docs/adr/0061-review-integration.md) |
| R116 | [P58 · End-to-end integration and failure scenarios](docs/diwan/review-integration.md#p58) | Use the witness above with two devices, two memberships, a replacement model and one provider receipt. | [ADR-0061](docs/adr/0061-review-integration.md) |
| R117 | [P59 · Implementation roadmap and development sequencing](docs/diwan/review-integration.md#p59) | Use the gate table to sequence DIW-1017–1034 domain evidence with DIW-1035–1040 cross-domain checks. | [ADR-0061](docs/adr/0061-review-integration.md) |
| R118 | [P60 · MVP scope, release strategy and production readiness](docs/diwan/review-integration.md#p60) | Preserve the release-one core, generated interfaces, policy, team supervision, project basics, workflow engine, graph, module host, system tools, desktop, optional Notch and responsive web. | [ADR-0061](docs/adr/0061-review-integration.md) |

## Evidence map

The [roadmap](docs/15-roadmap-and-tasks.md#active-direction) owns task status. DIW-1016 records the architecture. Related tasks below track specific work and do not certify an entire decision. The [visual guide](docs/diwan/visuals/README.md) includes 221 illustrations and 21 offline labs, including the [six new scenarios](docs/diwan/visuals/README.md#try-the-cross-domain-examples). The [registry catalogue](docs/diwan/registries.md) covers 1,056 logical views. Consult each domain contract for profiles, features and budgets.

| Decision | Related work | Walkthrough | Required proof |
|---|---|---|---|
| [ADR-0033](docs/adr/0033-diwan.md) | DIW-1016 | [Memory](docs/diwan/memory.md) | [Core and transfer](docs/diwan/delivery.md#incremental-rollout) |
| [ADR-0034](docs/adr/0034-knowledge-graph.md) | DIW-992 | [Graph](docs/diwan/graph.md) | [Adapter contract](docs/diwan/delivery.md#required-experiments) |
| [ADR-0035](docs/adr/0035-installation-presets.md) | DIW-985 | [Setup](docs/diwan/setup.md) | [Installation matrix](docs/diwan/lifecycle.md#delivery-checks) |
| [ADR-0036](docs/adr/0036-supervision.md) | G3–G4, G6 | [Posta](docs/diwan/visuals/README.md#try-the-posta-example) | [Benchmarks](docs/diwan/supervisor-benchmarks.md) · [Gates](docs/diwan/delivery.md#supervision-evidence-across-gates) |
| [ADR-0037](docs/adr/0037-security.md) | G3–G4, G6 | [Security](docs/diwan/visuals/README.md#try-the-security-examples) | [Benchmarks](docs/diwan/security-benchmarks.md) · [Gates](docs/diwan/delivery.md#security-evidence-across-gates) |
| [ADR-0038](docs/adr/0038-resources.md) | DIW-988, DIW-989, DIW-1017 | [Resource](docs/diwan/visuals/README.md#try-the-resource-examples) | [Benchmarks](docs/diwan/performance.md) · [Gates](docs/diwan/delivery.md#resource-evidence-across-gates) |
| [ADR-0039](docs/adr/0039-storage.md) | DIW-1018 | [Storage](docs/diwan/visuals/README.md#try-the-storage-examples) | [Benchmarks](docs/diwan/storage-benchmarks.md) · [Gates](docs/diwan/delivery.md#storage-evidence-across-gates) |
| [ADR-0040](docs/adr/0040-ai-routing.md) | DIW-1019 | [Ai](docs/diwan/visuals/README.md#try-the-ai-examples) | [Benchmarks](docs/diwan/ai-benchmarks.md) · [Gates](docs/diwan/delivery.md#ai-evidence-across-gates) |
| [ADR-0041](docs/adr/0041-extensions.md) | DIW-1020 | [Extension](docs/diwan/visuals/README.md#try-the-extension-examples) | [Benchmarks](docs/diwan/extension-benchmarks.md) · [Gates](docs/diwan/delivery.md#extension-evidence-across-gates) |
| [ADR-0042](docs/adr/0042-communication.md) | DIW-1021 | [Network](docs/diwan/visuals/README.md#try-the-network-examples) | [Benchmarks](docs/diwan/network-benchmarks.md) · [Gates](docs/diwan/delivery.md#communication-evidence-across-gates) |
| [ADR-0043](docs/adr/0043-observability.md) | DIW-1022 | [Reliability](docs/diwan/visuals/README.md#try-the-reliability-examples) | [Benchmarks](docs/diwan/reliability-benchmarks.md) · [Gates](docs/diwan/delivery.md#reliability-evidence-across-gates) |
| [ADR-0044](docs/adr/0044-distribution.md) | DIW-1023 | [Distribution](docs/diwan/visuals/README.md#try-the-distribution-examples) | [Benchmarks](docs/diwan/distribution-benchmarks.md) · [Gates](docs/diwan/delivery.md#distribution-evidence-across-gates) |
| [ADR-0045](docs/adr/0045-recovery.md) | DIW-1024 | [Recovery](docs/diwan/visuals/README.md#try-the-recovery-examples) | [Benchmarks](docs/diwan/recovery-benchmarks.md) · [Gates](docs/diwan/delivery.md#recovery-evidence-across-gates) |
| [ADR-0046](docs/adr/0046-identity.md) | DIW-1025 | [Identity](docs/diwan/visuals/README.md#try-the-identity-examples) | [Benchmarks](docs/diwan/identity-benchmarks.md) · [Gates](docs/diwan/delivery.md#identity-evidence-across-gates) |
| [ADR-0047](docs/adr/0047-workspace.md) | DIW-1026 | [Workspace](docs/diwan/visuals/README.md#try-the-workspace-examples) | [Benchmarks](docs/diwan/ui-benchmarks.md) · [Gates](docs/diwan/delivery.md#workspace-evidence-across-gates) |
| [ADR-0048](docs/adr/0048-sessions.md) | DIW-1027 | [Session](docs/diwan/visuals/README.md#try-the-session-examples) | [Benchmarks](docs/diwan/session-benchmarks.md) · [Gates](docs/diwan/delivery.md#session-evidence-across-gates) |
| [ADR-0049](docs/adr/0049-projects.md) | DIW-1028 | [Project](docs/diwan/visuals/README.md#try-the-project-examples) | [Benchmarks](docs/diwan/project-benchmarks.md) · [Gates](docs/diwan/delivery.md#project-evidence-across-gates) |
| [ADR-0050](docs/adr/0050-environments.md) | DIW-1029 | [Environment](docs/diwan/visuals/README.md#try-the-environment-examples) | [Benchmarks](docs/diwan/environment-benchmarks.md) · [Gates](docs/diwan/delivery.md#environment-evidence-across-gates) |
| [ADR-0051](docs/adr/0051-quality.md) | DIW-1030 | [Quality](docs/diwan/visuals/README.md#try-the-quality-examples) | [Benchmarks](docs/diwan/quality-benchmarks.md) · [Gates](docs/diwan/delivery.md#quality-evidence-across-gates) |
| [ADR-0052](docs/adr/0052-delivery.md) | DIW-1031 | [Delivery](docs/diwan/visuals/README.md#try-the-delivery-examples) | [Benchmarks](docs/diwan/devops-benchmarks.md) · [Gates](docs/diwan/delivery.md#delivery-engine-evidence-across-gates) |
| [ADR-0053](docs/adr/0053-infrastructure.md) | DIW-1032 | [Infrastructure](docs/diwan/visuals/README.md#try-the-infrastructure-examples) | [Benchmarks](docs/diwan/infrastructure-benchmarks.md) · [Gates](docs/diwan/delivery.md#infrastructure-evidence-across-gates) |
| [ADR-0054](docs/adr/0054-interaction.md) | DIW-1033 | [Interaction](docs/diwan/visuals/README.md#try-the-interaction-examples) | [Benchmarks](docs/diwan/interaction-benchmarks.md) · [Gates](docs/diwan/delivery.md#interaction-evidence-across-gates) |
| [ADR-0055](docs/adr/0055-workflows.md) | DIW-1034 | [Workflow](docs/diwan/visuals/README.md#try-the-workflow-examples) | [Benchmarks](docs/diwan/workflow-benchmarks.md) · [Gates](docs/diwan/delivery.md#workflow-evidence-across-gates) |
| [ADR-0056](docs/adr/0056-review-intelligence.md) | DIW-1035 | [Intelligence, economics and agents](docs/diwan/review-intelligence.md) | [Fixtures](docs/diwan/review-intelligence.md#verification-matrix) |
| [ADR-0057](docs/adr/0057-review-tools.md) | DIW-1036 | [Workspace tools and authoring](docs/diwan/review-tools.md) | [Fixtures](docs/diwan/review-tools.md#verification-matrix) |
| [ADR-0058](docs/adr/0058-review-connections.md) | DIW-1037 | [Communication and integrations](docs/diwan/review-connections.md) | [Fixtures](docs/diwan/review-connections.md#verification-matrix) |
| [ADR-0059](docs/adr/0059-review-clients.md) | DIW-1038 | [Clients and experience](docs/diwan/review-clients.md) | [Fixtures](docs/diwan/review-clients.md#verification-matrix) |
| [ADR-0060](docs/adr/0060-review-governance.md) | DIW-1039 | [Administration and ecosystem](docs/diwan/review-governance.md) | [Fixtures](docs/diwan/review-governance.md#verification-matrix) |
| [ADR-0061](docs/adr/0061-review-integration.md) | DIW-1040 | [Final cross-domain audits](docs/diwan/review-integration.md) | [Fixtures](docs/diwan/review-integration.md#verification-matrix) |

## Review queue

No outstanding architecture reviews in this cycle. Keep new questions here until disposition. Qualification stays in the separate list below.

## Decisions and qualification

| ID | State | Subject | Next evidence or disposition |
|---|---|---|---|
| Q01 | Open choice | [Central workflow engine](docs/diwan/workflow-benchmarks.md) | Compare Temporal and Rust/PostgreSQL under identical timers, retries, upgrades and outages. Reject unsafe replay before scoring overhead. |
| Q02 | Candidate | [Embedded workflow engine](docs/diwan/delivery.md#required-experiments) | Test Rust/SQLite offline durability, cancellation, process death and recovery in Lite and Balanced. |
| Q03 | Target, proof pending | R25–28 · GPUI | Compare a real streaming run with Electron, including keyboard approvals, memory, frame times and rollback. |
| Q04 | Target, proof pending | R01 · Rust core | Replay Go fixtures read-only. Check authorization, ordering, cancellation and compatibility without issuing live effects twice. |
| Q05 | Proof pending | R04–05 · Lazy Neo4j | Measure cold activation, concurrent first requests, idle shutdown and recovery when the remote service fails. |
| Q06 | Settled | R04 · Graph selection | No engine selection benchmark. Exercise both adapters for correctness, permission filtering and rebuild under ADR-0034. |
| Q07 | Proof pending | R09 · Platform budgets | Pin hardware and builds for macOS, Windows and Linux. Compare startup, idle CPU, peak memory and interaction latency. |
| Q08 | Proof pending | R09/R18 · 90-day endurance | Record queue, memory and handle growth, cache eviction and recovery after sustained load. Distinguish real elapsed time from simulation. |
| Q09 | Proof pending | [21-day supervisor](docs/diwan/supervision.md#a-21-day-acceptance-exercise) | Run the virtual-time exercise through blocked approvals, budget pressure, independent review and delegation. |
| Q10 | Proof pending | R03/R32 · Model and device transfer | Interrupt a task on one OS, resume with another provider and fence the previous attempt. Check identity, grants, checkpoint and effects. |
| Q11 | Proof pending | R23–24 · Tenant isolation | Share one agent with different grants, revoke one membership and verify sessions, retrieval, caches and audit access. |
| Q12 | Proof pending | R21–22 · Recovery drill | Restore to clean infrastructure, rotate affected credentials, check lost work, time to service and duplicate prevention. |
| Q13 | Proof pending | R28 · Generated layout | Install, select and revert during a stream without restart. Check protected actions, retained memory and persistence after restart. |
| Q14 | Proof pending | [External effects](docs/diwan/workflow-recovery.md) | Lose the response after a remote commit, then restart and redeliver. Reconcile or hold unknown outcomes before retry. |
| Q15 | Settled, tests pending | DIW-875 · Authentication | [ADR-0060](docs/adr/0060-review-governance.md) retains controlled bootstrap and per-device protections. Team membership and optional VPN apply to the target. Verify revocation at G3. |
| Q16 | Packaging policy accepted, clearance pending | DIW-876 · Artifact storage and distribution | [ADR-0061](docs/diwan/review-integration.md#findings-and-dispositions) separates object data from install packages. Verify redistribution, pinned versions and offline bundles before inclusion. |

## Delivery dependencies

The [rollout contract](docs/diwan/delivery.md#incremental-rollout) owns dependencies and rollback. Every promotion needs a scoped task, results, failures, owner review and reversal evidence.

```mermaid
flowchart TD
  A["DIW-1016"] --> B["G0 · Beta fixtures"]
  B --> C["G1 · Rust, graph and SQLite"]
  B --> D["G2 · GPUI"]
  V["Stable view contract"] --> D
  C --> E["G3 · Team authority"]
  E --> F["G4 · Runtime transfer"]
  E --> G["G5 · Intelligence"]
  D --> H["G6 · Integrated release evidence"]
  F --> H
  G --> H
```

G0 pins the beta across all three systems. G1 and G2 can progress independently once their prerequisites hold. G3 establishes shared ownership before agents move or knowledge crosses devices. G6 brings all three branches together for the [release witness](docs/diwan/delivery.md#end-to-end-release-witness).

## Update checklist

The review author maintains this file in the same PR as every new, revised, deferred or superseded review. The reviewer checks it before sign-off.

1. Search for the subject and reuse its ID. Allocate the next unused ID for a new topic, question or follow-up. Never reuse retired numbers. Record date, scope, outcome, owner or task, and PR in the history.
2. For an incomplete review, record what remains, the existing contract, the next decision and a testable exit criterion. Keep proposals visibly separate from approved scope.
3. When a queue item is reviewed, retain its P ID in history with a link to its R entry or disposition, remove it from the active queue and reconcile counts. If only part is accepted, leave the gap explicit. For revisions keep the R ID and record what changed.
4. Link the owning specification, affected ADRs, requirements, registry, diagram or lab, benchmark, task and gate where applicable. Update the evidence map, cross-cutting follow-ups, dependencies and next suggestion together. Preserve accepted ADRs and record changes in a successor.
5. Keep implementation status in the roadmap. Link measured evidence with revision, platform, fixture, result, failures and rollback before marking a gate qualified. Record skipped checks explicitly.
6. Verify unique IDs, counts, links, anchors and diagram rendering. Follow [agent checks](AGENTS.md) and include the tracker change in PR evidence.

## Review history

| Date | Owner or task | Scope and outcome | Source |
|---|---|---|---|
| 2026-12-30 | DIW-1016 | Baseline inventory of R01–58, P01–60 and Q01–16 through ADR-0055. This date records consolidation, not the dates of individual decisions. | [PR #177](https://github.com/nasraldin/diwan/pull/177) · [source revision](https://github.com/nasraldin/diwan/tree/12a41e61801be697880ccc020e432c89835deb9f) |
| 2026-12-30 | DIW-1016 | P01–P10 → R59–R68 · [Accepted design](docs/diwan/review-intelligence.md) · DIW-1035 pending | [PR #177](https://github.com/nasraldin/diwan/pull/177) |
| 2026-12-30 | DIW-1016 | P11–P20 → R69–R78 · [Accepted design](docs/diwan/review-tools.md) · DIW-1036 pending | [PR #177](https://github.com/nasraldin/diwan/pull/177) |
| 2026-12-30 | DIW-1016 | P21–P30 → R79–R88 · [Accepted design](docs/diwan/review-connections.md) · DIW-1037 pending | [PR #177](https://github.com/nasraldin/diwan/pull/177) |
| 2026-12-30 | DIW-1016 | P31–P40 → R89–R98 · [Accepted design](docs/diwan/review-clients.md) · DIW-1038 pending | [PR #177](https://github.com/nasraldin/diwan/pull/177) |
| 2026-12-30 | DIW-1016 | P41–P50 → R99–R108 · [Accepted design](docs/diwan/review-governance.md) · DIW-1039 pending | [PR #177](https://github.com/nasraldin/diwan/pull/177) |
| 2026-12-30 | DIW-1016 | P51–P60 → R109–R118 · [Accepted design](docs/diwan/review-integration.md) · DIW-1040 pending | [PR #177](https://github.com/nasraldin/diwan/pull/177) |

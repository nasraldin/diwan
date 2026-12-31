# Diwan · ديوان

**Target architecture · DIW-1016** · [Decision](../adr/0033-diwan.md) · [Graph amendment](../adr/0034-knowledge-graph.md) · [Installation decision](../adr/0035-installation-presets.md) · [Supervision decision](../adr/0036-supervision.md) · [Security decision](../adr/0037-security.md) · [Beta implementation](../15-roadmap-and-tasks.md#current-implementation-snapshot) · [Delivery gates](delivery.md) · [Public CLI](../user-guide/README.md#command-line)

A project should keep moving when a contributor leaves, a laptop sleeps or a provider fails. People choose which agents to share and how to work. Diwan owns the project record, validates every action and preserves evidence. A model can plan or advise. A person can intervene.

[Clean cutover](cutover.md) · [ADR-0062](../adr/0062-clean-cutover.md) · Source ownership, removed products, test evidence and remaining release gates.

[Review tracker](../../ARCHITECTURE_REVIEW_TRACKER.md) · Reviewed topics, remaining questions and qualification gates.

[Cross-domain review decisions and fixtures](reviews.md)

## Start with one task

[Visual guide with 221 illustrated examples](visuals/README.md) · [Try the bilingual Posta simulation](visuals/README.md#try-the-posta-example)

[ADR-0038](../adr/0038-resources.md) · [Adaptive admission](resources.md) · [Lifecycle](resource-lifecycle.md) · [Ten features and CLI](resource-operations.md) · [48 resource views](resource-registry.md) · [Performance goals and evidence](performance.md) · [Interactive resource guide](visuals/README.md#try-the-resource-examples)

[ADR-0039](../adr/0039-storage.md) · [Storage engine](storage.md) · [Lifecycle and recovery](data-lifecycle.md) · [Adaptive Sync](synchronization.md) · [Retrieval](retrieval.md) · [Ten features and CLI](storage-operations.md) · [48 storage views](storage-registry.md) · [Benchmarks](storage-benchmarks.md) · [Storage lab](visuals/README.md#try-the-storage-examples)

[ADR-0040](../adr/0040-ai-routing.md) · [AI providers](ai-providers.md) · [Balanced routing](ai-routing.md) · [Context and local models](ai-context.md) · [Cost and recovery](ai-economics.md) · [Features and CLI](ai-operations.md) · [48 AI views](ai-registry.md) · [Evaluation](ai-benchmarks.md) · [AI lab](visuals/README.md#try-the-ai-examples)

[ADR-0041](../adr/0041-extensions.md) · [Extensions](extensions.md) · [Tools and MCP](tooling.md) · [Skills](skills.md) · [Features and CLI](extension-operations.md) · [48 extension views](extension-registry.md) · [Benchmark](extension-benchmarks.md) · [Extension lab](visuals/README.md#try-the-extension-examples)

[ADR-0042](../adr/0042-communication.md) · [Communication and API](communication.md) · [Recovery](network-recovery.md) · [Events and transfers](network-streams.md) · [Profiles and CLI](network-operations.md) · [48 network views](network-registry.md) · [Qualification](network-benchmarks.md) · [Network lab](visuals/README.md#try-the-network-examples)

[ADR-0043](../adr/0043-observability.md) · [Health](observability.md) · [Telemetry](telemetry.md) · [Self-healing](self-healing.md) · [SLOs and CLI](reliability-operations.md) · [48 reliability views](reliability-registry.md) · [Performance Inspector](reliability-benchmarks.md) · [Reliability lab](visuals/README.md#try-the-reliability-examples)

[ADR-0044](../adr/0044-distribution.md) · [Installation](distribution.md) · [Deployment](distribution-deployment.md) · [Updates](distribution-updates.md) · [Migration](distribution-migration.md) · [Operations](distribution-operations.md) · [48 distribution views](distribution-registry.md) · [Release gates](distribution-benchmarks.md) · [Distribution lab](visuals/README.md#try-the-distribution-examples)

[ADR-0045](../adr/0045-recovery.md) · [Backup](recovery.md) · [Profiles and HA](recovery-profiles.md) · [Keys and drills](recovery-trust.md) · [Continuity](recovery-continuity.md) · [Recovery Center](recovery-operations.md) · [48 recovery views](recovery-registry.md) · [Benchmark](recovery-benchmarks.md) · [Recovery lab](visuals/README.md#try-the-recovery-examples)

[ADR-0046](../adr/0046-identity.md) · [Identity](identity.md) · [Agent ownership and sharing](identity-sharing.md) · [Access](identity-access.md) · [Administration](identity-administration.md) · [Workspace and CLI](identity-operations.md) · [48 identity views](identity-registry.md) · [Benchmark](identity-benchmarks.md) · [Identity lab](visuals/README.md#try-the-identity-examples)

[ADR-0047](../adr/0047-workspace.md) · [Design system](ui-design.md) · [Agent packages](ui-packages.md) · [Live switching](ui-runtime.md) · [12 features](ui-operations.md) · [48 UI views](ui-registry.md) · [Benchmark](ui-benchmarks.md) · [Workspace lab](visuals/README.md#try-the-workspace-examples)

[ADR-0048](../adr/0048-sessions.md) · [Sessions](sessions.md) · [Chat](session-chat.md) · [Streams](session-streams.md) · [Terminal](session-terminal.md) · [Recovery](session-recovery.md) · [12 features and 6 profiles](session-operations.md) · [48 session views](session-registry.md) · [Benchmark](session-benchmarks.md) · [Session lab](visuals/README.md#try-the-session-examples)

[ADR-0049](../adr/0049-projects.md) · [Projects and boards](projects.md) · [Git](project-git.md) · [Worktrees](project-worktrees.md) · [Conflicts](project-conflicts.md) · [Integration](project-integration.md) · [12 features and 6 profiles](project-operations.md) · [48 project views](project-registry.md) · [Benchmark](project-benchmarks.md) · [Project lab](visuals/README.md#try-the-project-examples)

[ADR-0050](../adr/0050-environments.md) · [Execution environments](environments.md) · [Providers and Marsa](environment-providers.md) · [Provisioning](environment-provisioning.md) · [Resources](environment-resources.md) · [Continuity](environment-continuity.md) · [12 features and 6 profiles](environment-operations.md) · [48 environment views](environment-registry.md) · [Benchmark](environment-benchmarks.md) · [Environment lab](visuals/README.md#try-the-environment-examples)

[ADR-0051](../adr/0051-quality.md) · [Quality Engine](quality.md) · [Integrity](quality-integrity.md) · [Regression](quality-regression.md) · [Review and evidence](quality-review.md) · [Platform testing](quality-platforms.md) · [12 features and 6 profiles](quality-operations.md) · [48 quality views](quality-registry.md) · [Benchmark](quality-benchmarks.md) · [Quality lab](visuals/README.md#try-the-quality-examples)

[ADR-0052](../adr/0052-delivery.md) · [Delivery Engine](devops.md) · [CI/CD and releases](devops-pipelines.md) · [Infrastructure](devops-infrastructure.md) · [Authority](devops-authority.md) · [Health and recovery](devops-recovery.md) · [12 features and 6 profiles](devops-operations.md) · [48 delivery views](devops-registry.md) · [Benchmark](devops-benchmarks.md) · [Delivery lab](visuals/README.md#try-the-delivery-examples)

[ADR-0053](../adr/0053-infrastructure.md) · [Infrastructure Engine](infrastructure.md) · [Inventory](infrastructure-inventory.md) · [Platforms](infrastructure-platforms.md) · [Forecasts and costs](infrastructure-intelligence.md) · [Authority](infrastructure-authority.md) · [12 features and 6 profiles](infrastructure-operations.md) · [48 views](infrastructure-registry.md) · [Benchmark](infrastructure-benchmarks.md) · [Operations lab](visuals/README.md#try-the-infrastructure-examples)

[ADR-0054](../adr/0054-interaction.md) · [Interaction Engine](interaction.md) · [Browser and desktop](interaction-surfaces.md) · [Privacy and control](interaction-authority.md) · [Visual QA](interaction-vision.md) · [Verification and recovery](interaction-continuity.md) · [Learning and profiles](interaction-operations.md) · [48 views](interaction-registry.md) · [Benchmark](interaction-benchmarks.md) · [Interaction lab](visuals/README.md#try-the-interaction-examples)

[ADR-0055](../adr/0055-workflows.md) · [Workflow Engine](workflows.md) · [Authoring](workflow-authoring.md) · [Triggers](workflow-events.md) · [Schedules](workflow-scheduling.md) · [Runtime](workflow-runtime.md) · [Recovery](workflow-recovery.md) · [Authority](workflow-authority.md) · [Center](workflow-operations.md) · [48 views](workflow-registry.md) · [Benchmark](workflow-benchmarks.md) · [Lab](visuals/README.md#try-the-workflow-examples)

[Security architecture](security.md) · [Try device sharing, permissions and isolation](visuals/README.md#try-the-security-examples)

A backend agent on a member's Mac requests permission midway through a change. The supervisor checks progress and permitted alternatives. If no local alternative works, the scheduler restores the last confirmed changes on an eligible Linux sandbox. A second member sees the same task from Windows in a different layout. A reviewer checks the diff and tests. After the original member leaves, the project retains the verified fix and loses access to that member's resources.

| Read in order | Questions answered |
|---|---|
| [First launch and presets](setup.md) | What does Personal Balanced start, and how do I customize Lite? |
| [Component lifecycle](lifecycle.md) | How do services wake, adapt, migrate and recover? |
| [System boundaries](system.md) | What runs locally, centrally and on a shared device? |
| [Team operations](teams.md) | Who can assign, approve, intervene and recover? |
| [Device ownership](security.md) | Who can authorize a tool on a shared laptop? |
| [Execution isolation](isolation.md) | Which of seven profiles and six boundaries apply? |
| [Data and AI trust](data-trust.md) | What if a document, model, tool, extension or memory entry is misleading? |
| [Incident operations](security-operations.md) | What stops during revocation and what can continue? |
| [Security qualification](security-benchmarks.md) | What evidence is required before unattended work? |
| [Running a project for weeks](supervision.md) | How does a 21-day mission become an executable plan and who gets each task? |
| [Decisions, money and quality](controls.md) | What can run, what does it cost and who verifies the result? |
| [Recovery and oversight](continuity.md) | How do takeovers, Away mode and X1–X8 work? |
| [Supervisor benchmarks](supervisor-benchmarks.md) | How do we qualify scheduling, failover and 30–90 days of operation? |
| [Agent runtime](runtime.md) | Which identity, model, skills and permissions apply? |
| [Transfer protocol](transfer.md) | What survives a crash, and how do we prevent duplicate writes? |
| [Knowledge and privacy](memory.md) | What can the next agent learn, and what stays private? |
| [Knowledge graph](graph.md) | Where does Neo4j run, when is Relational Graph used and how does recovery work? |
| [Workspace styles](workspaces.md) | How do users start in Majlis and install an agent-designed workspace alongside the four built-ins? |
| [Registry catalogue](registries.md) | Where do extensions fit without duplicating state? |
| [Measurement protocol](performance.md) | How do we detect slowing down over weeks? |
| [Delivery and verification](delivery.md) | What gets built first and when can the beta retire? |

## Status and scope

The owner accepted team operation, autonomous recovery, shared memory and user-controlled presentation. The previous runtime review is recorded in full as a design baseline. Protocol details and numerical goals require validation. Examples use synthetic data. No diagram here claims implementation.

Community includes personal and self-hosted team operation, sharing, isolation, supervision, knowledge, portability, styles and verification without paid infrastructure or commercial scale caps. Enterprise can extend fleet administration, SSO, governance, reporting and support under [the edition contract](../23-editions-and-commercial-boundary.md). Capability limits are technical or policy based. Cloud inference and third-party tools can incur provider charges.

Keep coding workspaces, visual workflows and team operations as independent modules on the same project model. Board, editor, diff, terminal, chat, knowledge, approvals, QA and deployment may appear together or separately. Adding a module must not require rebuilding the scheduler or rewriting each style.

## Keeping decisions

Record each new agreement in the owning specification, link the requirement and verification task, and state what remains open. Supersede structural decisions through an ADR. Preserve contrary evidence and previous releases. A screen, experiment, proposal or benchmark target cannot establish shipping status. Old numbered contracts and compatibility plans apply only where compatible with ADR-0033 as amended by ADR-0034 through ADR-0061.

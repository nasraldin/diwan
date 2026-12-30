# 23 · Community and Enterprise

[Workflow automation](diwan/workflows.md) · Workflow automation remains Community.

[Interaction Engine](diwan/interaction.md) · Core interaction capabilities remain Community.

[Infrastructure Engine](diwan/infrastructure.md) · Core operations remain Community.

[Delivery Engine](diwan/devops.md) · Core delivery and unlimited stages remain Community.

[Quality Engine](diwan/quality.md) · Core testing and verification remain Community.

[Execution environments](diwan/environments.md) · Core environment controls remain Community.

[Project architecture](diwan/projects.md) · Core planning, Git, worktrees, review and safety remain Community. Enterprise may add centralized cross-organization governance.

[Workspace architecture](diwan/ui-operations.md) · Keep unlimited personal styles and recovery in Community.

[Identity architecture](diwan/identity-administration.md) · Multiple organizations, local vault, ordinary sharing, scoped permissions and privacy controls belong to Community. Enterprise adds corporate SSO, SCIM, directory sync, advanced delegated administration, central compliance and cross-installation policy distribution.

[Extension architecture](diwan/extensions.md) · Keep extension contracts and offline operation in Community.

[Community resource controls and diagnostics](diwan/resource-operations.md) · ADR-0038

[ADR-0037](adr/0037-security.md) includes owner control, all seven security profiles, security operations, multi-party approval, SEC-X1–10 and local audit/export in Community. Optional organizational integrations cannot gate these controls.

[ADR-0036](adr/0036-supervision.md) keeps personal and self-hosted team supervision, scoped substitutes, independent review, X1–X8 and the supervisor catalogue in Community. Commercial governance extensions cannot be prerequisites for these controls.

[Personal Pro and Distributed](diwan/setup.md) are configuration presets available to Community users. An installation preset never changes edition or grants Enterprise privileges. Commercial extensions remain independent of the core installation, customization and recovery paths.

The [current Community baseline](diwan/README.md) includes distributed execution, supervisor assignment, project memory and user-defined layouts. Enterprise extensions cannot gate safety, portability or ordinary team use.

**Decision:** accepted by Nasr on 2026-11-10; [ADR-0016](adr/0016-community-and-enterprise.md). This is the product boundary, not a list of released features. The [implementation snapshot](15-roadmap-and-tasks.md#current-implementation-snapshot) records what exists today.

Diwan has two editions built on the same platform. Community gives developers and teams the tools to plan, build, test and deliver software with AI agents. Enterprise adds the controls an organisation needs to operate Diwan across departments and installations.

## 1. The commitment to Community

Diwan Community is free, open source and self-hostable under Apache-2.0. It serves individual developers, startups, open-source teams and organisations running their own infrastructure. It must be a complete product, with useful autonomy, secure collaboration and reliable verification.

Community has no commercial limits on users, projects, environments, connected nodes or remote runners. Hardware, provider quotas and configured safety limits still apply. Using Diwan at scale must not require Enterprise code or a commercial core dependency.

Users bring their own agents and model providers. They may use paid providers or models available locally. Neither edition requires a Diwan account in the cloud, hosted orchestration, a managed inference subscription or a vendor licence service to run Community.

## 2. Feature allocation

| Area | Community includes | Enterprise adds |
|---|---|---|
| AI agents | Supervisor, discovery, delegation, execution and independent review | Central administration of agent configurations across an organisation |
| Autonomy | Assisted, supervised and autonomous working styles, subject to action policies | Organisation-wide policy packs, approval delegation and separation of duties |
| Execution environments | Containers, virtual machines and remote runners; platform tooling such as Tart, QEMU, Android SDK and xtool where supported | Managed golden-image catalogs, fleet inventory and organisation-wide environment policy |
| Work management | Boards, epics, stories, tasks, bugs, sprints, dependencies and project budgets | Department and portfolio planning, executive views and global resource allocation policy |
| Collaboration | Local and remote nodes, shared project authority, membership and project roles | Organisation hierarchy and delegated administration across departments |
| Code intelligence | Code graph, vector search, architecture explorer and change-impact analysis | Cross-portfolio risk analysis and architecture governance |
| Database Studio | Database connections, SQL/NoSQL browsing, ER diagrams and schema comparison | Central access governance and compliance reporting |
| QA | Automated E2E, manual test cases, web/desktop/mobile testing and evidence | Organisation-wide test governance, certification and evidence-preservation programmes |
| Delivery | DEV, QA, PP and PROD environments, connectors, deployments and quality gates | Central environment governance and formal change-management controls |
| Integrations | Jira, Confluence, GitHub, GitLab, Azure DevOps and Linear connectors | Organisation-wide connector and credential administration; supported custom integrations |
| Import and migration | Full imports, two-way sync, conflict resolution, export and migration | Coordination and reconciliation reporting for large migrations across departments |
| Documents and files | Code editing, office-document integration, PDF/media viewing and diffs | Central retention and document-governance programmes |
| Security | Authentication, project RBAC, encryption, secret protection, approvals and complete local audit history/export | Enterprise SSO, SCIM, group synchronisation, advanced organisational policy and central security reporting |
| Observability | Logs, metrics, traces and export | Fleet analytics, compliance dashboards and supported monitoring integrations |
| Offline use | Local and on-premises operation, including local models when installed | The same, with offline commercial activation and renewal |
| APIs, MCP and SDK | Public, usable interfaces for the complete Community workflow | Additional governance interfaces for installed Enterprise modules |
| Support | Documentation and community support | Contractual response times, priority support, training and professional services |

These allocations are commitments for the target product. They do not approve every named tool as a dependency or promise identical platform support. Compatibility and licence reviews happen before each integration is implemented.

## 3. Enterprise modules

Enterprise is commercially licensed and self-hostable. Its implementation lives in a separate repository; everything in this Community repository remains Apache-2.0.

| Module | Responsibility | Community boundary it must preserve |
|---|---|---|
| Identity and governance | Enterprise SSO using SAML/OIDC, SCIM, corporate group sync, delegated administration and organisational policy distribution | Secure local authentication, project membership, roles and approvals stay free |
| Portfolio management | Department planning, strategic roadmaps, cross-project executive reporting and organisation-wide budget allocation | Ordinary project views, budgets and usage remain in Community |
| Fleet management | Central inventory, approved image catalogs, managed upgrades, device compliance and remote administration | Connecting and using multiple nodes or runners stays free |
| Compliance and audit management | Retention programmes, audit packages, regulatory mappings, attestations and evidence preservation | Local audit history, QA evidence and their export remain complete in Community |
| Integration administration | Centrally managed connections, credential governance, sync-policy templates and coordinated migration reporting | Ordinary connectors, full migration and conflict resolution stay open source |
| Support and operations | Supported releases, incident response, deployment help, training and architecture reviews | Community remains installable and operable without a support contract |

Enterprise identity refers to administering corporate identity across an organisation. OIDC as a protocol is not an Enterprise entitlement; Community authentication must remain secure and extensible.

## 4. How to apply the boundary

A team can connect Jira, import its backlog, synchronise changes in both directions, assign approved work to agents and migrate the project to Diwan using Community alone. Connecting several external systems does not change the edition.

Enterprise may distribute connector policies across hundreds of projects, assign access through corporate groups, coordinate an audited migration across departments, or provide contracted recovery assistance. The paid value is central governance and supported operations.

Apply the same rule to QA, environments, architecture intelligence and databases. A core capability does not become paid because it is useful to a business. Reject a feature allocation that leaves Community unable to finish an engineering workflow safely.

## 5. Licences and naming

| Part | Licence policy |
|---|---|
| Community core, public extension SDK and Community-owned connector code | Apache-2.0 |
| Enterprise implementation | Separate commercial licence in a separate repository |
| Third-party libraries, tools, assets and runtimes | Keep their own licences and attribution; review compatibility and redistribution before use |

Mandatory Community dependencies must be genuinely open source and self-hostable. No paid enterprise tier may be required for Community collaboration, scaling, orchestration or core operation. Prefer permissive licences where practical. A named external service can still require the user's own account or subscription; its connector must be optional, and core workflows must have a local path.

Call Community open source. Describe Diwan as an open-source Community platform with optional commercial Enterprise extensions, or as an open-core product. Do not describe proprietary Enterprise modules as fully open source. Apache-2.0 is already the repository licence; this decision does not relicense existing code.

## 6. Commercial direction

Community stays free. Enterprise licences and support contracts fund organisation-wide governance and supported operations. Annual self-hosted subscriptions and offline licences are the intended commercial offers. Managed hosting and managed inference are possible later services, never prerequisites for self-hosting.

Deployment assistance, training, migrations and custom integration work may be sold separately. Keep the generic connector SDK open. Do not charge per coding-agent run or test. Final prices, packaging and any metric based on centrally managed users or nodes remain undecided; they must not impose quotas on Community.

## 7. Related documents

- [Vision and principles](01-vision-and-principles.md): who Diwan serves and the product commitments.
- [Product requirements](02-product-requirements.md): capabilities and acceptance criteria.
- [Extension and distribution architecture](24-extensions-and-distributions.md): independent Community builds, module boundaries and licence failure behaviour.
- [Roadmap](15-roadmap-and-tasks.md#community-and-enterprise-delivery-track): Community first, Enterprise after its foundations.

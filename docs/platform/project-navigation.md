# Project navigation

Follow the [workspace composition contract](../diwan/workspaces.md). Preserve user intent and accessible actions across layouts. Treat the old frame, component coordinates and technology choices as historical evidence.

<details>
<summary>Earlier design and beta reference · retained for traceability only</summary>

**Status:** Proposed — the owner raised it on 16 November 2026 ("there is no sub sidebar when I click a project") and approved this direction the same day; drawn in the design system; not approved as a specification and not implemented. Community scope. Requirement FR-111. It would replace the *Project and Agents tabs* decision of 11 November in [10 §2](../10-ux-and-information-architecture.md#project-and-agents-tabs) for projects; that page is unchanged until this is approved. Tasks DIW-911–917, in the [implementation plan](../superpowers/plans/2026-11-16-project-navigation.md).

**Scope diagram:** none of its own. This is navigation in the desktop renderer's sidebar ([desktop window](desktop-window.md), [12 §5.1](../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop)), inside the desktop app of [containers](../architecture/containers.md); the one stored fact is which sections a project shows.

**Names.** The product name is not final. By the owner's rule of 16 November 2026 ([ADR-0022](../adr/0022-product-name-in-one-place.md), proposed) code and configuration will use neutral names; this page writes the working name in prose and today's `--ds-*` tokens, which become `--ds-*` (DIW-919).

## Purpose

Answer two questions the owner asked:

1. **Where do DevOps, Security, SEO and whatever comes next live?** In each project, not in the workspace sidebar.
2. **How does the owner move around inside a project?** The sidebar itself becomes the project's navigation when a project is opened.

## What exists today

Checked on 16 November 2026 against `main` (17254bb).

| Area | Today | Source |
|---|---|---|
| Workspace sidebar | Home, Board, Agents, Usage, Settings; then workspaces and their projects with running counts. Built, expanded and collapsed | [10 §2](../10-ux-and-information-architecture.md#2-navigation), [12 §5.1](../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop), DIW-016 |
| Selecting a project | Scopes Board, Agents and Usage to it. Nothing in the sidebar changes | [10 §2](../10-ux-and-information-architecture.md#2-navigation) |
| Project sections | Decided 11 November as **tabs** on the project's Board: Board · List · Specifications · Security · Operations. "Five top-level views only" | [10 §2](../10-ux-and-information-architecture.md#project-and-agents-tabs) |
| The screens behind them | Specifications, project security, operations, deployment and releases, the quality engine, files and Database Studio are specified; most are planned, not built | [S21](../screens/S21-specifications.md), [S19](../screens/S19-project-security.md), [S22](../screens/S22-operations.md), [deployment and releases](deployment-and-releases.md), [quality engine](quality-engine.md), [documents and artifacts](documents-and-artifacts.md), [Database Studio](intelligence-and-databases.md#2-database-studio) |
| SEO | Does not exist in any document | — |

## Why per project

- Pipelines, environments, findings and a site's search health each describe **one repository and one delivered product**. Their data, policies, budgets and permissions are already scoped to a project ([07](../07-settings-and-policies.md)).
- A workspace item for each would either repeat the project's page or show a mixture of unrelated projects.
- The workspace keeps **roll-ups**: a card on Home or the workspace overview ([S14](../screens/S14-workspace-overview.md)) that counts across projects ("2 projects have open security findings") and opens the project's section.
- There is no item called *Other*. A section that only some projects need is switched on for those projects.

## Why a sidebar and not tabs

Five tabs across the top was the 11 November answer. The owner now wants more sections than a tab row holds, and tabs give no room for groups, counts or sections that are off. The sidebar already has that room, collapses to a rail, and mirrors in Arabic.

A second column beside the sidebar was considered and not chosen: it takes width from every page and from the side workspace ([shell panels](shell-panels.md)).

## The app level above the workspace

Decided by the owner on 21 November 2026: the sidebar has **three** levels, not two. Above the workspace level sits the **app level**, for the pages that belong to the whole installation: Workspaces, System, Members, Machines, Usage and Settings. It is reached from the workspace switcher at the top of the sidebar, and it replaces the workspace level in the same panel, as the project level does below. [S28](../screens/S28-app-level.md) specifies it; where this page says "both levels" it means the workspace and the project levels, and the same rules (one navigation landmark, the level announced on change, deep links opening the right level) apply to all three.

## The project sidebar

Opening a project (from the sidebar's project list, a breadcrumb, a notification or a link) changes the sidebar from the workspace level to the project level. Same panel, same width (272 expanded, 72 collapsed), same window controls, toggle, Machines and account rows.

From the top:

| Part | What it is |
|---|---|
| **Back row** | An arrow and the workspace's name. Returns to the workspace level, on the view that was open before |
| **Project** | The project's initial, name and one line of status (runs in progress, workspace). It is also the project switcher: its menu lists the workspace's other projects |
| **Sections** | The list below, in groups |
| Machines, account | Unchanged. The Machines row is a menu of the machines; the Machines page itself is at the app level ([S28](../screens/S28-app-level.md)) |

### Sections

| Group | Section | Shows | Defined by | On by default |
|---|---|---|---|---|
| — | Overview | The project's status, live runs and what needs the owner | new; DIW-917 draws it | Yes |
| — | Board | Board and list of the project's work | [S02](../screens/S02-board.md) | Yes |
| — | Specifications | Specifications and their linked work | [S21](../screens/S21-specifications.md), FR-99 | Yes |
| Build | Runs | Live and past runs | [S04](../screens/S04-run.md) | Yes |
| Build | Changes | Change requests and their review | FR-22 | Yes |
| Build | Files | The project's files and artifacts | [documents and artifacts](documents-and-artifacts.md) | Yes |
| Build | Database | Database Studio connections | [Database Studio](intelligence-and-databases.md#2-database-studio) | When the project has a connection |
| Ship | DevOps | Pipelines, environments, releases, and operating what is deployed | [deployment and releases](deployment-and-releases.md), [operations](operations.md), [S22](../screens/S22-operations.md) | Yes |
| Ship | Security | Scans, findings and their fixes | [project security](project-security.md), [S19](../screens/S19-project-security.md) | Yes |
| Ship | Quality | Tests, coverage and evidence | [quality engine](quality-engine.md) | Yes |
| Ship | SEO | A site's search health | FR-112, not specified | No |
| — | Project settings | The project's policies, budget, connections and which sections show | [settings](settings.md), [07](../07-settings-and-policies.md) | Yes |

Rules:

- **A section appears only when its screen exists** in the build. The table is the target; nothing shows an empty page.
- **Sections can be switched off per project**, in *Project settings › Sections*. Overview, Board and Project settings cannot be switched off. The choice belongs to the project and is the same on every device.
- **Switching a section off hides its navigation only.** It does not stop scans, pipelines or checks, and does not change any policy. The setting says so.
- **Order and groups are fixed** in the first version; only on and off is a choice.
- A section may carry a count (open findings, failed pipelines), using the count style the workspace items already have. The saffron *Needs you* count stays for things that wait for the owner.
- **DevOps is one section with tabs inside** (Pipelines, Environments, Releases, Operations), which keeps today's [S22](../screens/S22-operations.md) and the planned deployment screens together.

### Behaviour

- The page opened on entering a project is the section last open in that project on this device; the first time, Overview.
- The breadcrumb reads workspace › project › section. Each part is a link.
- The collapsed rail shows the back arrow, the project's initial, then an icon per section with a divider between groups; a tooltip names each. Hovering the project's initial opens the same flyout the workspace switcher uses.
- The workspace's **Agents** and **Usage** are still reached from the workspace level. Inside a project, the runs, agents and spend of that project are in Overview and Runs; a link there opens the workspace view filtered to the project.
- ⌘K, deep links and notifications open the right level and section directly.
- Keyboard: the sidebar is one navigation landmark at both levels; the back row is its first item; arrow keys move, Enter opens. *Go back to the workspace* has a shortcut, confirmed in DIW-911.
- In Arabic the sidebar mirrors and the back arrow points the other way.
- The side workspace's New tab ([shell panels](shell-panels.md#new-tab)) offers the current level's views: workspace views at the workspace level, the project's sections inside a project. *(Proposed; not drawn — DIW-917.)*

## Stored where

| What | Where | Why |
|---|---|---|
| Which sections a project shows | The server, as a project setting | The same for everyone and every device that opens the project |
| The last section open per project; expanded or collapsed | This device | Personal, like the sidebar mode today |

## Proposed strings

Not in the [glossary](../glossary.md) or the catalogs yet: each enters the glossary in the same commit as its catalog keys, after the check in [19 §6](../19-voice-and-copy.md). These are the strings drawn. Home, Board, Specifications, Security and Settings reuse existing terms.

| Where | English | Arabic |
|---|---|---|
| Sections | Overview · Board · Specifications | نظرة عامة · اللوحة · المواصفات |
| Group | Build | البناء |
| Sections | Runs · Changes · Files · Database | التشغيلات · التغييرات · الملفات · قاعدة البيانات |
| Group | Ship | الإصدار |
| Sections | DevOps · Security · Quality · SEO | النشر والتشغيل · الأمان · الجودة · تحسين محركات البحث |
| Section | Project settings | إعدادات المشروع |

"DevOps" has no settled Arabic term in the glossary; *النشر والتشغيل* (deploying and operating) is proposed, to be checked in DIW-911.

## Accessibility

- One navigation landmark with a name that says which level it is ("Workspace navigation", "Ajrly navigation"). Changing level moves focus to the first item and announces the new level.
- Group headings are headings for the lists under them, not buttons.
- The current section has `aria-current`. Counts are part of the item's name.
- In the rail every icon has a name and a tooltip; nothing is reachable by pointer only.

## Security

- **Hiding a section is not access control.** A section that is off is still reachable by its address for anyone allowed to see it, and what a person may see is decided by the checks each screen already has ([collaboration and authority](collaboration-and-authority.md)).
- Switching a section off never disables a security scan, a gate or a policy, and a section with something waiting for the owner cannot be switched off while it waits.
- The sections setting is validated with the `packages/contracts` schemas and changing it is audited.

## Design source

Figma *Diwan — Design System* (`JxR18l6GTSHFpcfXbFd2I2`), unpublished.

- Page **App Shell**, section *App Shell · Components*: **Sidebar** `200:3667` gained `Level` (Workspace, Project), so it has eight variants: Level × Mode (Expanded, Collapsed) × Direction.
- Page **App Shell**, section *Desktop window* `563:2919`: eight example windows, *Project sidebar* and *Project sidebar · Collapsed*, each in English and Arabic, light and dark.

## Acceptance evidence

- End-to-end screenshots of both levels, expanded and collapsed, in English and Arabic, light and dark.
- Opening a project from the list, a breadcrumb, a notification and a deep link each lands on the right level and section; back returns to the view that was open.
- A section switched off disappears on a second device; its address still answers for an allowed person; nothing it governs stops.
- A section whose screen is not built does not appear.
- Screen reader: the level change is announced; the current section is exposed.

## Decisions

Stated by the owner on 16 November 2026:

1. The project needs its own navigation in the sidebar.
2. DevOps, Security and SEO are wanted as sections; the recommendation that they belong to each project, with roll-ups at the workspace, was approved ("go ahead").
3. No *Other* item.

Stated by the owner on 21 November 2026:

4. Pages that do not belong to one workspace are not drawn inside a workspace. System is in the app's own sidebar, at a third level above the workspace ([S28](../screens/S28-app-level.md)).

## Open

Settled by DIW-911 before any code.

- **The 11 November tab decision.** Approving this page replaces *Project and Agents tabs* for projects in [10 §2](../10-ux-and-information-architecture.md#project-and-agents-tabs). The Agents tabs there are not affected.
- **The section list, the groups and the defaults** are proposed. *Quality* and *Overview* were not named by the owner.
- **DevOps as one section** containing operations, or *Operations* as its own section as S22 has it today.
- **SEO** has no specification. FR-112 is a placeholder; DIW-916 writes the specification or drops it.
- **Arabic for DevOps.**
- **Sections supplied by extensions** ([extensions](extensions.md), FR-96): whether an installed extension may add a section, and where it goes.
- **Web and iPad.** This page covers the desktop app. The iPad sidebar ([FR-44a](../02-product-requirements.md)) would follow; not specified here.

## Out of scope

Reordering or renaming sections; sections per person; a section shared between projects; the content of any section (each has its own specification); iPhone and Android navigation.

</details>

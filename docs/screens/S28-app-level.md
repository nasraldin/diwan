# S28 · App level · مستوى التطبيق

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: proposed, planned.** Decided by the owner on 21 November 2026 at the design review of [S26](S26-system.md). Design is task DIW-995. Not built.

**Purpose:** the pages that belong to the whole installation and not to one workspace. Before this decision every page was drawn inside a workspace, so there was no place for what all workspaces share.

## Three levels

The sidebar has three levels, and each level replaces the one before it, as a project already replaces a workspace:

| Level | What the sidebar lists | How the user gets there |
|---|---|---|
| **App** | Workspaces · System · Members · Machines · Usage · Settings | The workspace switcher at the top of the sidebar |
| **Workspace** | Home · Board · Agents · Usage · Settings, and the projects | Opening a workspace |
| **Project** | The project's sections | Opening a project |

At the app level the top of the sidebar shows the brand mark and name, from their variables ([ADR-0022](../adr/0022-product-name-in-one-place.md)).

## The app-level pages

| Page | What it holds | Specified in |
|---|---|---|
| Workspaces | A summary and the list of workspaces: projects, agents running, what needs the user, spend, state; *New workspace* | this page |
| System | Processes · Resources · Licences · Modules | [S26](S26-system.md) |
| Members | The people of the installation; workspace and project access is granted here | [S27](S27-system-status-and-members.md#members) |
| Machines | A summary and the list of machines: runner version, the workspaces each serves, agents, last seen, state; *Add a machine* | this page |
| Usage | Spend, runs, tokens and accounts for the installation, and spend against the limit for each workspace; *Set limits* | this page |
| Settings | The settings at Global scope, and *System* (where it runs, updates, the Notch, stop and remove) | [S09](S09-settings.md), [S27](S27-system-status-and-members.md#settings--system) |

## Rules

- A page is at the app level when its content does not change with the workspace. The System, Members and Machines pages never appear inside a workspace. The Machines row at the bottom of the sidebar stays at every level: it is a menu that lists the machines and opens the app-level Machines page, not a page of its own ([project navigation](../platform/project-navigation.md#the-project-sidebar)).
- The breadcrumb at the app level starts at the page, with no workspace before it.
- The command line and the API have no workspace argument for these pages.

## Text

| English | Arabic |
|---|---|
| Workspaces | مساحات العمل |
| System | النظام |
| Members | الأعضاء |
| Machines | الأجهزة |
| Usage | الاستهلاك |
| Settings | الإعدادات |

## Design

File *Desktop App*, page `13 · App level (S28)` (`853:10781`), section `853:10782`. Four frames a row: **EN·Light · EN·Dark · AR·Light · AR·Dark**.

| Row | Frames |
|---|---|
| Workspaces | `853:10790` `853:11868` `853:12296` `853:13016` |
| Machines | `853:13446` `853:13885` `853:14320` `853:14760` |
| Usage | `853:15197` `853:15599` `853:15989` `853:16392` |
| Workspaces · none yet | `860:4050` `860:4323` `860:4595` `860:4868` |
| Workspaces · pause asks first | `860:5141` `860:5325` `860:5508` `860:5692` |
| Machines · add a machine | `860:5876` `860:6092` `860:6296` `860:6511` |
| Usage · a workspace reached its limit | `860:6716` `860:6886` `860:7054` `860:7224` |

- **Library:** the Sidebar has `Level=App` in expanded and collapsed, LTR and RTL, published 2026-11-21. *System* is no longer in the workspace level.
- **Also at this level:** all of S26 (page 11), and from S27 (page 12) Settings › System, Members, and the system stopped, unreachable and starting pages.
- **Settings at the app level** is the Settings sections at Global scope plus *System*; the frames reuse the Settings navigation with *System* added.

**Settings at the app level** lists the sections that have a Global scope (Autonomy, Policy rules, Approvals, Notifications, Agents, Skills, Devices, Appearance & language, Activity) and *System*. *Projects* is a workspace section and is not listed. A workspace's Settings keeps its own list and scope.

## Desktop UI on this branch

The desktop sidebar has an app-level navigation model. Workspaces, System, Members, Machines, Usage and Settings each have a direct route. Selecting a workspace restores its navigation. The App-level navigation preview shows an empty workspace list, workspace pause, machine enrolment and a reached usage limit.

The app-level preview opens Workspaces, Machines and Usage from the sidebar. It uses synthetic summary metrics and data tables, with local controls for pause, enrolment and limits. [Frame audit](../design/desktop-frame-audit.md)

The workspace form in the preview uses the node’s workspace name rules. It trims and normalises the name and refuses a duplicate regardless of case.

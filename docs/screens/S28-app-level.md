# S28 · App level · مستوى التطبيق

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
| Workspaces | Every workspace as a card: open, create, pause, archive | to be written |
| System | Processes · Resources · Licences · Modules | [S26](S26-system.md) |
| Members | The people of the installation; workspace and project access is granted here | [S27](S27-system-status-and-members.md#members) |
| Machines | Runners and devices across all workspaces | to be written; today it is a row at the bottom of the workspace sidebar |
| Usage | Spend and limits for the whole installation; each workspace keeps its own Usage page | to be written |
| Settings | The settings at Global scope, and *System* (where it runs, updates, the Notch, stop and remove) | [S09](S09-settings.md), [S27](S27-system-status-and-members.md#settings--system) |

## Rules

- A page is at the app level when its content does not change with the workspace. System, Members and Machines never appear inside a workspace.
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

- **Library:** the Sidebar has `Level=App` in expanded and collapsed, LTR and RTL, published 2026-11-21. *System* is no longer in the workspace level.
- **Drawn at this level:** all of S26, and from S27 Settings › System, Members, and the system stopped, unreachable and starting pages.
- **Not drawn yet:** Workspaces, Machines, Usage for the installation, and the Settings sections at Global scope with their own navigation.

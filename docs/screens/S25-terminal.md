# S25 · Terminal · الطرفية

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: approved in direction, planned** ([FR-107](../platform/terminal.md)). Only the read-only run transcript is built ([S04](S04-run.md)). Desktop design done in DIW-863: see *Design* at the end.

**Purpose:** run any command, anywhere in Diwan, in the owner's own shell.

> **Open (16 November 2026):** the proposed side workspace has a Terminal tab and can dock along the bottom of the page. Whether this page's bottom panel becomes that layout is decided in DIW-900 ([shell panels › Open](../platform/shell-panels.md#open)). This page is unchanged until then.

**Where:** a panel docked at the bottom of whatever page is open; it is not a page of its own. It pushes the page's content up and never covers the page's own controls. Its settings are a section of Settings ([S09](S09-settings.md)).

## Layout
- **Tabs**, each named by where it runs: the project, a run, a machine. Then *New terminal* and *Close*.
- **The terminal**: a header with a state dot and a status line (the shell, the folder, the machine), and the screen.
- *New terminal* opens a menu: in this project, in a run's workspace, on a machine, choose a folder.
- The top edge is dragged to resize the panel; it can take the full height.

## States
- Starting; open; ended with its exit status and *Start again*; disconnected, with the screen kept.
- Refused by policy, with the rule named and *Ask for approval*.
- A run's workspace: read-only while the agent works, with *Take over*.
- Confirmations: pasting several lines; opening a link that a program printed.
- Hidden direction characters shown as marks, with a warning.

## Rules
- **The frame is left to right in every language.** Tabs and the header's status line follow the app language; the screen does not mirror.
- **Arabic text is joined and ordered** inside the left-to-right frame ([terminal › Arabic](../platform/terminal.md#arabic)).
- Each translated part of the status line is isolated, so a phrase with a Latin word in it keeps its order.
- Diwan's own lines (starting, ended) are in the app language. What programs print is never translated.
- The terminal follows the theme. Its font is CaskaydiaCove Nerd Font.

## iOS
None. Terminals are desktop only (FR-42, FR-44).

## Design (Figma — Desktop App › 04 · Agents & Runs)
Section **S25 · Terminal panel** `308:23636`, each row in **EN·Light · EN·Dark · AR·Light · AR·Dark**: the panel; new terminal menu; disconnected; ended; refused by policy; paste several lines; hidden direction characters; starting; open a link; full height; resizing; under the Run view.

The Run view's own Terminal tab with Arabic text is in section `101:53202`. The Terminal section of Settings and its menus are in Desktop App › 06 · Settings & Policies.

Node ids and what was looked at are in the [evidence](../design-evidence/DIW-863/README.md).

Not designed yet: search in the terminal; the scrollback limit reached; a second machine's shell refused for a missing key.

## Desktop UI on this branch

The Terminal design preview docks below the Board or Run and can grow by dragging its top edge or expand to fill the window. It keeps sample output when disconnected or ended, shows the policy refusal and hidden-direction example, and includes paste and link confirmations. The run terminal starts read-only and its takeover dialog enables sample input. Input appends to the displayed transcript. [Frame audit](../design/desktop-frame-audit.md#04--agents--runs)

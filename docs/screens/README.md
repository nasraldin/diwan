# Screen specifications

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

Use these records to extract actions, states, language requirements and existing implementation evidence. Validate each semantic view across the new styles.

Design order for Phase 0: **S12 → S14 → S15 → S16 → S01 → S02 → S03 → S05 → S04 → S06**, then the rest.

Component names refer to the [Figma library](https://www.figma.com/design/JxR18l6GTSHFpcfXbFd2I2) (Button, Status Badge, Avatar, Agent Chip, Tag, Kbd, Autonomy Control, Input, Toggle, Checkbox, Progress, Count Badge, Nav Item, Project Item, Tab, Task Card, Approval Card, Notification Item, Channel Chip, Logo/*).

| Spec | Screen |
|---|---|
| [S01](S01-home.md) | Home |
| [S02](S02-board.md) | Board |
| [S03](S03-task-detail.md) | Task detail |
| [S04](S04-run.md) | Run (live) |
| [S05](S05-approval.md) | Approval |
| [S06](S06-notifications.md) | Notifications / Inbox |
| [S07](S07-agents.md) | Agents, providers & runners |
| [S08](S08-usage.md) | Usage & credits |
| [S09](S09-settings.md) | Settings & policies |
| [S10](S10-command-palette.md) | Command palette |
| [S11](S11-plan-proposal.md) | Plan proposal review |
| [S12](S12-onboarding.md) | First run (Parts A–B) & sign-in |
| [S13](S13-ios-system.md) | iOS system surfaces |
| [S14](S14-workspace-overview.md) | Workspace overview (setup checklist → dashboard) |
| [S15](S15-new-project.md) | New project wizard |
| [S16](S16-assistant.md) | Diwan Assistant |
| [S17](S17-languages.md) | Languages & text (planned) |
| [S18](S18-library.md) | Library (planned) |
| [S19](S19-project-security.md) | Project security (planned) |
| [S20](S20-automations.md) | Automations (planned) |
| [S21](S21-specifications.md) | Specifications (planned) |
| [S22](S22-operations.md) | Operations (planned) |
| [S23](S23-agent-performance.md) | Agent performance (planned) |
| [S24](S24-discussion.md) | Discussion (planned; a tab, not a page) |
| [S25](S25-terminal.md) | Terminal (planned; a panel, not a page) |
| [S26](S26-system.md) | System: Processes, Resources, Licences, Modules (proposed) |
| [S27](S27-system-status-and-members.md) | System status, first run with the service, and members (proposed) |
| [S28](S28-app-level.md) | App level: Workspaces, System, Members, Machines, Usage, Settings (proposed) |

## Frame sizes

| Platform | Frames |
|---|---|
| Desktop | 1440 × 900 (primary), 1280 × 800 (check) |
| Web | 1440, 1024, 768, 390 |
| iOS | iPhone 16 Pro 402 × 874; check iPhone SE 375 × 667 |
| iPadOS | iPad Pro 13" 1032 × 1376 (portrait + landscape); iPad Air 11" 820 × 1180; Split View ½ check |
| Android (Phase 6, on hold) | Phone 412 × 917; tablet 1280 × 800 |

### iPad layout rules
- Regular width → sidebar + content (like desktop, no notification side panel by default; Inbox in sidebar).
- Board shows 3–4 columns in landscape with horizontal scroll; drag and drop enabled.
- Task detail opens as the right column of a split view; Approval as a centred sheet with Face ID / Touch ID.
- Assistant opens as a trailing panel (leading in Arabic).
- Compact width (Split View ⅓) → iPhone layout.

### Web layout rules
Web is fully responsive; the four frame widths stand for these ranges ([DIW-011 evidence](../design-evidence/DIW-011/README.md#responsive-rules-decided-here)):
- **≥ 1200 (1440):** desktop layout: expanded sidebar, full toolbar, Inbox | Assistant panel docked at the end edge. Home keeps its rail beside the main column from 1280.
- **1024–1199 (1024):** the sidebar collapses to the 72 px rail; panels and sheets open over the content; board columns scroll sideways.
- **768–1023 (768):** rail; compact toolbar; one column; panels, sheets and the review modal over a scrim.
- **< 768 (390):** top bar with the sidebar as a drawer; panels, task detail and the review open full screen; the board becomes a column pager and Move to replaces drag.

Every screen is delivered **complete — never as a sample**: all four of **EN·Light, EN·Dark, AR·Light, AR·Dark**, every state the spec lists, real sample data, and only library components and variables. Frames of one screen sit in one Section, one row per combination, labelled.

## Sample data (use everywhere for consistency)

| Item | Value |
|---|---|
| Workspaces | Work (Auvra, Ajrly), Home (Diwan, Homelab) |
| Project in focus | **Ajrly**, key `AJR` |
| Tasks | AJR-142 *Add booking cancellation endpoint with refund rules* (Needs you) · AJR-147 *Refund rules for partial cancellations* (Running, Codex) · AJR-139 *Booking list pagination* (In review) · AJR-151 *Email receipt template* (Queued) · AJR-133 *Rate limiter for public API* (Done) |
| Agents | Planner, Builder, Reviewer, Security, QA, Docs, Manager |
| Accounts | Claude Max (personal) · Codex (ChatGPT Pro) · Gemini API · opencode |
| Arabic titles | AJR-142 *إضافة واجهة إلغاء الحجز مع قواعد الاسترداد* |

## Approved platform screen work

The [expanded workspace requirements](../10-ux-and-information-architecture.md#expanded-project-workspace) and DIW-701–744 add QA, managed environments/live control, architecture, Database Studio, file/artifact review, releases and connector mapping/cutover flows. Before implementing a surface, extend its existing spec or allocate an unused screen ID, with EN/AR, light/dark, keyboard/accessibility and partial/offline/conflict/permission states. These requirements do not mark new designs or routes as complete.

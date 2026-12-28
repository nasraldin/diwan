# Shell panels: notifications and the side workspace

Follow the [workspace composition contract](../diwan/workspaces.md). Preserve user intent and accessible actions across layouts. Treat the old frame, component coordinates and technology choices as historical evidence.

<details>
<summary>Earlier design and beta reference · retained for traceability only</summary>

**Status:** Proposed — direction stated by the owner on 16 November 2026 and drawn in the design system; not approved as a specification and not implemented. Community scope. Requirement FR-110; it extends FR-35 (in-app notification centre) and gives FR-42's desktop tools a second place to open. Decision [ADR-0021](../adr/0021-side-workspace-and-built-in-browser.md) (proposed). Tasks DIW-900–910, in the [implementation plan](../superpowers/plans/2026-11-16-shell-panels.md).

**Scope diagram:** none of its own. Both panels are regions of the desktop window ([desktop window](desktop-window.md)), drawn by the Electron renderer; the built-in browser and the side workspace's own window are main-process views ([ADR-0021](../adr/0021-side-workspace-and-built-in-browser.md), [containers](../architecture/containers.md)).

**Names.** The product name is not final. By the owner's rule of 16 November 2026 ([ADR-0022](../adr/0022-product-name-in-one-place.md), proposed) code and configuration will use neutral names; this page writes the working name in prose and today's `--ds-*` tokens, which become `--ds-*` (DIW-919).

## Purpose

Two things the owner asked for on 16 November 2026:

1. Every notification Diwan raises (agents, runs, approvals, budgets, limits) in one panel on the end side of the window, opened from the toolbar, where an item opens what it is about and the list can be marked read, archived or cleared.
2. A second working area beside the page, so the owner can keep the page they are on and, next to it, a browser, a terminal, the changes of a run or another tool, or a second view of the workspace itself (Home, Board, Agents, Usage, Settings). It can sit at the side or along the bottom, take the whole page area, or leave the window.

## What exists today

Checked on 16 November 2026 against `main` (17254bb).

| Area | Today | Source |
|---|---|---|
| Notifications panel | Specified and drawn as the *Inbox* tab of the shared end-side panel, 400 wide, tabs *Needs you · Updates · Info*, a ⋯ menu with *mark all read* and *settings*, collapsible to a rail. Not built | [S06](../screens/S06-notifications.md), [08 §7](../08-notifications.md#7-in-app-notification-centre), DIW-301, DIW-302 |
| Assistant panel | Shares the end-side panel with Notifications as tabs. Not built | [10 §2](../10-ux-and-information-architecture.md#2-navigation), [S16](../screens/S16-assistant.md) |
| Terminal | Approved in direction as a panel docked at the **bottom** of any page, with tabs. Only the read-only run transcript is built | [S25](../screens/S25-terminal.md), [terminal](terminal.md) (FR-107), DIW-860–871 |
| Changes and review | Diff review is part of the desktop product (FR-42) and of the run and change request screens | [S04](../screens/S04-run.md), FR-22 |
| Files, editor, database | Specified as their own surfaces | [documents and artifacts](documents-and-artifacts.md) (FR-71, FR-87), [Database Studio](intelligence-and-databases.md#2-database-studio) (FR-67) |
| A browser for the owner | Does not exist. FR-83 is the browser **agents** drive, with scoped sessions and evidence | [quality and environments](quality-and-environments.md#browser-automation-tools) |
| Toolbar | Search, *Pause all*, *Ask Diwan*; no notifications button, no side workspace button | [desktop window](desktop-window.md#toolbar-controls) |
| Archive, clear | No notification has an archived or cleared state in the contracts | [04 › Notification](../04-domain-model.md#notification), `packages/contracts/src/events/notification-events.ts` |

So this page adds: two toolbar buttons, a resize rule shared by both panels, three notification actions, and the side workspace. It does not redefine the tools the side workspace shows.

## Toolbar buttons

Three round buttons use one library part, *Toolbar Icon Button*: 36 × 36, icon 16, the same glass surface as the other toolbar controls ([desktop window](desktop-window.md#toolbar-controls)).

| Button | Where | Does | Shows it is on |
|---|---|---|---|
| **Sidebar** | Top of the sidebar, on its inner side; under the window controls in the collapsed rail | Expands or collapses the sidebar | Stays in the default look in both modes |
| **Notifications** (bell) | Toolbar, after *Ask Diwan* | Opens or closes the notifications panel | *Active* look while the panel is open; a count badge with the *Needs you* count, as [S06](../screens/S06-notifications.md) already limits the saffron count to *Needs you* |
| **Side workspace** | Toolbar, last | Opens or closes the side workspace. It is the only close control: the tab strip has none | *Active* look while it is open in any layout |

- The Sidebar and Side workspace buttons use the same glyph, mirrored: the filled column of the glyph is on the side of the panel it controls. Both flip in Arabic.
- Each is a button with a name for screen readers and a tooltip that includes its shortcut. The pressed state is exposed (`aria-pressed`), and the bell's name includes the count.
- These buttons are icon only in both *Toolbar labels* displays.

## Panel area and resizing

One panel shows at a time on the end side of the window (the left in Arabic), 8 from the window edge like the sidebar, with the 16 gutter between it and the page.

| | Default | Minimum | Maximum |
|---|---|---|---|
| Notifications | 400 | 400 | 560 |
| Side workspace, at the side | 560 | 400 | whatever leaves the page 480 wide |
| Side workspace, along the bottom (its height) | 320 | 200 | whatever leaves the page 240 high |

The widths were confirmed by the owner on 16 November 2026. The bottom heights are proposed and not yet confirmed (DIW-900).

- **Resize handle.** The 16 gutter between the page and the panel is the handle (library part *Panel Resize Handle*): invisible at rest, a grip on hover, accent while dragging; the pointer is the column-resize cursor. Along the bottom the same part lies flat in the gap above the panel, with the row-resize cursor.
- **Keyboard.** The handle is a focusable separator with its value, minimum and maximum exposed. Arrow keys change the size by 16 (left and right at the side, up and down along the bottom), Home and End go to the minimum and maximum, Enter or a double-click returns to the default.
- **Remembered.** Each panel remembers its width, and whether it was open, on this device ([settings](settings.md#where-each-setting-is-stored-and-enforced)). Nothing about panels reaches the server.
- **The page always fills what is left.** Under 880 wide its toolbar shows the icon-only controls whatever *Toolbar labels* says, and returns to the owner's choice above 880.
- **Content reflows and never scales.** Lists and tiles fill the width; the New tab block stops at 456 and centres; code lines never wrap; tabs shrink and then scroll.
- **When the window is too narrow** to keep the page at 480 with the panel at its minimum, the sidebar collapses first ([12 §5.1](../12-design-system-and-brand.md#51-sidebar-modes-and-page-layout-desktop)); if that is not enough the panel covers the page, with the page inert behind it. *(Proposed; not drawn — DIW-910.)*
- Opening one panel closes the other. *(Proposed: the design draws one at a time and never both.)*

## Notifications panel

The panel of [S06](../screens/S06-notifications.md) and [08 §7](../08-notifications.md#7-in-app-notification-centre), with these changes. Everything those pages say that is not listed here stays: threads, keyboard actions, delivery details, quiet hours, offline, the *Inbox* and *Assistant* tabs.

| Part | S06 today | Proposed |
|---|---|---|
| Opening | A panel that collapses to an icon rail | The bell in the toolbar opens and closes it. The rail goes |
| Width | 400, fixed | 400 to 560, resizable |
| Filters | *Needs you · Updates · Info* | *All* first, then the same three. *All* is the default |
| Grouping | By thread | By thread, under *Today* and *Earlier* headings |
| ⋯ menu | Mark all read, settings | *Mark all as read*, *Archive all*, *Notification settings*, then *Clear all* set apart as the destructive item |
| Empty | "Nothing needs you" per tab | In *All*: "You’re all caught up" with a line of help and *Notification settings* |

### Opening an item

Selecting an item opens what it is about in the page, and the panel stays open: an approval opens its approval ([S05](../screens/S05-approval.md)), a question opens the run at the question, a run or budget event opens the run or the usage page, a change request opens its review. The item becomes read. Its inline actions (*Approve*, *Deny*, *Answer*, *Open*, *Raise budget*, *Switch provider*) work without leaving the panel, as S06 says.

### Mark read, archive, clear

| Action | Does | Never touches |
|---|---|---|
| **Mark all as read** | Marks every item in the current filter read. Also offered as *Mark all read* beside the *Today* heading | — |
| **Archive all** | Moves every **read** item out of the inbox. Archived items stay in the delivery log and the activity record, and can be found there | Unread items; anything waiting for an answer |
| **Clear all** | Empties the inbox of everything that is not waiting for an answer, read or not, after a confirmation that says how many items | Anything waiting for an answer |

- **An approval or a question that is still waiting cannot be archived or cleared.** It leaves the inbox only when it is answered, expires or is withdrawn. Clearing a list must never make a request for the owner's authority disappear.
- Nothing is deleted. Archive and clear change where an item shows; the notification, its delivery log (FR-37) and the audit record stay.
- Read, archived and cleared state synchronise to every device, as read state does today ([08](../08-notifications.md)).
- These are new states on the notification and new API operations: DIW-903.

## Side workspace

A panel with tabs. Each tab shows one tool; the owner can open several and switch between them while the page beside it stays as it was.

### Tab strip

- Tabs, each with its tool's icon, a name and a close button; 28 high. The selected tab has the raised surface. Then *New tab* (+).
- At the far end: **Dock position**, **Expand**, **Open in window**. In Arabic the strip mirrors. There is no close button here: the toolbar's Side workspace button closes the panel, and each tab closes itself.
- Tabs are a tab list for assistive technology. The arrow keys move between tabs in the reading direction. Home and End select the first and last tabs. Closing a tab moves focus to its neighbour.
- Closing and reopening the docked panel in the same window keeps its tabs and their selection.
- Open tabs are kept per project on this device and restored when the project is opened again. A tab whose subject no longer exists (a finished run's workspace that was removed) says so and offers to close.

### New tab

What a new tab shows:

- A field: **Search files or enter a URL**. A file name opens the file; an address opens the browser.
- **Workspace**: the workspace's own views as tiles: Home, Board, Agents, Usage, Settings. Inside a project these would be the project's sections ([project navigation](project-navigation.md#behaviour), proposed).
- **Tools**, as tiles in rows of four.
- **Recent**: the last things opened in a side workspace tab in this project, each with the tool that opens it.

### Tools

The side workspace hosts tools; it does not implement them. Each tool is the same component, with the same permissions and policy checks, as where its own specification puts it ([ADR-0021](../adr/0021-side-workspace-and-built-in-browser.md)). A tool appears as a tile only when it exists.

| Tool | Shows | Defined by | Drawn |
|---|---|---|---|
| Home, Board, Agents, Usage, Settings | A second view of the workspace, scoped as the page is, so the owner can keep the board beside a run, or usage beside agents | [10 §2](../10-ux-and-information-architecture.md#2-navigation), S01, S02, S07, S08, S09 | Tiles only |
| Browser | A web page, with back, forward, reload and the address | [Built-in browser](#built-in-browser) below | Yes |
| Terminal | A terminal session, with its status line and *Take over* in a run's workspace | [terminal](terminal.md) (FR-107), [S25](../screens/S25-terminal.md) | Yes |
| Changes | The changed files of a run or change request and their diff | FR-22, [S04](../screens/S04-run.md) | Yes |
| Files | The project's files | [documents and artifacts](documents-and-artifacts.md) (FR-87) | Tile only |
| Editor | A file open for editing | [documents and artifacts](documents-and-artifacts.md) (FR-71) | Tile only |
| Database | A connection in Database Studio | [Database Studio](intelligence-and-databases.md#2-database-studio) (FR-67) | Tile only |
| Review | A change request's review | FR-22 | Tile only |
| Runs | The live runs of the project | [S04](../screens/S04-run.md) | Tile only |

Rules that come with hosting:

- The terminal's frame stays left to right in Arabic inside a mirrored panel, and code in *Changes* is left to right with line numbers on the left ([terminal › Arabic](terminal.md#arabic), [21](../21-languages-and-text.md)).
- Code and terminal lines never wrap; they scroll sideways.
- A tool refused by policy shows its own refusal state inside the tab.

### Layouts

| Layout | What it is | Buttons in the tab strip |
|---|---|---|
| **Docked at the side** (default) | Beside the page, resizable in width as above | Dock position (moves it to the bottom) · Expand · Open in window |
| **Docked along the bottom** | Under the page, across the full width of the page area from the sidebar to the window edge; resizable in height. The sidebar keeps its full height | Dock position (moves it to the side) · Expand · Open in window |
| **Full view** | Fills the page area. The sidebar and the shell toolbar stay, so search, *Pause all*, *Ask Diwan* and notifications remain reachable | Dock position · Collapse (returns to where it was docked, at the remembered size) · Open in window |
| **Own window** | A second window of the app, outside the shell: the window controls and the project breadcrumb in a title row, then the tab strip and the tool. Opens at 960 × 720 | Dock back only (returns the tabs to the main window, where they were docked). The window controls close it |

- One side workspace per project. Opening its own window moves the tabs; it does not copy them.
- The own window follows the theme, language, direction and backdrop of the main window, keeps the 960 × 640 minimum, and remembers its size and position on this device.
- Closing the main window closes the side workspace window. Closing the side workspace window closes its tabs after the same confirmation a tab with a running program gives.
- Sign-out, idle lock (FR-49) and policy apply to it exactly as to the main window: when the app locks, both windows lock.

### Built-in browser

A browser for the owner, to look at what is being built (a local development server, a preview, documentation) next to the work.

- **Separate from agents.** It is not the browser agents drive (FR-83) and shares no session, cookies or storage with it. Showing an agent's browser session to the owner, read-only, is open (below).
- **Separate from the app.** The page runs in its own sandboxed view with no access to Diwan's interfaces, in a session of its own per project ([ADR-0021](../adr/0021-side-workspace-and-built-in-browser.md), [Security](#security)).
- **Chrome.** Back, forward, reload or stop, the address field, open in the system browser. The address field always shows the real address of the page, left to right in every language, and a lock or a warning for the connection.
- **States** *(specified here, not all drawn — DIW-910)*: loading; failed to load, with the reason and *Try again*; a certificate problem, with no way to continue past it in the first version; a download, a new window or a permission request refused, each with one line saying so; a page that crashed, with *Reload*.

## Keyboard

Proposed; DIW-900 confirms them against [S10](../screens/S10-command-palette.md) and the shortcut map before any is built. Shown for macOS; Ctrl replaces ⌘ elsewhere.

| Action | Shortcut |
|---|---|
| Notifications panel | ⌘⇧N |
| Side workspace | ⌘⇧B |
| Full view | ⌘⇧F while the side workspace has focus |
| New tab, close tab, next and previous tab | ⌘T, ⌘W, ⌃Tab, ⌃⇧Tab while the side workspace has focus |
| Close the open panel | Esc when nothing inside it uses Esc |

Every action is also in the command palette.

## Stored where

| What | Where | Why |
|---|---|---|
| Which panel is open, each panel's width, the side workspace's dock position, height and layout, the own window's size and position | This device (`preferences.json`) | Layout is personal to a device, as theme and sidebar mode are |
| Open tabs and *Recent*, per project | This device | They name local files and addresses |
| The browser's cookies, storage and history | This device, in the browser's own session folder per project; removed with the project or by *Clear browsing data* | Never sent to the server, never in a support bundle |
| Read, archived and cleared state of a notification | The server, synchronised | Already true for read state |

## Proposed strings

Not in the [glossary](../glossary.md) or the catalogs yet: each enters the glossary in the same commit as its catalog keys, after the check in [19 §6](../19-voice-and-copy.md). These are the strings drawn in the design. Tooltips and the confirmation text are not drawn and are written with their task.

| Where | English | Arabic |
|---|---|---|
| Panel tabs | Inbox · Assistant | الوارد · المساعد |
| Filters | All · Needs you · Updates · Info | الكل · بانتظارك · التحديثات · معلومات |
| Headings | Today · Earlier | اليوم · سابقًا |
| Heading action | Mark all read | تعليم الكل كمقروء |
| Menu | Mark all as read · Archive all · Notification settings · Clear all | تعليم الكل كمقروء · أرشفة الكل · إعدادات الإشعارات · مسح الكل |
| Empty | You’re all caught up | لا جديد حاليًا |
| Empty, help | New notifications from your agents, runs and approvals appear here. | تظهر هنا الإشعارات الجديدة من وكلائك وتشغيلاتك وطلبات الموافقة. |
| New tab | New tab | تبويب جديد |
| New tab field | Search files or enter a URL | ابحث في الملفات أو أدخل رابطًا |
| Sections | Workspace · Tools · Recent | مساحة العمل · الأدوات · الأخيرة |
| Workspace views | Home · Board · Agents · Usage · Settings | الرئيسية · اللوحة · الوكلاء · الاستهلاك · الإعدادات |
| Tools | Browser · Terminal · Changes · Files · Editor · Database · Review · Runs | المتصفّح · الطرفية · التغييرات · الملفات · المحرّر · قاعدة البيانات · المراجعة · التشغيلات |

*Mark all read* and *Mark all as read* are both drawn; one wording is chosen with the catalog keys (DIW-904).

## Accessibility

- Each panel is a labelled region. Opening it moves focus into it; closing it returns focus to the button that opened it.
- The notifications list keeps S06's keyboard actions. New items are announced politely; a *Needs you* item is announced assertively once.
- The resize handle, the tab list and the toolbar buttons are described above. Nothing is reachable by pointer only: resize, expand, open in window and dock back each have a key or a command.
- Focus is visible on every control at the contrast the design system guarantees, over every backdrop.
- Reduce motion: panels appear and resize without animation.

## Security

- **The built-in browser shows untrusted content.** Its rules are in [ADR-0021](../adr/0021-side-workspace-and-built-in-browser.md): a sandboxed view with no Node integration and no preload from the app, its own session per project, navigation limited to `http` and `https`, no access to local files, permission requests denied by default, downloads and pop-up windows refused in the first version, and nothing it loads can reach the app's API or its tokens.
- **The address is never trusted from the page.** The address field shows what the main process reports for the view. A page cannot draw over the app's chrome or over an approval: approvals are never shown inside the side workspace's web view, and the view is hidden while an approval modal is open.
- **Local addresses.** `localhost` and private addresses are allowed, since the purpose is to look at a development server. The embedded control plane's own ports are refused by address and port, so a page cannot be pointed at Diwan's own API from inside Diwan ([14](../14-security-and-privacy.md)).
- **Archive and clear cannot hide a pending request**, as above. The server enforces it, not the panel.
- **Hosted tools keep their own checks.** Opening a terminal in a tab runs the same `terminal.open` policy action as opening it anywhere (DIW-864); a file opens through the same access check (FR-87).
- **The own window** is a window of the same app with the same content security policy and the same lock; it is given no more than the main window has.

## Design source

Figma *Diwan — Design System* (`JxR18l6GTSHFpcfXbFd2I2`), unpublished. Parts and node ids are in [20](../20-component-coverage.md#shell-panel-parts-16-november-2026).

- Page **App Shell**, sections *Shell panels · Light* `614:7129` and *Shell panels · Dark* `620:11852`: Toolbar Icon Button, Workspace Tab, Tool Tile, the notifications ⋯ menu, Notifications Panel, Side Workspace, Panel Resize Handle and the sizing rule.
- Page **App Shell**, section *Desktop window* `563:2919`: 60 example windows for this page, each in English and Arabic, light and dark — notifications open, all caught up and wide; the side workspace on New tab, Browser, Terminal and Changes, with the sidebar collapsed, narrow, wide, along the bottom, in full view and in its own window; and full screen with each panel.
- Page **Foundations · Icons**: Expand, Collapse, New Window and Panel Bottom.

## Acceptance evidence

What a delivery must show; each task in the [plan](../superpowers/plans/2026-11-16-shell-panels.md) names its own.

- End-to-end screenshots in English and Arabic, light and dark, of each panel open, at its minimum, default and maximum width, with the sidebar expanded and collapsed.
- Resizing by pointer and by keyboard; the width survives a restart; no request to the server carries a width, a tab or an address.
- The page's toolbar switches to icon-only under 880 and back.
- Mark all as read, archive all and clear all, each with a waiting approval in the list that stays; the same result on a second device.
- An item opens its subject in the page and becomes read.
- The side workspace at the side, along the bottom, in full view and in its own window, moving between them without losing a tab or a terminal session; the bottom height resized by pointer and keyboard and kept after a restart.
- A terminal tab passes the terminal's own tests; a refused `terminal.open` shows the refusal in the tab.
- The browser: a page cannot reach the app's API, read a local file, open a window, start a download or get a permission; the address shown is the real one after a redirect; the control plane's ports are refused.
- Screen reader names for the three toolbar buttons, the handle and the tabs; focus returns to the opener on close.

## Decisions

Stated by the owner on 16 November 2026:

1. The toolbar gets a notifications button and a side workspace button.
2. Notifications open in a panel on the end side with everything the app raises; an item opens its details; the list can be marked read, archived and cleared.
3. The side workspace splits the window body: the page on one side, the built-in browser and the other tools on the end side, with most tools included.
4. The sidebar's show and hide control uses the same button as the side workspace.
5. Both panels are resizable, and the content of the page and the panel reflows.
6. The widths in [Panel area and resizing](#panel-area-and-resizing).
7. The side workspace can take the full shell view and can open as a window outside the shell.
8. It can also dock along the bottom, full width in the shell.
9. The workspace's own views (Home, Board, Agents, Usage, Settings) can be opened in it.

## Open

Settled by DIW-900 before any code.

- **Where the terminal lives.** [S25](../screens/S25-terminal.md) (approved in direction, 11 November) docks the terminal at the bottom of the page; the side workspace has a Terminal tab and can itself dock along the bottom. Proposed: they are one thing — S25's panel is the side workspace docked along the bottom with a Terminal tab, so there is one set of tabs and one resize rule. Until the owner confirms, this page assumes neither replaces the other.
- **The bottom heights** (320, 200, page keeps 240) are proposed.
- **Settings as a tab.** Settings is approved as a modal ([settings](settings.md), FR-93). A Settings tile is drawn; whether it opens Settings in a tab or opens the modal is not decided.
- **A view open twice.** With Board in the page and Board in a tab, both must show the same live state; whether the same view may be open in both at once is not decided.
- **Which tools ship first.** Browser, Terminal and Changes are drawn. The five workspace views, Files, Editor, Database, Review and Runs are tiles only and depend on features that are planned, not built.
- **What archive and clear mean** is proposed above, including that *Archive all* takes read items only. The owner asked for the three actions; the exact meaning is not yet confirmed.
- **An agent's browser in the built-in browser**, read-only, so the owner can watch what an agent's browser session (FR-83) shows.
- **One panel or two.** The design shows notifications and the side workspace one at a time.
- **The notifications header** still shows an open-externally button from the earlier S06 design. Whether notifications can also open in a window is not asked for.
- **The Assistant tab** shares the panel ([S16](../screens/S16-assistant.md)); whether it also resizes to 560 follows from this page but is not drawn.

## Out of scope

The web client, iPhone, iPad and Android; more than one side workspace; splitting the side workspace into several panes; browser extensions, profiles, bookmarks, sync and password saving; a browser for agents (FR-83); changing how notifications are routed or delivered ([08](../08-notifications.md)).

</details>

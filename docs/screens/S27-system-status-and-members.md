# S27 · System status, first run with the service, and members · حالة النظام والأعضاء

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: proposed, planned.** Requirements FR-113 ([node service](../platform/node-service.md)) and FR-118 ([desktop shell](../platform/desktop-shell.md)); members follow [collaboration and authority](../platform/collaboration-and-authority.md) and [ADR-0018](../adr/0018-node-authority-and-isolated-execution.md). Not built. Design is task DIW-995; code is DIW-1007 and DIW-1008.

**Purpose:** the small surfaces that a headless system needs so that a person always knows whether it is running, can start and stop it, and can let other people in.

In the interface the node is called **the system** (النظام). *Node* (عقدة) is used only where several installations are told apart.

## Tray menu (desktop)

- A status line: *Running*, with the number of agents working; or *Stopped*.
- Open the app · Pause all · Processes · Stop the system (or Start the system) · Quit the Notch, when it is on.
- *Stop the system* asks first when work is in progress and says runs pause at checkpoints.

## Settings › System

- Where the system runs: this machine, or the address of another.
- Start at login: on or off.
- Version, the update channel, and *Check for updates*; an update that is ready says what it does to running work.
- The Notch: on or off, and start at login.
- Remove: stop and unregister the service, with a choice to keep or delete data.

## When the window closes while work continues

- The first time: a notice that the system keeps working in the background, where to see it (the tray and the Notch) and where to stop it. It has *Do not show again*.
- Later: nothing is shown.

## The system is stopped or cannot be reached

- A full page in the shell, not an error: what happened, *Start the system*, and *Open Processes*.
- Reaching another machine's system and failing: the address, the reason, *Try again* and *Use this machine*.
- While the system starts: each service with its state, as first run shows it.

## First run with the service

The four counted stages stay four ([S12](S12-onboarding.md)): where it runs; owner and sign-in; about you; first workspace.

- *Where it runs* offers *This machine* or *A system I already have*.
- *This machine* asks before it registers the service, says it starts at login and how to change that, then shows each service starting.
- Sizes are proposed from the hardware in one line with *Change*, which opens the presets of [S26](S26-system.md#resources).

## Members

**Where:** *Members* is a page of the app level ([S28](S28-app-level.md)), beside System and Settings.

- The list: person, role, sign-in methods, devices, last seen, and a menu.
- *Invite*: an address or a link, a role, and which workspaces or projects.
- A member's detail: role, access, devices with *Sign out this device*, and *Remove*.
- Roles are those of [collaboration and authority](../platform/collaboration-and-authority.md); the first account stays the Owner.

**Sign-in with several users:** the sign-in page asks who is signing in before the passkey or password step, and shows the system's name and address so a person knows where he is signing in.

**States:** invitation sent, expired, accepted; a removed member; the last Owner cannot be removed; a member with no sign-in method left.

## Text

| English | Arabic |
|---|---|
| The system is running | النظام يعمل |
| The system is stopped | النظام متوقف |
| Start the system | تشغيل النظام |
| Stop the system | إيقاف النظام |
| The system keeps working in the background. | يواصل النظام العمل في الخلفية. |
| Where it runs | أين يعمل |
| This machine | هذا الجهاز |
| A system I already have | نظام موجود لديّ |
| Starts when you sign in to this machine | يبدأ عند تسجيل دخولك إلى هذا الجهاز |
| Members | الأعضاء |
| Invite | دعوة |
| Sign out this device | تسجيل الخروج من هذا الجهاز |

Final strings are checked against [19 §6](../19-voice-and-copy.md) when the screens are drawn; the owner reviews the Arabic.

## Rules

- No product name is typed; the brand name comes from its variable ([ADR-0022](../adr/0022-product-name-in-one-place.md)).
- Addresses, versions and device names are identifiers and are not translated.
- In Arabic every surface mirrors.

## Web

The tray menu does not exist; its status line and *Pause all* are in the Web Shell toolbar. Starting and stopping the system is not offered from the web client of the same system that serves it.

## iOS

Not designed; follows with the iOS app.

## Design

**Desktop: drawn (2026-11-21, DIW-995).** File *Desktop App*, page `12 · System status & members (S27)` (`839:71`), section `839:72`. Four frames a row: **EN·Light · EN·Dark · AR·Light · AR·Dark**.

| Row | What it shows | Frames |
|---|---|---|
| Tray menu | Running and stopped, side by side (the library's Tray Menu) | `839:244` `839:406` `839:524` `839:686` |
| Settings › System | Where it runs, start at login, version and updates, the Notch, stop and remove | `840:5975` `840:6607` `840:7058` `840:7552` |
| Window closed | The notice, shown the first time only | `839:3323` `839:4072` `839:4792` `839:5540` |
| System stopped | A page with *Start the system* and *Open Processes* | `839:6261` `839:6516` `839:6769` `839:7024` |
| System unreachable | Another machine's system: the address, *Try again*, *Use this machine* | `839:7278` `839:7532` `839:7786` `839:8040` |
| System starting | Each service with its state | `839:8295` `839:8582` `839:8866` `839:9153` |
| First run · where it runs | *This machine* or *A system I already have* | `840:8004` `840:8220` `840:8370` `840:8586` |
| First run · register the service | The question before the service is registered, with the proposed sizes | `841:6413` `841:6628` `841:6839` `841:7054` |
| First run · services starting | Each service starting | `841:7266` `841:7506` `841:7746` `841:7986` |
| Members | The list, with an invitation sent and one expired | `842:8175` `842:8947` `842:9531` `842:10165` |
| Members · invite | Address, role, access, or a link | `842:10750` `842:11414` `842:12067` `842:12730` |
| Members · a member | Role and access, sign-in methods, devices, sign out and remove | `842:13384` `842:13823` `842:14253` `842:14692` |
| Sign in with several users | Asks who is signing in, and names the system and its address | `841:8227` `841:8338` `841:8418` `841:8529` |
| Stop the system · confirm | Asked while work is in progress: runs pause at checkpoints | `857:50833` `857:51016` `857:51198` `857:51380` |
| Remove the service | Keep or delete the data | `857:51562` `857:51774` `857:51986` `857:52197` |
| Install an update | What it does to running work | `857:52409` `857:52614` `857:52819` `857:53023` |
| Members · states | An accepted invitation, a removed member, no sign-in method left | `857:53228` `857:53566` `857:53904` `857:54241` |
| Members · last Owner | Cannot be removed | `857:54579` `857:54786` `857:54993` `857:55199` |

- The first-run and sign-in frames are copies of the S12 frames with their content changed, so they keep that screen's layout.
- Settings › System and Members are drawn at the app level, with the App-level Sidebar ([S28](S28-app-level.md)). The Settings navigation in the Settings › System frames has one new entry, *System*; the Settings sections at Global scope still need their own navigation.
- The roles are Owner, Admin, Member and Viewer ([ADR-0032](../adr/0032-member-roles.md), accepted 22 November 2026).

**Library change published:** the Tray Menu gained a *State* property (Running, Stopped), the system status line, *Processes* and *Stop the system* or *Start the system*.

**Open, still part of DIW-995**

- Every state this page lists is drawn (18 rows, 72 frames).
- **Web: Members drawn (2026-11-21).** File *Web*, page `10 · Members (S27)` (`394:18511`), sections 1440 `394:18512`, 1024 `394:18519`, 768 `394:18526`, 390 `394:18533`; eight rows each (list, invite, a member, member states, the last Owner, Settings › System, the unreachable system, sign-in with several users), 128 frames.
  - On the web, Settings › System shows where the page is served from, the address, the version and the update channel, and says that starting, stopping and removing are done on the machine that runs the system. It has the Settings navigation: a list beside the content at 1440 and 1024, and a section select at 768 and 390. The other Settings sections are not drawn on the web; that is the Web Settings page, a task of its own.
  - The sign-in frames are copies of the S12 web sign-in with the password step removed.

## Desktop UI on this branch

The live startup screen shows reported service states and progress. System Status previews show the stopped, unreachable and starting states, the background notice over Processes, and the System settings confirmations. The tray preview renders the running and stopped menus in the app. Members previews use the installation table, a centred invitation dialog, a full member detail page, and the last-Owner guard. Member sign-in uses the first-run brand layout. All service and member actions use local preview state.

# S27 · System status, first run with the service, and members · حالة النظام والأعضاء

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

**Where:** Settings › Members.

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

Not drawn yet (DIW-995).

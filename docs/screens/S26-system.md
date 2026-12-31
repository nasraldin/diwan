# S26 · System · النظام

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: proposed, planned.** Requirements FR-114 to FR-117 ([modules](../platform/modules.md), [Processes](../platform/system-processes.md), [Resources](../platform/system-resources.md), [Licences](../platform/system-licences.md)). Not built. Design is task DIW-995; see *Design* at the end for what is drawn.

**Purpose:** show the user everything the platform runs on his machine and let him control, size and license it, and manage what is installed.

**Where:** *System* is a page of the **app level**, not of a workspace ([S28](S28-app-level.md); decided by the owner on 21 November 2026). It has four parts, shown as tabs at the top of the page: **Processes · Resources · Licences · Modules**. The command line has the same four groups.

## Processes

**Layout**

- A summary row: whether the system is running, how many agents are working, and total processor and memory use against the limits.
- The list, grouped: Core services · Runners · Work · Modules · On this machine. Each group can be collapsed and shows its count.
- A row: icon, name, what it belongs to (project, task and run, each a link), state, processor, memory, uptime, and a menu.
- A detail panel on the end side for the selected row: the last hour of processor and memory, the limit that applies, the command that started it, and its actions.

**Actions:** Stop · Force stop · Restart · Enable or disable · Start at login · Pause all (the toolbar's own control) · Clean up leftovers.

**States**

- Each row state: starting, running, unhealthy, stopping, stopped, disabled.
- Stopping an agent: a confirmation that says the run pauses at a checkpoint and can resume.
- Disabling a core service: a confirmation that lists what stops working.
- Force stop: a confirmation that says what may be lost.
- Leftovers found after a crash: a banner with *Clean up*.
- The system is stopped: the page says so and offers *Start*; the list shows what the records on disk hold.
- A member without the grant sees the list read-only.
- Empty group: one line, no illustration.

## Resources

**Layout**

- The machine: memory, processor cores, free disk, GPU if present.
- A total bar per kind: what the platform may use against what the machine has, with the headroom marked.
- Presets: Lighter · Balanced · More capable.
- The list of components: name, current use with a bar that shows the share of its limit, the limit as a number field, its minimum, and whether a change needs a restart. The library has no slider part, and a typed number is exact, so the limit is a field.
- Concurrency: how many agents, environments and builds run at once.
- A note that states how limits are enforced on this machine.

**States**

- A value below the minimum: refused, with the minimum shown beside the field.
- A total above the hardware: a warning the user can confirm.
- A change that needs a restart: *Restart now* or *At next start*.
- The hardware changed since the sizes were set: a banner offering a new proposal.
- Over its limit right now: the row says what the component did (refused new work, slowed down, restarted).

## Licences

**Layout**

- One card per component that has a licence slot: its icon and name, the edition in use, the licence state, the date it ends, and what the licence unlocks.
- *Add licence* on a card without one; *Replace* and *Remove* on a card with one.
- The platform's own edition is the first card: Community, or the Enterprise licence line when one is installed.

**Add licence (a dialog):** choose the form (key, file or code), paste or pick it, see what it covers and when it ends, then *Apply*.

**States**

- Valid · Ending soon · Expired · Invalid, each with its date and one line on what happens next.
- An online check is needed: the address is named and the user is asked first.
- The component's data cannot be read by its open edition: said before *Apply*, with what will happen at expiry.
- No component has a licence slot: the page says there is nothing to license.

## Modules

**Layout**

- Installed: one row per module with its kind (tool, provider, service, agent content), version, source, state and a switch.
- A module's detail: what it runs, its permissions, what it adds (project section, commands, tools for agents), its resource limits and licence, and *Update*, *Disable*, *Remove*.
- Sources: built in, a folder or archive, a Git repository.

**Install review (a full page in the shell, four steps):** Fetch · Review · Approve · Installed.

- Review shows every program the module would run and every permission it asks for, grouped: API methods, project scopes, secrets, network, files.
- Approve chooses the scope (workspace or project) and confirms the permissions.
- An update shows what changed since the installed version.

**States**

- A module that failed its health check: restarting, then stopped with the reason.
- A view that does not support both languages or both modes is marked.
- Lockdown is on: every module that is not built in is stopped, and the page says why.
- A changed file since the pin: refused, with the digest that was expected.

## Text

| English | Arabic |
|---|---|
| System | النظام |
| Processes | العمليات |
| Resources | الموارد |
| Licences | التراخيص |
| Modules | الوحدات |
| Core services | الخدمات الأساسية |
| On this machine | على هذا الجهاز |
| Stop | إيقاف |
| Force stop | إيقاف إجباري |
| Restart | إعادة التشغيل |
| Start at login | التشغيل عند تسجيل الدخول |
| Clean up | تنظيف |
| The run pauses at a checkpoint. You can resume it later. | يتوقف التشغيل عند نقطة حفظ، ويمكنك استئنافه لاحقًا. |
| Lighter · Balanced · More capable | أخف · متوازن · أقوى |
| Needs a restart | يتطلب إعادة التشغيل |
| Add licence | إضافة ترخيص |
| Valid · Ending soon · Expired · Invalid | سارٍ · ينتهي قريبًا · منتهٍ · غير صالح |
| Review before installing | راجِع قبل التثبيت |
| This module asks for | تطلب هذه الوحدة |

Final strings are checked against [19 §6](../19-voice-and-copy.md) when the screens are drawn; the owner reviews the Arabic.

## Rules

- Figures, sizes and dates follow [19 §4](../19-voice-and-copy.md): Western digits in both languages.
- Process names, commands, paths, versions and digests are identifiers: never translated, never reordered, shown left to right inside Arabic text.
- In Arabic the page mirrors: tabs start from the right, the detail panel is on the left, use bars fill from the right.
- Third-party components show their own brand icon beside their name.
- Every screen is a shell instance with its own content; buttons carry an icon with their label.

## Web

The same page inside the Web Shell. At 768 the detail panel becomes a full-width sheet; at 390 a row keeps name, state and menu, and the rest moves to the detail.

## iOS

Not designed. It follows with the iOS app after release 1 ([ADR-0031](../adr/0031-release-1-scope.md)).

## Design

**Desktop: drawn (2026-11-21, DIW-995).** File *Desktop App*, page `11 · System (S26)` (`829:71`), section `829:72`. Every row has four frames, 1440 × 900, in this order: **EN·Light · EN·Dark · AR·Light · AR·Dark**. Each frame is an App Shell instance with page content built from library components.

| Row | What it shows | Frames |
|---|---|---|
| Processes · list | Summary tiles, grouped list with the states running, unhealthy and stopping | `835:8201` `835:9079` `835:9765` `835:10643` |
| Processes · detail | A selected row with its detail panel: last hour, limit, command, start at login, Restart · Stop · Force stop | `835:11330` `835:12032` `835:12712` `835:13414` |
| Processes · stop an agent | The confirmation: the run pauses at a checkpoint | `835:14095` `835:14795` `835:15494` `835:16194` |
| Resources | The machine, presets, component limits, how many run at once, the enforcement note | `835:16894` `835:17539` `835:18184` `835:18829` |
| Resources · states | A value below the minimum refused, a change that needs a restart, a component over its limit | `835:19475` `835:20096` `835:20716` `835:21337` |
| Licences | Six cards: no licence needed, no licence, valid, ending soon, expired, invalid | `836:8183` `836:8770` `836:9176` `836:9761` |
| Licences · add | The dialog: key, file or code; what it covers; when it ends; the data warning | `836:10168` `836:10677` `836:11165` `836:11673` |
| Modules | Installed modules with kind, version, source, state and switch | `837:10118` `837:10919` `837:11526` `837:12327` |
| Modules · detail | A module that failed its health check: what it runs, permissions, what it adds, limits and licence | `837:12935` `837:13551` `837:14147` `837:14763` |
| Modules · install review | Step 2 of 4: programs and permissions, grouped | `837:15360` `837:15766` `837:16168` `837:16574` |
| Processes · force stop | The confirmation says what may be lost | `856:23094` `856:23308` `856:23521` `856:23734` |
| Processes · disable a core service | The confirmation lists what stops working | `856:23947` `856:24160` `856:24373` `856:24585` |
| Processes · leftovers | The banner after a crash, with *Clean up* | `856:24798` `856:25006` `856:25213` `856:25420` |
| Processes · read-only | A member without the grant | `856:25627` `856:26055` `856:26481` `856:26908` |
| Processes · empty group | One line, no illustration | `855:15442` `855:15853` `855:16264` `855:16674` |
| Resources · above the hardware | The warning the user can confirm | `855:17085` `855:17352` `855:17618` `855:17884` |
| Resources · hardware changed | The banner that offers a new proposal | `855:18150` `855:18416` `855:18680` `855:18945` |
| Licences · online check | Asks first and names the address | `855:19209` `855:19373` `855:19537` `855:19700` |
| Licences · nothing to license | The empty page | `855:19864` `855:20028` `855:20191` `855:20354` |
| Modules · Lockdown | Every module that is not built in is stopped | `855:20517` `855:20951` `855:21383` `855:21816` |
| Modules · marked view | A view that lacks a language or a mode | `855:22248` `855:22668` `855:23087` `855:23506` |
| Modules · install refused | A file changed since the pin | `857:34000` `857:34327` `857:34646` `857:34972` |
| Modules · install: fetch | Step 1 of 4 | `857:35291` `857:35599` `857:35907` `857:36214` |
| Modules · install: approve | Step 3 of 4: where it is installed and what is approved | `857:36522` `857:36861` `857:37199` `857:37537` |
| Modules · install: installed | Step 4 of 4 | `857:37875` `857:38190` `857:38505` `857:38819` |
| Modules · update review | What changed since the installed version | `857:39134` `857:39457` `857:39780` `857:40102` |

**How the frames are built**

- Tabs are the library's Tab; lists are Group Card with Table Header Row and Table Row Generic; states are Status Badge; limits are Inline Field beside Progress; dialogs are Dialog and Modal Shell over the library's scrim.
- The detail panel, the licence card, the labelled use bar and the permission line are library components: *Detail Panel* and *Permission Line* on the page *Product Patterns*, *Licence Card* and *Labelled Meter* on *Usage & Settings*. Each has LTR and RTL variants and a text property for each language.
- Figures with units inside Arabic text are wrapped in directional isolates so that `12 GB` keeps its order.

**Library changes published for these screens** (*Design System*, 2026-11-21): Status Badge gained Starting, Unhealthy, Stopping and Stopped; the Sidebar gained the App level, where *System* sits ([S28](S28-app-level.md)).

**Open, still part of DIW-995**

- The App Shell is published and current; each frame sets its nested Sidebar to `Level=App`.
- Every state this page lists is drawn (26 rows, 104 frames). The state rows are copies of the base rows with the state added.
- **Web: drawn (2026-11-21).** File *Web*, page `08 · System (S26)` (`390:6092`), one section for each breakpoint: 1440 `390:6093`, 1024 `390:6100`, 768 `390:6107`, 390 `390:6114`. Each section has 26 rows of four frames (EN·Light · EN·Dark · AR·Light · AR·Dark), 416 frames in all, in the same order in every section: Processes, its detail, stop an agent; Resources and its restart state; Licences and the add dialog; Modules, a module's detail and the install review; then force stop, disable a core service, leftovers, read-only, limits above the hardware, hardware changed, the online check, nothing to license, Lockdown and a marked view; then the empty group, the refused install, and the install steps fetch, approve and installed with the update review.
  - Tiles go from four across to two by two below 1024. Tables drop columns as the page narrows; at 390 a row keeps name, state and, where there is room, one control. The detail panel sits beside the list at 1440 and 1024 and is a full-width sheet at 768 and 390. Dialogs take the width of the page at 390.
  - *Stop the system* is not offered on the web ([S27](S27-system-status-and-members.md#web)).
  - Every state this page lists is drawn on the web too.

## Desktop UI on this branch

The desktop System screen shows Processes, Resources, Licences and Modules. Process and machine rows use existing node data. Figures the current node does not report are marked unavailable. **System controls** in the design previews shows inline process and module details alongside the tables, centered confirmations, editable resource limits and hardware warnings, a catalogue of sample licences, and the full-page module install and update review. The preview simulates licence validation and system actions with local example data. The desktop frame audit records all 26 entries at 1440 × 900 and 1000 × 760 in both languages and themes. [Frame audit](../design/desktop-frame-audit.md#11--system-s26)

The update review is available on the Local models example, which supplies the new version and changed permissions.

In the Resources preview, the hardware-change scenario shows a new proposal whenever the sample memory differs from the last proposed configuration, including a change back to the smaller machine.

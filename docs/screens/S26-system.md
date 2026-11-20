# S26 · System · النظام

> **Status: proposed, planned.** Requirements FR-114 to FR-117 ([modules](../platform/modules.md), [Processes](../platform/system-processes.md), [Resources](../platform/system-resources.md), [Licences](../platform/system-licences.md)). Not built. Design is task DIW-995; see *Design* at the end for what is drawn.

**Purpose:** show the user everything the platform runs on his machine and let him control, size and license it, and manage what is installed.

**Where (proposed placement, for the owner to confirm at design review):** *System* is a sixth workspace view in the sidebar, after *Usage* and before *Settings*; today's five are Home, Board, Agents, Usage and Settings. The alternative is a section of Settings, which hides Processes one level deeper. It has four parts, shown as tabs at the top of the page: **Processes · Resources · Licences · Modules**. The command line has the same four groups.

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
- The list of components: name, current use, its limit as a slider with a number field, its minimum, and whether a change needs a restart.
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

**Install review (a full page, four steps):** Fetch · Review · Approve · Installed.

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
- In Arabic the page mirrors: tabs start from the right, the detail panel is on the left, sliders fill from the right.
- Third-party components show their own brand icon beside their name.
- Every screen is a shell instance with its own content; buttons carry an icon with their label.

## Web

The same page inside the Web Shell. At 768 the detail panel becomes a full-width sheet; at 390 a row keeps name, state and menu, and the rest moves to the detail.

## iOS

Not designed. It follows with the iOS app after release 1 ([ADR-0031](../adr/0031-release-1-scope.md)).

## Design

Not drawn yet (DIW-995). When drawn, this section lists the page, the sections and their rows in **EN·Light · EN·Dark · AR·Light · AR·Dark**, for desktop and for web at 1440, 1024, 768 and 390.

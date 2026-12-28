# Settings

Expose the base preset, effective values, overridden and locked fields, running state, resource limits and a preview before changes. See [setup](../diwan/setup.md) and [component lifecycle](../diwan/lifecycle.md).

**[Current contract](../diwan/README.md).** Workspace styles are personal preferences. Identity, approvals and device sharing remain independent of view configuration. Prior implementation choices below apply only where compatible.

**Status:** approved target requirements (owner, 11 November 2026); not implemented beyond what each table marks as built. Community scope. Requirement FR-93. Tasks DIW-776–801 and DIW-814, in the [implementation plan](../superpowers/plans/2026-11-11-settings.md). It changes the layout of [S09](../screens/S09-settings.md) from a page to a modal and adds the sections S09 lacks; the settings model itself ([07 §1–§2](../07-settings-and-policies.md#1-one-settings-model-every-client)) is unchanged.

**Scope diagram:** [where each setting is stored and enforced](#where-each-setting-is-stored-and-enforced) below; the security sections sit on boundary B2 of the [trust boundaries](../architecture/security.md).

## Purpose

One place to shape Diwan: who you are, how you sign in, how it looks, how the Assistant and the agents behave, what they may reach, and what happens to your data. The owner reviewed the settings of several coding and chat products and asked for the same reach, organised for Diwan and not copied from them.

Three facts about Diwan decide the organisation:

1. **It is self-hosted and takes no payment.** There is no plan, billing, quota, marketing or tracking to configure. Where another product has those, Diwan has their self-hosted counterpart (edition and version, what you spend with providers, disk use, what leaves your server) or nothing.
2. **It supervises agents from several providers.** A setting never names one vendor's options; it shows what the owner's accounts report ([composer](composer.md)).
3. **Settings already have scopes and locks.** A value is set globally and may be overridden per workspace, project or agent, and a lock stops a narrower scope from changing it ([07 §2](../07-settings-and-policies.md#2-scopes-inheritance-locks)). Anything that controls what agents may do is a policy rule, not a preference.

## A modal, not a page

Settings opens as a modal over whatever the owner is doing and closes back to it. S09 specified a full page; that layout is superseded.

- **Open** from the account menu, from ⌘, and from any "open settings" link in the app, which lands on the exact setting (deep link).
- **Layout:** a search box and section list on the start side, the section's content on the end side, a close button, Escape to close. On a narrow window the list becomes the first screen and a section pushes in.
- **Search** matches setting names, descriptions and section titles in the app's language, and jumps to the setting with it highlighted.
- **Two groups in the list**, separated and labelled: **You** (this person and this device) and **Workspace** (everything that has a scope). The existing Scope Switcher (Global ▸ Workspace ▸ Project ▸ Agent) appears only in Workspace sections.
- **Saving:** a setting saves when changed and offers Undo, as S09 already decides. A change that needs it asks for a recent sign-in. A locked value is disabled and says where it is locked.
- **Unsaved text** (instructions, a profile name) is kept if the modal closes and is offered back.
- The modal traps focus, restores it on close, and every control works by keyboard.

### Account menu

The owner's name at the bottom of the sidebar opens a menu: Settings (⌘,), Usage, Language, Keyboard shortcuts, Help, Report a problem, About and updates, Lock, Sign out. "Report a problem" opens a pre-filled issue that the owner chooses to send; Diwan sends nothing by itself.

## The sections

**Today** says what already exists: *built* (in the source), *specified* (in a document or Figma, not built) or *new* (first specified here).

### You

| Section | Contains | Today |
|---|---|---|
| **Account** | Photo, name, preferred name (what the Assistant calls you), email, time zone, working hours; edition, version and update channel | Name, email, time zone and working hours are built. Photo, preferred name, changing the email and the edition line are new |
| **Sign-in and security** | Security recommendations; passkeys (list, rename, remove, add); password (change); two-step codes; recovery codes; passkey-only sign-in; devices and sessions; security history | Adding a passkey, two-step codes, recovery codes, devices (list, revoke, "it was me") and the idle lock are built. Changing the password, listing, renaming and removing passkeys, passkey-only sign-in, "sign out everywhere else", recommendations and the history screen are new |
| **Appearance** | Mode (system, light, dark); theme; accent; text size; reading width; density; code font, size and theme; reduce motion; increased contrast; diff markers | Mode and density are specified. Everything else is new |
| **Language** | App language, follow the system; languages and custom text | English and Arabic are built; language packs and custom text are specified ([21](../21-languages-and-text.md), [S17](../screens/S17-languages.md)). "Follow the system" and search in the list are new |
| **Keyboard** | Every shortcut, grouped; change, turn off, reset; send with Enter or with ⌘Enter | A few fixed shortcuts are specified. The list and rebinding are new; the send setting is decided in [composer](composer.md#decisions) |
| **Terminal** | Theme, font, size, ligatures, cursor; shell, start folder, shell integration; Arabic and right-to-left text, hidden direction characters, scrollback; copy and paste rules; reset | New ([terminal](terminal.md#settings)) |
| **Assistant** | Instructions; what it remembers; private conversations; which reasoning levels to offer | Instructions and confirmed preferences are specified ([18](../18-diwan-assistant.md)). Their screens, private conversations and the levels filter are new |
| **Notifications** | Routing, quiet hours, Away mode, channels | Specified ([08](../08-notifications.md), S09) |
| **Notch** | Show or hide; character and colour; what it shows | Specified ([22](../22-diwan-notch.md)) |
| **Preview features** | Features that can be tried before they are finished | New |

### Workspace

| Section | Contains | Today |
|---|---|---|
| **Autonomy and policy** | Presets, the action catalog, policy rules, approvals, **Lockdown** | Specified (S09, [07](../07-settings-and-policies.md)). Lockdown is new |
| **Agents and runs** | Defaults per role, stall timeout; branch prefix; how much detail the Timeline shows; change requests (open automatically, as draft, fix failing checks); review (automatic, when, how far) | Role defaults and the stall timeout are specified. Branch naming is built as a fixed convention. The rest are new settings over behaviour that the policy catalog and the task flow already specify |
| **Accounts** | Provider accounts, their models and limits, budgets | Specified ([06](../06-agents-and-providers.md), [composer](composer.md)); spend is on [Usage](../screens/S08-usage.md) |
| **Machines and keys** | Each machine: its state, its key's fingerprint, when it was added and last connected, remove; add a machine | The data and the remove action are built. The screen is new |
| **Skills and connections** | The registry by kind (skills, rules, tool servers, commands); a default mode by risk and an override per connection; add with review | The registry is specified ([09](../09-skills-and-plugins.md)). Search, the risk default, the per-connection override and the reviewed add are new |
| **Projects** | Repositories, key, WIP limits, budgets, CI, gate labels; work item types; environment secrets and setup files | The first six are specified (S09). Custom work item types, secrets and setup files are new |
| **Privacy and data** | What leaves this server; shared runs; conversations and runs (archive, delete); storage and retention; export everything; erase this installation | Retention defaults and the no-telemetry commitment are specified ([14 §4](../14-security-and-privacy.md#4-privacy)). Every screen here is new |
| **Activity log** | Every setting change and decision, searchable, with revert | Specified (S09 "Audit"). Filters and export are new |

## What is new, section by section

### Account

- **Photo.** Uploaded through the main process, cropped to a circle, stored on the owner's server and bounded (2 MiB, PNG, JPEG or WebP, re-encoded on the server so no metadata or active content survives). Initials remain the fallback.
- **Preferred name.** What the Assistant and greetings use. Optional; the name is used when it is empty.
- **Email.** Changing it needs a recent sign-in, records a security-history entry and raises the same Critical notification as a new device.
- **About.** Edition (Community; an Enterprise licence line only if one is installed), version, build, update channel and the licence. This replaces "plan".

### Sign-in and security

- **Recommendations.** A short list computed on the server from the owner's own state: no passkey yet; two-step sign-in off while password sign-in is on; fewer than three recovery codes left; a device not seen for 90 days; a machine not connected for 90 days. Each links to its fix. When there is nothing, it says so.
- **Passkeys.** List with a name, the date added and the date last used; rename; remove. Removing the last passkey is refused while passkey-only sign-in is on.
- **Password.** Change it with the current password and a recent sign-in; the same strength and breached-password checks as at creation ([14 §3](../14-security-and-privacy.md#3-owner-authentication)); every other session is ended.
- **Passkey-only sign-in.** Turns password sign-in off. Allowed only with at least one passkey and unused recovery codes; turning it back on needs a recovery code or a passkey.
- **Devices and sessions.** Each device: its name, platform and app, first sign-in, last active, the network address it was last seen from, and whether it is *active* or *stale* (no activity for 30 days). A device the owner confirmed with "It was me" is shown as trusted. Sign out one, or **sign out everywhere else**.
- **Security history.** Sign-ins and failures, credential changes, devices and machines added or removed, locks and unlocks, grouped by day, from the events the server already records. Filter by kind, search, export as a file.

### Appearance

The design system guarantees readable contrast in both languages and both modes ([12](../12-design-system-and-brand.md)). Every built-in choice keeps that guarantee; a theme the owner makes is checked against it and told where it falls short.

- **Theme.** Diwan ships a curated set built on the existing tokens: Diwan (default), a high-contrast variant, and colour-vision themes for red–green and blue–yellow difficulty. Each is checked for contrast and for distinct status colours before it ships. Run state, diffs and approvals depend on colour, so the colour-vision themes are part of the first delivery.
- **Your own theme.** The owner can also make one: a theme editor with a live preview of real screens (a conversation, a diff, status badges, a form), starting from any built-in theme. A theme is a small documented file (colours for the editable tokens, for light and for dark, and no code), so it can be exported, shared and imported. The editor shows the contrast of each text and background pair as it is edited and names any pair below the recommended level; such a theme can still be saved, marked as below recommended contrast, because it is the owner's own screen.
- **Accent.** A list of presets, each checked against both modes, and a custom accent chosen in the same editor.
- **What a custom theme cannot change:** the status colours and the keyboard focus ring. They carry meaning across the product and stay as designed, so a run that failed still looks failed.
- **Background** *(proposed 16 November 2026, [desktop window](desktop-window.md#backdrop); desktop only)*. What shows behind the window's content: *Glow* (default), *Waves*, *Plain*, or an image the owner browses for on this machine (PNG, JPEG or WebP; it is copied into the app's data and never leaves the device). One choice is selected; *Browse…* opens the system file picker; a picked image can be replaced or removed.
- **Toolbar labels** *(proposed 16 November 2026, [desktop window](desktop-window.md#toolbar-controls))*: *Icon and text* (default) or *Icon only*. In *Icon only* the label is the tooltip and the accessible name.
- **Text size** and **reading width** for conversations and the Timeline; **density** as specified.
- **Fonts.** An English and an Arabic interface font, and a code font, each from the bundled list in [12 §3](../12-design-system-and-brand.md#3-typography) (defaults Readex Pro and IBM Plex Mono). The terminal font is in the Terminal section.
- **Code.** Size, and a syntax theme chosen separately for light and for dark, with a live preview that includes a diff.
- **Reduce motion:** follow the system, on, or off. **Increased contrast:** follow the system, on, or off.
- **Diff markers:** colour, or `+` and `−` signs as well as colour.
- These are **per device**: they are stored on the device, not on the server, as S09 already says of theme and language.

### Keyboard

- Every command the app has is listed once, grouped (composer, conversation, run, navigation, app), with its shortcut.
- Select a shortcut and press new keys to change it. A conflict is shown before it is saved, naming the other command; a system-reserved combination is refused.
- Any shortcut can be turned off. **Reset** restores one or all.
- ⌘/ opens a sheet of the current shortcuts from anywhere.
- The command list is the same one ⌘K and the composer's `/` menu use.

### Assistant

- **Instructions.** Free text the Assistant follows, at Global, Workspace and Project scope, the narrower added after the wider. They are instructions to a model, not rules: nothing here can grant a permission, and the screen says so.
- **What it remembers.** Diwan's rule stands: the Assistant stores only preferences the owner **confirmed** ([18 §6](../18-diwan-assistant.md#6-memory--privacy)). This section lists them, lets the owner edit and delete each, switch off the use of past conversations, and export them as files. An import from a file adds entries as unconfirmed for the owner to accept one by one.
- **Private conversations.** A conversation marked private is hidden from lists and search until unlocked with the passkey, as the idle lock already works, and adds nothing to what the Assistant remembers. No separate PIN is introduced.
- **Reasoning levels.** Which of the levels the owner's models report appear in the composer. It only hides levels; it cannot add one a model does not have.

### Autonomy and policy: Lockdown

One switch that stops agents and the Assistant from reaching anything outside: web access and every tool server and connector are set to Off, at Global scope and locked, until the owner turns it off. It is a preset over existing actions, so it adds no second mechanism, and it shows exactly which actions it changed. It is useful when working with sensitive material, and as a first response to a suspected prompt injection.

### Agents and runs

- **Branch prefix.** The start of every branch Diwan creates (default `diwan`), per workspace and project.
- **Timeline detail.** Normal, with reasoning, or everything, as the default for new runs.
- **Change requests.** Whether one is opened as soon as work is pushed is the mode of the existing action in the catalog; this section shows it in plain words and adds *open as draft*. **Fixing failing checks and review comments** is the task flow sending work back to the agent ([04 §3.1](../04-domain-model.md#31-workitem-column)); the setting is how many rounds are allowed before it stops and asks, default 3. Comments are posted under the agent's own identity, never the owner's ([agent governance §5.1](../engineering/agent-governance.md#51-nothing-reaches-main-without-the-maintainer-diw-748)).
- **Review.** Automatic review on or off; when it runs (a change request opens, every push, or on request); and a thorough mode that repeats until nothing new is found, bounded by rounds and by budget. Set globally and overridden per project by the ordinary scope rules.

### Skills and connections

The full system (formats, marketplaces, installing, permissions, building and publishing) is specified in [extensions](extensions.md) (FR-96). This section of Settings is where it is managed:

- One registry, shown by kind, with **Yours** (installed) and **Discover** (the sources the owner added), search, filter and sort; each entry shows its source, the version that was reviewed and when.
- **Permissions in Diwan's terms.** A default mode for connector tools by risk (for example Auto for low risk, Ask for the rest), and an override per connector. These are policy rules in the existing engine.
- **Adding** always shows what an extension contains before it is approved, and pins that exact version.

### Projects

- **Work item types.** Custom types per workspace, each with a name, a colour from the status-safe palette and a description, up to 25. The built-in types stay.
- **Environment secrets.** Named secrets a project's runs may use, stored in each machine's keychain and injected per run, as provider keys already are. The server holds names, never values.
- **Setup files.** Files the owner wants present in every managed environment (shell configuration and the like), copied in at provisioning. They are data: nothing in them is run by Diwan itself.

### Privacy and data

- **What leaves this server.** A plain statement that Diwan sends no telemetry, and a list of the providers and connectors that received data, with what kind and when, from the event log.
- **Shared runs.** Every export made (and every link, if links are ever built), with what it contained and when; revoke where that is possible ([sharing a run](run-sharing.md)).
- **Conversations and runs.** Archive and delete, singly or all, with a typed confirmation for all.
- **Storage.** What Diwan occupies on disk: the database, run logs, attachments and artifacts, each machine's work folders, backups; free space; retention periods; and clean-up that never removes a checkpoint, an unexported workspace or the last backup.
- **Export everything.** One archive of the owner's data in documented, open formats. **Erase this installation** deletes it all, after an export is offered, a recent sign-in and a typed confirmation.

### Preview features

Features that work but are not finished. Each is off by default, labelled as preview, says what it does and what may change, and links to "Report a problem". A preview feature never bypasses policy and never changes a contract other clients depend on.

## Where each setting is stored and enforced

```mermaid
flowchart LR
  modal["Settings modal"]
  device[("This device<br/>appearance, language,<br/>keyboard, drafts")]
  api["API server"]
  owner[("Owner record<br/>profile, sign-in")]
  settings[("Settings by scope<br/>versioned")]
  rules[("Policy rules")]
  log[("Event log<br/>every change")]
  policy["Policy engine"]
  runner["Machines<br/>keychain: secrets"]

  modal -->|"per-device preferences"| device
  modal -->|"profile, credentials:<br/>recent sign-in required"| api
  modal -->|"scoped settings"| api
  modal -->|"anything that changes what agents may do:<br/>policy change, always asks"| api
  api --> owner
  api --> settings
  api --> rules
  api --> log
  rules --> policy
  settings --> policy
  api -->|"secret names only"| runner

  classDef planned stroke-dasharray: 5 5
  class settings,rules planned
```

Per-device preferences never reach the server. Credentials go through the existing step-up rule. A setting that controls agents is a policy change and is never written by the modal directly. Dashed stores are specified and not built (DIW-407).

## Left out, and why

| In the products reviewed | Why Diwan does not have it |
|---|---|
| Plan, billing, payment methods, credits to buy | Diwan takes no payment. Provider spend is on Usage |
| Username, public profile, "what others see", showcase | One owner per installation; member profiles arrive with teams (P14) |
| City or country beside a device | Needs an outside lookup service. The network address is shown instead |
| Codes by text message | Needs an outside messaging service and is the weakest second factor |
| A separate PIN | The passkey already unlocks; a second secret adds risk |
| Choosing the interface font | The Arabic typography is tuned to its font. The code font is free |
| A marketplace format of Diwan's own | The formats and marketplaces the market already has are adopted instead ([extensions](extensions.md)) |
| Solving CAPTCHAs without asking | It defeats a site's own protection; the run pauses and asks the owner |
| Training, cookie and marketing switches | Diwan has no telemetry, tracking or marketing |
| A pet you upload or generate | The Notch has its own characters |

## Security

- Every credential change needs a recent sign-in, repeats its check inside the write transaction, records an event and notifies, as the built operations do ([14 §3](../14-security-and-privacy.md#3-owner-authentication)).
- No setting can raise an agent's permissions. Instructions are text for a model; permissions are policy ([P4](../01-vision-and-principles.md)).
- A lock is enforced on the server. A disabled control is a courtesy, not the check.
- Uploaded images are re-encoded; imported skills are shown before they are added and pinned to what was shown.
- Export and erase need a recent sign-in and a typed confirmation, and are recorded.
- Search indexes labels and descriptions only, never values.

## Acceptance evidence

- Settings opens over a running view and closes back to it with focus restored; ⌘, and a deep link land on the right setting; search finds a setting by an Arabic word.
- Per-device preferences survive a restart and never appear in a request to the server.
- Each credential operation is refused without a recent sign-in and leaves a security-history entry.
- Every built-in theme and accent passes the contrast and status-distinction checks in both modes and both directions; a custom theme shows its failing pairs and cannot change a status colour; a diff is readable with colour-vision themes and with `+`/`−` markers.
- A rebinding that conflicts is refused with the other command named; Reset restores the defaults.
- Lockdown sets the listed actions to Off and locked, and turning it off restores exactly what was there.
- A locked setting cannot be changed by a direct request, whatever the client shows.
- Export produces an archive that a fresh installation can read; erase leaves nothing but a first-run screen.
- Every section in English left-to-right and Arabic right-to-left, light and dark.

## Decisions

Decided by the owner on 11 November 2026.

1. **Themes and accents.** Built-in presets **and** the owner's own: a theme editor with a live preview, and import and export of theme files. Status colours and the focus ring are not editable.
2. **Streaks.** Included on the activity summary.
3. **Private conversations.** Unlocked with the passkey; no separate PIN.
4. **Devices.** The network address is shown; no looked-up location.
5. **Signing agents' commits.** Approved (DIW-800).
6. **Extensions and marketplaces.** A full system that adopts the formats and marketplaces the market already uses, with building and publishing, and Diwan's own store later: [extensions](extensions.md).
7. **Auto-fix rounds.** Three before it stops and asks.

## Out of scope

The phone's settings subset (it keeps S09's iOS list and reuses these contracts). Enterprise administration: organisation policy, fleet and identity ([23](../23-editions-and-commercial-boundary.md)). Team membership and roles (P14).

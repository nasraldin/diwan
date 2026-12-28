# S09 · Settings & policies · الإعدادات

**[Security target](../diwan/security.md).** Show sharing limits separately from automation. Additional folders need a local picker and explicit owner confirmation.

**[Target supervision behavior](../diwan/supervision.md).** Separate automation preset, installation preset, Away routing and effective action policy.

**Target flow** · See [first launch, customization and saved configurations](../diwan/setup.md) and [safe changes](../diwan/lifecycle.md). Preserve the beta evidence below.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

**Purpose:** control autonomy, routing and preferences at the right scope, with full transparency. [07](../07-settings-and-policies.md).

## Approved change: a modal, and new sections
Approved by the owner on 11 November 2026, not yet designed or built: Settings becomes a **modal** with search, organised as *You* and *Workspace*, and gains the sections listed in [settings](../platform/settings.md) (FR-93, DIW-776–801, DIW-814). The page layout below is superseded; its sections and interaction rules carry over into the modal. The frames stay as the source for section content until DIW-776–778 redraw them.

First modal frames (DIW-776, in progress), section `113:188`: **Settings · Modal · Appearance** · EN·Light `210:16675` · EN·Dark `210:16980` · AR·Light `210:17283` · AR·Dark `210:17588`. Further rows in the same order of variants: search results `214:17883` `214:18169` `214:18448` `214:18734`; no results `214:19013` `214:19243` `214:19472` `214:19702`; locked setting with Undo `214:19931` `214:20225` `214:20512` `214:20806`; sign in again `214:21093` `214:21328` `214:21563` `214:21798`. What they cover and what is still owed: [design evidence](../design-evidence/DIW-776/README.md). Every section's default state is drawn below them: [You](../design-evidence/DIW-777/README.md) and [Workspace](../design-evidence/DIW-778/README.md), with node ids.

**Terminal section** (added 11 November 2026, after Keyboard): theme, font, size, ligatures, cursor; shell, start folder, shell integration; Arabic and right-to-left text, hidden direction characters, scrollback; copy and paste rules; reset. Specified in [terminal › settings](../platform/terminal.md#settings); drawn as two screens, with node ids in the [evidence](../design-evidence/DIW-863/README.md). The section list now has eighteen items.

## Structure
Left: section list · Top: **Scope switcher** (Global ▸ Workspace ▸ Project ▸ Agent) · Right: content.

| Section | Content |
|---|---|
| **Autonomy** | Preset picker (Supervised / Balanced / Autopilot) + action catalog table: action, description, **Autonomy Control** (Off/Ask/Notify/Auto), conditions summary, scope origin + lock icon, "Explain" |
| **Policy rules** | Conditional rules editor (when → mode), test against last 7 days ("would ask 4×") |
| **Approvals** | Timeout, on-timeout behaviour, remote channels max risk, Face ID requirement |
| **Notifications** | Routing rules per severity (Channel Chips), escalation, quiet hours, Away mode, digest time, channel connections (Telegram bot, WhatsApp, email, webhook) with test buttons |
| **Agents** | Defaults per role, global tool rules, stall timeout |
| **Skills** | Registry list, scope, targets, versions |
| **Projects** | Repos, key, WIP limits, budgets, CI, gate labels |
| **Devices** | Paired devices, last seen, revoke |
| **Appearance & language** | Theme (System/Light/Dark), density, language (English/العربية, and any active language pack) per device |
| **Languages & text** *(planned)* | Languages, custom text, preview, publish, history, Diwan translation: [S17](S17-languages.md) |
| **Audit** | Searchable log of every change and decision, revert |

## Interaction rules
- Changing a value shows inline "Changed at Project scope · overrides Workspace" and an **Undo**.
- Locked values are disabled with tooltip "Locked at Global".
- Saving high-impact changes (anything that moves an action to Auto) asks for confirmation and offers a dry-run preview.

## iOS subset
Presets, Away mode, quiet hours, pause switches, notification channels, language, devices.


Design (Figma — iOS & iPadOS › 07 · Settings), section `34:73`, every row in the four variants: the iOS subset · Preset · Notifications (channels, severities, quiet hours) · Devices · Language · Away mode on. Everything else says it opens on the Mac. [DIW-008 evidence](../design-evidence/DIW-008/README.md).
## CLI parity
Every item has a `diwan config` key shown in a copy button (⌘-click on desktop).

## Design (Figma — Desktop App › 06 · Settings & Policies)
Section `113:188`, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**. The layout is the app sidebar, a 220 px settings section list, and a content column with the title, a one-line description and the Scope Switcher:
- Autonomy · Workspace: presets (Balanced selected) and the action catalog. Each action has an Autonomy mode; locked actions show a lock.
- Autonomy · Project override: *Install dependencies* changed to Auto. The row says “Changed at Project · overrides Workspace”, and an Undo toast appears.
- Confirm moving to Auto: shows how often this would have run alone in the last 7 days.
- Explain: why *Run database migrations* is Ask. Global is effective and locked; Workspace and Project are ignored. Shows the `diwan config` key with Copy.
- Policy rules: three rules with dry runs (two match, one doesn't).
- Approvals: timeout, what happens on timeout, highest risk you can approve outside Diwan, and Touch ID for high risk.
- Notifications · routing and quiet hours: channel chips per kind; quiet hours 22:00–07:00; Away mode; daily summary.
- Notifications · channels: Telegram, WhatsApp, Email and Webhook, each with test or connect.
- Agents · defaults: stall timeout, the first account per role, and paths no agent may edit.
- Skills: one each of Skill, Rule, MCP and Command.
- Projects · Ajrly: repository, task key and WIP limits, daily budget, CI, and labels that change policy.
- Devices: this Mac has no revoke button; every other device does.
- Appearance & language: theme cards, density and language (this Mac only).
- Activity: search and the change and decision log, with *Revert* on your own changes.

Decisions:
- **One primary action per section.** *Add rule* on Policy rules, *Add skill* on Skills. Other sections save on change and offer Undo.
- **Mode labels** follow the glossary: Off · Ask · Notify · Auto / إيقاف · اسأل · أبلغ · تلقائي.
- **Arabic copy.** No Arabic prefix is joined to a Latin word anywhere in the file, for example «الميزانية وفحوص CI» and «رسائل Telegram». See [19 §4](../19-voice-and-copy.md).


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the content column grows up to the 1280 px reading width beside the section list.

## Desktop UI on this branch

The full-page preview opens from Desktop design previews as Settings & Policies. Its section rail stays visible beside the selected settings, and both the rail and content fit the desktop window. Policy examples support scope inheritance, Undo, a confirmation for Auto on dependency installs, and an explanation sheet for locked values. The explanation shows the effective value at each scope and includes the Agent scope when selected. The separate Settings modal searches translated sections and fields. The previews include Appearance cards, compact Appearance options, shortcut recording, notification routing, and the sign-in, passkey, device and storage details. Protected confirmation prompts use a native dialog above Settings. Desktop design previews offer a theme editor and sample policy, security, terminal, extensions, account, language, machine, project and activity controls. Extensions use the dialog content area for source lists, reviews, updates and skill authoring. Terminal includes themed selection menus and keeps the current font when an unsupported example is chosen. The theme editor previews colours before saving and lets users rename, export or delete the example theme. Changes are session-local in these examples. [Desktop frame audit](../design/desktop-frame-audit.md)

The explanation sheet shows the same effective mode as the selected action, including when that mode is inherited from a parent scope.

The policy scope selector follows the reading direction with the arrow keys. Home and End move to the first and last scope. Only the selected scope is in the tab order.

In Appearance, open the Assistant character picker with Enter. Use Up and Down to move between characters, Home and End to reach the first and last, and Enter to choose one. Escape closes the picker and returns focus to its button while Settings stays open.

# S09 · Settings & policies · الإعدادات

**Purpose:** control autonomy, routing and preferences at the right scope, with full transparency. [07](../07-settings-and-policies.md).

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
| **Appearance & language** | Theme (System/Light/Dark), density, language (English/العربية) per device |
| **Audit** | Searchable log of every change and decision, revert |

## Interaction rules
- Changing a value shows inline "Changed at Project scope · overrides Workspace" and an **Undo**.
- Locked values are disabled with tooltip "Locked at Global".
- Saving high-impact changes (anything that moves an action to Auto) asks for confirmation and offers a dry-run preview.

## iOS subset
Presets, Away mode, quiet hours, pause switches, notification channels, language, devices.

## CLI parity
Every item has a `diwan config` key shown in a copy button (⌘-click on desktop).

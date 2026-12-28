# S07 · Agents, providers & runners · الوكلاء

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

**Purpose:** see who is working, on what, through which account and machine; manage profiles and accounts.

## Tabs
1. **Live** — grid of active runs grouped by profile (Agent Chip, task, activity, cost, elapsed) + idle profiles.
2. **Profiles** — table: name, role, chain (provider avatars in order), skills count, concurrency, budget, scope → detail editor (instructions markdown, skills picker, tool rules, chain drag-reorder, budget).
3. **Accounts** — provider accounts: Avatar, label, kind (Subscription/API), state badge (Active / Cooling until 14:00 / Exhausted / Disabled / Error), today's usage, concurrency, [Test connection], [Disable].
4. **Runners** — machines: name, OS, online state, adapters with versions, running/max, repos available, last heartbeat, [Drain] [Upgrade adapters].

## Actions
Create profile (from template) · Duplicate · Pause profile · Reorder chain · Add account (wizard: provider → kind → secret stored on chosen runner keychain) · Test adapter.

## iOS
Live and Accounts tabs; profiles read-only with quick toggles (pause, concurrency).

## Arabic
Model and provider names stay Latin; table columns mirrored.

The live Agents page keeps a run’s control available after a failed pause or resume and tells the owner which action to retry.

## Design (Figma — Desktop App › 04 · Agents & Runs)
Section `105:8191`, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Live: active runs grouped by profile, then idle profiles with their last run
- Profiles: a table of name, role, provider chain (avatars in order), skills, concurrency, daily budget and scope
- Profile editor: a 640 px sheet with instructions, skills and the provider chain, with the second account held while being dragged
- Accounts: Active, Cooling, Active (API), Failed and Disabled, each with its usage and slots
- Add account, secret step: the key is stored in the chosen machine's keychain
- Runners: two online machines and one offline (its actions are disabled, and the last heartbeat is in `text/warning`)

Decisions:
- **One primary action per tab:** *Create profile* on Profiles, *Add account* on Accounts. Live and Runners have none.
- **Status labels.** Account status uses the Status Badge glossary labels. A rejected key shows *Failed* (rose), with the reason in `text/danger`.
- **Usage bar by state.** A cooling account's bar uses `text/warning`. Failed and Disabled accounts hide the bar and show only the reason.
- **Agent chip avatar.** Use persistent agent identity. Show the selected provider separately as a replaceable route.
- **Registry Item** was restyled while building the editor ([12 §9](../12-design-system-and-brand.md) #18).


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the Profiles table fills 1328 px; the Scope column takes the extra width.

## Desktop UI on this branch

The Agents design preview groups four live runs by profile and lists idle profiles. Profile rows show the ordered provider chain, skill count, limits and scope. Accounts show cooling, failure and disabled states alongside a three-step sample connection flow. Runner cards show adapter versions, slots and heartbeat and disable actions when a machine is offline. The preview uses local sample data. [Frame audit](../design/desktop-frame-audit.md#04--agents--runs)

In the provider accounts preview, disabling an account leaves its last reported condition intact. Re-enabling it restores that condition. Each Add account form starts with its original provider, credential method and storage choice.

In the sidebar Machines menu, opening the menu focuses its first item. Use Up and Down to move through the list and Home or End to jump to either end. Escape closes the menu and returns focus to Machines. The Account menu uses the same keys.

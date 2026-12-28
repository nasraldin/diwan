# S10 · Command palette ⌘K

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

**Purpose:** do anything from the keyboard, including natural-language requests.

- Opens centred (560 px), Input with search icon and `esc` Kbd.
- Sections: **Suggestions** (contextual: "Approve PR #48", "Answer Builder") · **Go to** (projects, tasks by key/title) · **Actions** (New item, Plan this, Pause all, Switch workspace, Toggle Away mode, Change language) · **Ask Diwan** (free text → opens the Assistant panel [S16](S16-assistant.md) with the question: "What did Codex do today on Ajrly?").
- Typing a task key (`AJR-142`) jumps directly.
- Natural-language actions are previewed before executing ("Create epic 'Payments' in Ajrly and plan it? Enter to confirm").
- Arabic: input RTL; results mirrored; mixed-language queries supported.

## Design (Figma — Desktop App › 08 · Command palette)
Section `119:2`, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**. The palette (600 px, glass control layer) opens over Home with a light scrim:
- **Open:** suggestions from what needs you, then Go to and Actions. The first result is active.
- **Task key:** typing `AJR-142` puts the task first, then its actions (review, answer, copy branch name).
- **Words:** “pause ajrly” lists the actions, then the matching running tasks, then Ask Diwan.
- **Request in plain words:** a preview says what will happen and which policy allows it, with *Confirm* ↵ and *Cancel*.
- **No results:** the palette suggests the closest match, and *Ask Diwan* becomes the active result.
- **Mixed-language query:** an English question on an Arabic screen goes to Ask Diwan, and the answer comes back in the screen's language.

Decisions:
- **Result icons:** Action results use an icon that matches the verb (approve ✓, answer ?, add +, plan ✦, pause, away ☾, language). Tasks use the board icon, navigation uses an arrow (mirrored in RTL), and Ask uses sparkle.
- **Footer hints:** move ↑↓ · open ↵ · ask Diwan ⌘↵ (للتنقل · للفتح · لسؤال ديوان).
- **Language switch.** On Arabic screens, the option to switch language is written in English (“Switch to English”), as [19 §4](../19-voice-and-copy.md) allows.
- **Bidi.** Latin queries inside Arabic labels are bidi-isolated, and policy lines in Arabic use the key form (`plan.create → auto · scope=workspace`).


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the palette stays centred at 600 px; Home behind it reflows.

## Diwan Notch search entry

The optional desktop notch exposes the same search and command model, with ⌘K for search and ⌘J for Ask Diwan. The dedicated empty/typing/results/scoped/no-results/disconnected designs are in the single [Diwan — Notch file](https://www.figma.com/design/95jc4vO80BbLmGU7KTux93?node-id=12-292). Behaviour, privacy and evidence requirements are in [21](../22-diwan-notch.md#search-and-command-entry). Commands retain their policy/confirmation gates.

**Flow states (DIW-012):** Desktop App › 08 · Command palette, section *S10 · Flow states (DIW-012)*: the *Plan a feature* dialog opened from the palette, with *Plan this* (F1, `385:17993`). Every row is in EN·Light · EN·Dark · AR·Light · AR·Dark; prototypes: [DIW-012 evidence](../design-evidence/DIW-012/README.md).

## Desktop UI implementation

Runs needing attention appear under **Suggestions**. An exact task key selects the matching run first. Arrow keys follow the displayed results. When there are no matches, **Ask the assistant** is selected. Enter on that row or Command-Enter from the search field opens the Assistant with the query in the composer, where you can edit it before sending. The app still needs the Planner flow and action previews from the design.

## Desktop UI on this branch

The Plan a feature command opens a feature description form, then drafting and the sample proposal. The palette can open the design previews or prefill the live Assistant with a search query.

The sample palette includes its default, task-key, action search, typo, mixed-language and collapsed-sidebar states. Asking the Assistant carries the query into its composer. [Frame audit](../design/desktop-frame-audit.md)

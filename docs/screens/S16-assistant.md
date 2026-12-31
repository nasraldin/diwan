# S16 · Assistant · المساعد

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

**Purpose:** ask Diwan anything and act through conversation. Behaviour: [18 · Diwan Assistant](../18-diwan-assistant.md).

## Desktop / web panel
- Opens from the top-bar **✦ Ask Diwan** button, ⌘J, or ⌘K → "Ask Diwan…". Docked on the right (400 px; left in Arabic), shares space with the notifications panel (tabs: Notifications · Assistant) or pops out to a full view.
- Header: "Diwan Assistant" · provider status pill ("Claude · quick" / "Basic mode") · ⚡ quick / 🧠 deep toggle · ⋯ (new conversation, history).
- Messages: user bubbles (accent subtle), assistant messages (plain), **source chips** under answers (AJR-142, run 7f3c, usage today), footer caption "answered by Claude".
- **Rich cards** inside answers: Task Card (compact), Approval Card, run row, usage mini-chart, **confirmation card** for actions ("Pause 3 runs on Work?" [Confirm] [Cancel] + policy line).
- Composer: multiline input, attach (task, file, screenshot), voice dictation (macOS), send. Suggestions chips above composer, context-aware ("What needs me?", "Summarise today", "Plan this epic").
- Enter sends the message, Shift+Enter adds a line, and Enter during text composition confirms the input method's selection.
- Context: when opened from a task/project, a context chip shows ("AJR-142") and questions are scoped to it.

## Composer controls: approved additions
Approved on 11 November 2026: a model menu built from the owner's provider accounts, effort where the model offers it, the account's limits, where the work runs, a `/` command menu, connection switches and the autonomy in effect. Content and states: [composer](../platform/composer.md) (FR-92, DIW-769–775).

## Banners
- **Provider switched:** inline note "Claude limit reached — continuing with Codex".
- **Basic mode:** amber banner "All providers are cooling down. Basic mode until 14:00 — try: what needs me · status AJR-142 · pause all · usage today".
- **Setup mode:** during first run, header shows "Setup help" and answers can include **Fill for me** buttons that populate the current form.

## iOS
Floating **Ask** button on Home and Inbox → full-screen chat; push-to-talk voice; same cards; Face ID on high-risk confirmation cards.


Design (Figma — iOS & iPadOS › 10 · Ask (S16)), section `25:2926`, every row in the four variants: Empty with prompts · Answer with cards and sources · Confirmation card · High risk with Face ID · Push-to-talk listening · Deep mode thinking · Provider switched · Basic mode. [DIW-008 evidence](../design-evidence/DIW-008/README.md).

Web (Figma — Diwan — Web › 07 · Assistant (responsive)), at 1440, 1024, 768 and 390 in the four variants: Empty · Answer with cards and sources · Confirm action · Deep thinking · Provider switched · Basic mode. The panel shares Inbox | Assistant tabs: docked (400) on 1440 with Home in one column beside it, over the content on 1024, over a scrim on 768, full screen on 390. [DIW-011 evidence](../design-evidence/DIW-011/README.md).
iPad (Figma — iOS & iPadOS › 15 · iPad · Approval & Assistant), section `57:77480`, landscape and portrait in the four variants: the eight iPhone states in a 400 px trailing panel (leading in Arabic). [DIW-013 evidence](../design-evidence/DIW-013/README.md).
## Telegram
Free-text messages to the bot go to the Assistant; actions return inline-keyboard confirmation cards; high-risk actions reply "Open Diwan to confirm".

## Empty state
"Ask me anything about your work — or tell me what to do." + 4 example prompts (EN/AR).

## Arabic
Full RTL; mixed-direction messages handled with bidi isolation (task keys, code, paths LTR).

## Design (Figma — Desktop App › 09 · Assistant (S16))
Section `77:2`, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Empty state with example prompts
- Answer with rich cards, source chips and “answered by”
- Action with a confirmation card and its policy line
- Deep mode while thinking
- Provider switched mid-answer
- Basic mode (all providers cooling)
- Setup help with *Fill for me* (keys stay in the form)
- Filling the new project draft (it never presses Create)
- Opened from a task, with a context chip and the question card
- Popped out to a full view

The panel is opaque content with glass tabs and controls. It sits on the end side (the start side in Arabic) and shares space with Inbox.


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the Assistant panel keeps 400 px; Home beside it gets wider.

First composer-control frames (DIW-769, in progress), section `77:2`: node ids and what is still owed are in the [design evidence](../design-evidence/DIW-769/README.md).

**Flow states (DIW-012):** Section *S16 · Flow states (DIW-012)* on Desktop App › 09 and iOS & iPadOS › 10 (iPad: › 15, *S16 · iPad · Flow states (DIW-012)*): why AJR-142 is blocked, the reassign confirmation card, done, and the later answer by Codex · Claude back at 14:00 (F7; desktop `383:24567`, `384:25419`, `384:26491`, `384:27645`; iPhone `90:1982`, `90:2418`, `90:2750`, `90:3170`). Every row is in EN·Light · EN·Dark · AR·Light · AR·Dark; prototypes: [DIW-012 evidence](../design-evidence/DIW-012/README.md).

## Desktop UI on this branch

The Assistant preview opens beside Home or in a full conversation view. Sample states show linked answers, fallback, task replies, pause confirmation and account setup. Composer controls open menus for models and account limits, effort, scope, machine, autonomy and Connections. The preview shows attachment and voice states with session-local examples.
Resetting the handoff preview clears the conversation and returns to the docked layout with its default reasoning mode. Closing the panel alone preserves the conversation.

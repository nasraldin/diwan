# S16 · Assistant · المساعد

**Purpose:** ask Diwan anything and act through conversation. Behaviour: [18 · Diwan Assistant](../18-diwan-assistant.md).

## Desktop / web panel
- Opens from the top-bar **✦ Ask Diwan** button, ⌘J, or ⌘K → "Ask Diwan…". Docked on the right (400 px; left in Arabic), shares space with the notifications panel (tabs: Notifications · Assistant) or pops out to a full view.
- Header: "Diwan Assistant" · provider status pill ("Claude · quick" / "Basic mode") · ⚡ quick / 🧠 deep toggle · ⋯ (new conversation, history).
- Messages: user bubbles (accent subtle), assistant messages (plain), **source chips** under answers (AJR-142, run 7f3c, usage today), footer caption "answered by Claude".
- **Rich cards** inside answers: Task Card (compact), Approval Card, run row, usage mini-chart, **confirmation card** for actions ("Pause 3 runs on Work?" [Confirm] [Cancel] + policy line).
- Composer: multiline input, attach (task, file, screenshot), voice dictation (macOS), send. Suggestions chips above composer, context-aware ("What needs me?", "Summarise today", "Plan this epic").
- Context: when opened from a task/project, a context chip shows ("AJR-142") and questions are scoped to it.

## Banners
- **Provider switched:** inline note "Claude limit reached — continuing with Codex".
- **Basic mode:** amber banner "All providers are cooling down. Basic mode until 14:00 — try: what needs me · status AJR-142 · pause all · usage today".
- **Setup mode:** during first run, header shows "Setup help" and answers can include **Fill for me** buttons that populate the current form.

## iOS
Floating **Ask** button on Home and Inbox → full-screen chat; push-to-talk voice; same cards; Face ID on high-risk confirmation cards.

## Telegram
Free-text messages to the bot go to the Assistant; actions return inline-keyboard confirmation cards; high-risk actions reply "Open Diwan to confirm".

## Empty state
"Ask me anything about your work — or tell me what to do." + 4 example prompts (EN/AR).

## Arabic
Full RTL; mixed-direction messages handled with bidi isolation (task keys, code, paths LTR).

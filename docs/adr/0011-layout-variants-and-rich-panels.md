# ADR-0011 · Layout variants and rich panels

**Status:** Accepted · 2026-10-29 · Task DIW-001

## Context
The first S12 design (centred card, form, Back/Continue) worked but felt generic and dated. Three directions were explored in Figma (*Desktop App › Explorations*):

| Direction | Idea |
|---|---|
| B · Native dark | Glass, brand glow, split layout with live preview |
| C · Calm light | Mac sidebar of steps, illustrated tiles, per-action Off/Ask/Notify/Auto matrix |
| D · Conversational | Diwan asks, you answer by quick reply, click, key or typing; a "Your Diwan so far" panel fills in |

The owner chose **D**, but wants to (1) be able to switch to a form-style layout, (2) add more layouts later, and (3) keep C's detailed controls (such as the agent-freedom matrix) when a step needs more than a chat reply.

## Decision
1. **A flow is data, a layout is a renderer.** Every guided flow (first run S12, setup checklist S14, new-project wizard S15, and later flows) is defined once as a list of **steps** in `packages/contracts` (`FlowDefinition` → `FlowStep { id, question, help, kind, options?, panel?, validate, policyActions? }`). Layouts only render steps; they never own logic or copy.
2. **Two layouts ship first:**
   - **Conversation** (default) — Diwan's messages, quick replies with number keys, inline option cards, free text, and a *so far* rail.
   - **Step by step** — C's sidebar of steps + one step per page.
   Further layouts (e.g. *Compact*, *Voice*) register in a `LayoutRegistry` and need no change to flows.
3. **Rich panels.** A step can declare a `panel` (e.g. `agent-freedom`, `code-host-connect`, `repo-picker`, `folder-picker`, `review`). In **Conversation** the panel opens beside the chat (≈ 712 px, closable with esc; the chat stays live and can change the panel by text). In **Step by step** the same panel is the page body. Panels are shared components, so both layouts show identical controls.
4. **Switching is instant and lossless.** A segmented control *Conversation | Step by step* sits in the top bar of every flow next to the language switch. Answers live in flow state, so switching keeps progress. The choice is saved as the owner preference `ui.flowLayout` (Settings › Appearance) and can be overridden per flow.
5. **No AI required.** Before any agent account exists, Conversation runs on the Assistant's deterministic **basic mode** grammar ([18 §4.5](../18-diwan-assistant.md)): scripted messages, quick replies, and simple parsing of typed answers (names, times, "mon–fri", "never merge"). When an agent is available, free-form questions ("what does merge mean here?") go to the Assistant; actions still go through the same step validation and policy engine.

## Consequences
- One source of truth for copy and rules per step; both layouts are always in sync, EN and AR.
- Every flow screen is designed for **both layouts × EN/AR × Light/Dark**, plus each panel on its own.
- Library gains: Chat Message (Diwan / You), Quick Reply, Inline Option, Composer, So-far Rail Item, Flow Top Bar (layout + language), Panel shell, Step Sidebar Item, Policy Row (Off/Ask/Notify/Auto), Preset Tile.
- Tests: a flow contract test renders every step in every registered layout (Playwright, EN-LTR and AR-RTL snapshots).

## Alternatives considered
- **One layout only (D).** Rejected: the owner wants choice, and forms are faster for some steps.
- **Separate flows per layout.** Rejected: copy and rules would drift.
- **Chat only, no panels.** Rejected: detailed choices (policy matrix, repo picker) are worse as chat.

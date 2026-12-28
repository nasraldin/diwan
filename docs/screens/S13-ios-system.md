# S13 · iOS system surfaces

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

## Push notifications
- Categories: `APPROVAL` (Approve, Deny), `QUESTION` (Reply — text input), `FAILURE` (Retry, Open), `UPDATE` (Open).
- Thread identifier = task key, so iOS groups per task.
- Title/body from the notification template (EN/AR per device language).

## Live Activities & Dynamic Island
- Started for runs you open or pin; up to 3.
- Compact: agent avatar + progress ring. Expanded: task key, activity line, criteria x/y, cost, Pause button (App Intent).
- Ends with outcome (Done ✓ / Needs you / Failed).

## Widgets
- Small: Needs-you count + running count.
- Medium: Needs you list (2) + Pause all toggle (App Intent).
- Lock screen: Needs-you count.

## App Intents / Shortcuts
"Pause Diwan", "What needs me?", "Add to Diwan backlog" (dictation).

## Design (Figma — iOS & iPadOS)
- **Push notifications** (page *09 · Notifications (push)*, section `34:4647`), every row in EN·Light · EN·Dark · AR·Light · AR·Dark: the lock screen with one notification per task (a high-risk approval has no actions and says to open Diwan) · Approval expanded with Approve and Deny (low risk) · Question with Reply · Failure with Retry and Open · Update with Open. [DIW-008 evidence](../design-evidence/DIW-008/README.md).
- **Live Activities, Dynamic Island and widgets** (page *08 · Live Activity & Widgets*, section `42:1068`), in the four variants: Live Activities running and needing you · ended (done, failed) · Dynamic Island compact on the Home Screen with the Medium and Small widgets · Dynamic Island expanded with Pause · the Lock Screen widget with a running Live Activity. The library parts gained RTL variants and Arabic copy for this.
- **App Intents** (Pause Diwan, What needs me?, Add to Diwan backlog) are system UI in Shortcuts and Siri; they have no Diwan screen. The Pause buttons on the Live Activity, the island and the Medium widget are the App Intent entry points that are drawn.

**Flow states (DIW-012):** iOS & iPadOS › 09 · Notifications (push), section *S13 · Flow states (DIW-012)*: a reply typed in a question notification and the lock screen after it is sent (F2, `92:836`, `92:992`). Every row is in EN·Light · EN·Dark · AR·Light · AR·Dark; prototypes: [DIW-012 evidence](../design-evidence/DIW-012/README.md).

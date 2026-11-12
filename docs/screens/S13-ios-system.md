# S13 · iOS system surfaces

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
- **Live Activities, Dynamic Island and widgets** (page *08*) are not drawn: the library's Live Activity, Dynamic Island and Widget have no RTL variants or Arabic text, so their Arabic frames cannot be built from the library yet.

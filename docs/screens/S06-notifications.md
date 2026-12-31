# S06 · Notifications / Inbox · الإشعارات

**[Target supervision behavior](../diwan/continuity.md).** Route Silent, Digest, Important and Critical by policy. Show delivery and acknowledgment separately.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

**Purpose:** one inbox for everything, grouped per task. FR-35–FR-37, [08](../08-notifications.md).

> **Proposed changes (16 November 2026, not approved):** the panel opens from a bell in the toolbar instead of collapsing to a rail, is resizable from 400 to 560, gains an *All* filter, *Today* and *Earlier* headings, and *Archive all* and *Clear all* in its ⋯ menu. A request that is waiting is never archived or cleared. [Shell panels](../platform/shell-panels.md#notifications-panel) (FR-110), DIW-903, DIW-904. This page is unchanged until that is approved.

## Desktop panel (right, 380 px; left in Arabic)
- Header: "Notifications" · Tabs **Needs you (2) · Updates · Info** · filter by workspace · ⋯ (mark all read, settings).
- List of Notification Item (Severity × Read); threads collapsed with count ("3 updates on AJR-147").
- Keyboard: J/K move · A approve · D deny · R reply · E mark done.
- Collapsible to an icon rail with Count Badge.

## iOS Inbox tab
Same tabs; swipe right = primary (Approve/Answer), swipe left = mark read; multi-select for batch approve (low risk); pull to refresh.


Design (Figma — iOS & iPadOS › 02 · Inbox), section `20:4980`, every row in the four variants: Needs you · Swipe · Reply inline · Multi-select · Updates with a collapsed thread · Info · Delivery details (long-press) · Empty · Quiet hours · Offline · Pull to refresh. Question items show *Answer* and *Open* only. [DIW-008 evidence](../design-evidence/DIW-008/README.md).
iPad (Figma — iOS & iPadOS › 13 · iPad · Home & Inbox), section `49:26780`, landscape and portrait in the four variants: the eleven iPhone states, with Inbox as a sidebar item and delivery details as a popover. [DIW-013 evidence](../design-evidence/DIW-013/README.md).
## Notification settings shortcut
⋯ → Routing (opens S09 › Notifications).

## Delivery details
Long-press/hover → "Delivered: in-app ✓ push ✓ Telegram ✓ · WhatsApp not sent (resolved)".

## States
Empty per tab ("Nothing needs you"), offline, quiet-hours indicator (moon icon in header with end time).

## Design (Figma — Desktop App › 07 · Notifications)
Section `103:93010`, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**. The inbox is the *Inbox* tab of the shared end-side panel (400 × 832, opaque, the same shell as S16; the start side in Arabic):
- Needs you, with the keyboard selection on the first item and a hint bar (J K · A · D · R · E)
- Reply inline to a question (Reply mode)
- Updates, with a thread collapsed under its first item (“3 more on AJR-147”)
- Info (nothing asks for action)
- Delivery details on hover: a popover listing each channel and time, with email held for quiet hours
- Empty: “Nothing needs you”, and no action
- Quiet hours: a moon in the header and a one-line note on what is held
- Offline banner at the top of the list
- Collapsed to a glass rail with the Inbox count

Decisions:
- The panel is 400 px, not 380, so it matches the Assistant panel it shares space with.
- **Tab counts.** Only *Needs you* uses the saffron count. Updates is neutral, and Info has no count.
- A question item hides *Deny*. Its actions are *Answer* and *Open*.
- **Quiet hours** live in the header as an icon only. The explanation sits at the top of the list, so the tabs never get squeezed.


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the Inbox panel keeps 400 px; Home beside it gets wider.

**Flow states (DIW-012):** iOS & iPadOS › 02 · Inbox, section *S06 · Flow states (DIW-012)*: a question answered from the notification, shown as answered (F2, `92:6154`). Every row is in EN·Light · EN·Dark · AR·Light · AR·Dark; prototypes: [DIW-012 evidence](../design-evidence/DIW-012/README.md).

## Desktop UI implementation

The Inbox shows **Needs you**, **Updates** and **Info** with a separate empty state for each. It reads current and recent run states from the shell, counts them in the tabs, and groups updates for the same task. Opening a notification takes you to its run. Read markers stay in the current desktop session. When the event connection is offline, the list stays visible and shows its last sync time when available.

Reply, approval, delivery, quiet-hours and workspace filtering await their data and actions. Info displays its empty state with the available run data.

## Desktop UI on this branch

The Inbox design preview shows a question and reply, delivery details, grouping, quiet hours, offline and empty states.

The collapsed-sidebar example reserves space beside the Inbox. J and K move focus among notification actions. [Frame audit](../design/desktop-frame-audit.md)

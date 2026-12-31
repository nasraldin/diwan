# S05 · Approval · الموافقة

**[Security target](../diwan/security.md#permission-resolution).** Show the exact operation, revision, destination and expiry. Reject stale and duplicate approvals.

**[Target supervision behavior](../diwan/controls.md).** Show operation, destination, revision, cost, approver and expiry. Invalidate stale approvals on transfer.

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

**Purpose:** make a gated decision quickly and safely. FR-31–FR-34, [07 §7](../07-settings-and-policies.md).

## Content (identical on every surface)
1. Icon by action + title ("Merge PR #48 into main") + risk Tag (high = Danger).
2. Context line: project · key · requested by (agent profile).
3. **Why it needs you:** policy line in Mono ("Policy git.merge · branch main → Ask · locked at Global").
4. **Evidence list:** CI ✓ (142 tests) · Review approved (0 open) · Criteria 5/5 · Diff +184 −32 / 6 files · Cost $1.84.
5. Actions: **Approve** (primary) · Always allow here (ghost) · Deny (secondary) · ⋯ Edit & approve (for commands).

## Desktop
- Inline Approval Card in Home/Notifications; "Review" opens a modal with the Diff tab of S03 alongside.
- "Always allow here" opens a confirmation: "Create rule: git.merge → Auto · project Ajrly · labels [docs] · diff < 50 lines" (editable).
- Deny requires a note (one line; sent to the agent).

## iOS
Bottom sheet (medium/large detents). High risk → Face ID before submit. Success haptic + toast "Merged". Push notification actions: Approve/Deny for low & medium risk only.


Design (Figma — iOS & iPadOS › 03 · Approval flow), section `22:73`, every row in the four variants: Medium sheet (high risk) · Large sheet with evidence and files · Face ID confirming · Approved (toast) · Deny with a required note · Always allow here (rule and dry run) · Low risk without Face ID · Decided elsewhere · Expired. [DIW-008 evidence](../design-evidence/DIW-008/README.md).
iPad (Figma — iOS & iPadOS › 15 · iPad · Approval & Assistant), section `57:56522`, landscape and portrait in the four variants: the nine iPhone states as a centred 600 px sheet with Face ID. [DIW-013 evidence](../design-evidence/DIW-013/README.md).
Web (Figma — Diwan — Web › 04 · Approvals), at 1440, 1024, 768 and 390 in the four variants: Review · Confirm with your passkey (high risk) · Deny with a note · Always allow here · Approved (toast) · Decided elsewhere · Expired. The review opens over Home: card and change request side by side on 1440 and 1024, stacked in a scrolling modal on 768, a full-screen page on 390. High risk asks for the passkey before the merge goes ahead. [DIW-011 evidence](../design-evidence/DIW-011/README.md).
## Telegram / WhatsApp / Email
Same title, evidence summary and buttons. High-risk → "Open in Diwan" only.

## States
Expired ("This request expired at 22:00 and was denied per policy") · Already decided elsewhere ("Approved on iPhone at 14:03").

## Arabic
Buttons: موافقة · السماح دائمًا هنا · رفض. Policy line LTR inside RTL card.

## Design (Figma — Desktop App › 03b · Approval (S05))
Section `100:93046`, with every row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- Review: a modal over Home with the Approval Card on the start side and the change request (files, diff, Reviewer's resolved comment) beside it
- Deny: the card asks for a note, and *Deny and send note* sends it to the agent
- Always allow here: a second dialog shows the rule it saves (scope select, an editable Rule Row and a dry run), with *Create rule* as the only primary action
- Approved: the modal closes, Home drops the item (Needs you 2 → 1), and a toast confirms “Merged #48 into main”
- Already decided elsewhere: “Approved on iPhone at 14:03”, with no actions
- Expired: “Expired at 22:00 and denied by policy”, with no actions

Decisions:
- **Policy and Always allow.** The example policy is set at Workspace, not locked. A locked policy hides *Always allow here*, because nothing narrower can override it.
- Copy follows the glossary: “change request #48”, not “PR #48”. Arabic buttons: موافقة · السماح دائمًا هنا · رفض.
- **Arabic numbers.** The policy line stays LTR and Mono. Mixed runs like “+184 −32” are bidi-isolated so the signs keep their order.
- **Spelling sweep.** Tanwīn al-fatḥ now sits on the letter before the alif («دائمًا», «اختبارًا») in every Arabic default string in the design system and the desktop file ([19 §4](../19-voice-and-copy.md)).


**Sidebar collapsed** ([12 §5.1](../12-design-system-and-brand.md)): an extra row at the end of the section, in all four variants, with the 72 px icon rail. Frame names include “Collapsed”. Here the review modal stays centred; Home behind it reflows.

## Desktop UI on this branch

The approval design preview opens over Home. Review shows evidence and changed files. Denial requests a note, and Always allow shows the rule draft and dry run. Approval removes the item from Needs you and shows a merge confirmation. Decided and expired examples disable the decision actions. [Desktop frame audit](../design/desktop-frame-audit.md)

Denial opens the shared multiline field. The decided example retains its risk label and shows the recorded approval without decision controls. [Frame audit](../design/desktop-frame-audit.md)

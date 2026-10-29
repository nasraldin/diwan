# S05 · Approval · الموافقة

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

## Telegram / WhatsApp / Email
Same title, evidence summary and buttons. High-risk → "Open in Diwan" only.

## States
Expired ("This request expired at 22:00 and was denied per policy") · Already decided elsewhere ("Approved on iPhone at 14:03").

## Arabic
Buttons: موافقة · السماح دائمًا هنا · رفض. Policy line LTR inside RTL card.

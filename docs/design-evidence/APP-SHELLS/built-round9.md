# Design System — round 9 (19 Nov 2026)

File `JxR18l6GTSHFpcfXbFd2I2`. I did not publish. Session `2b561aca-53f4-402c-b9a3-c471c655fb04`. Scripts are in `/home/claude/work/ds10/` and the log is `/home/claude/work/ds/round9-log.md`. I only read the Desktop file `hSP2B27tqrvRslqODuVMeU`. All test frames and throwaway instances were removed. No set was deleted, and no existing variant id or key changed.

## AJR-149 as used

AJR-149 does not appear anywhere in the library. I took its texts from the Desktop file, page 02 · Board (`1:4`), on the Task Card instances there:

| Field | EN | AR |
|---|---|---|
| Title | "Availability calendar API" | «واجهة تقويم التوفّر» |
| Hand-off line | "Handoff · Claude → Codex at 14:02" | «انتقلت من Claude إلى Codex عند 14:02» |
| Activity | "Reading the codebase…" | «يقرأ الشيفرة…» |

The board card also shows 1/4, $0.31, the tag `api` and the role Builder.

## 1. Hand-off story moves from AJR-147 to AJR-149

**What the library actually held.** None of the hand-off texts in the library carried AJR-147:

- **Notification Item, Severity=Info** (`11:73/75`, `11:115/116`, `15:457/459`, `15:499/500`): there is no task key. The meta is the product name (a bound variable) plus "· 1h".
- **Task Card, State=Handoff** (`90:977`, `90:1064`): the card showed **AJR-142** and AJR-142's title. These come from the set-wide ID and Title defaults.
- **Answered By, Switched=true** (`87:1126`, `87:1132`): there is no key.
- **Digest Card, Inline Alert, Timeline and Run parts, iOS parts:** none of them tells the hand-off story.
  - "From HANDOFF.md" in Timeline Event refers to the repository file. It is not a provider hand-off.

**Changed:**

- **Task Card previews** `282:3585` (LTR) and `282:3622` (RTL), on the Cards page in "Cards · Dark" (the only Handoff previews):
  - `ID#10:6` = AJR-149.
  - `Title#10:0` = "Availability calendar API", and `Title AR#280:224` = «واجهة تقويم التوفّر».
  - `Show tag 1#781:6` = false, so only `api` shows.
  - Activity: "Reading the codebase…" / «يقرأ الشيفرة…».
  - Count 1/4, cost $0.31, Progress `Value` = 25.
- **Task Card main `90:1064`** (Handoff RTL) read «تسليم · Claude ← Codex عند 14:02».
  - Because of how Arabic and Latin text mix, it rendered with Claude and Codex in the wrong visual order, so it read as Codex → Claude.
  - It now reads «انتقلت من Claude إلى Codex عند 14:02», the board's wording.
  - The mains keep AJR-142, because a set has one ID/Title default.
- **AJR-147 shown with Codex**, now Claude:
  - Command Palette task row "AJR-147 Refund rules for partial cancellations": the meta "Running · Codex" is now "Running · Claude".
    - EN: `Meta#83:64` on `83:1409` and `742:28867`.
    - AR: «قيد التشغيل · Claude» on `742:29093` and `742:29218`, `Meta AR#280:500`.
  - Terminal `86:1035` (State=Live): "Live · codex · agent/ajr-147" is now "Live · claude · agent/ajr-147".
    - Side Workspace `I615:8122;86:1035` and `I615:8205;86:1035` were set to the same text. They are now overrides that equal the main.
  - iOS/Push Notification Update bodies (see §2).
- **Notification Item `11:122`, Info linked.** Its title and body layers are now linked to the existing properties:
  - LTR: `Title#899:0`, `Body#899:42`.
  - RTL: `Title AR#899:21`, `Body AR#899:63`.
  - 8 layers in total.
  - **Meta is not linked in Info.** Its meta is two layers: the product-name variable (`639:67539` / `639:67540`) and a time. Linking it would break the product-name binding.
  - I captured all 102 instances before the change and checked them after: **0 changed text**. 14 needed their values set back: 4 Info previews, 2 Info items inside the Notifications Panel main (`614:7442`, `614:7579`), and 8 Update bodies.
  - **Info main variants now show the Critical example**, "Budget exceeded on Ajrly".
  - The description was rewritten.

**Final scan** of every text and property default on all 36 pages:

- No text pairs AJR-147 with Codex (or Gemini, OpenCode, Antigravity), and no nested Brand mark or Avatar provider does either. I checked 383 components and page instances that show AJR-147.
- No hand-off sentence contains AJR-147.
- The Notifications Panel lists the Info hand-off item next to the separate AJR-147 Update item. The Info item carries no key.
- Left as they are:
  - Review Comment "Reviewer · Codex" has no key.
  - Dispatcher Strip "Builder · Codex" is on AJR-151.

**Consumers:**

- Notification Item: run `/home/claude/work/ds10/consumer_notification_restore.js`. It supersedes the ds9 script.
  - It restores untouched Needs you, Update and Info items to their own examples, and replaces the old AJR-147 bodies.
  - Hand-typed text is kept.
- Task Card: untouched Handoff RTL instances show the new hand-off line. Hand-typed lines are kept. Cards that should show AJR-149 must set ID and Title (the Desktop board already does).
- Command Palette and Terminal: untouched instances update by themselves. Hand-typed "Codex" text next to AJR-147 must be changed by hand.

## 2. iOS/Push Notification `92:1582` (set key `96d74f3182775be840b61ab909ab6e2253914d6b`)

- **New TEXT properties:**

| Property | Default (Approval, collapsed) |
|---|---|
| `Title#905:0` | "Approve merging change request #48" |
| `Title AR#905:17` | «الموافقة على دمج طلب التغيير #48» |
| `Body#905:34` | "Reviewer passed, CI green, 5/5 criteria." |
| `Body AR#905:51` | «اجتاز المراجعة، ونجحت فحوص CI، واستوفى 5/5 معايير.» |
| `Time#905:68` | "now" |
| `Time AR#905:85` | «الآن» |

- They are linked in all 16 variants (48 layers), English in LTR and Arabic in RTL.
- **Update body fixed first** (change request #51 is AJR-147):
  - `92:1526` and `92:1558`: "Claude finished “Refund rules for partial cancellations” in 14 min."
  - `92:1542` and `92:1577`: «أنهى Claude «قواعد الاسترداد للإلغاء الجزئي» في 14 دقيقة.»
- **Library instances:** I set 12 of the 16 back to their texts (Question, Failure and Update Title and Body). 0 mismatches after.
- **Main variants:** every Kind other than Approval now shows the Approval example, because a set has one default per property.
- The description was appended.

**Consumers after update:**
- Text typed by hand is kept. This is the same mechanism I verified on Live Activity in round 8.
- Untouched Question, Failure and Update banners show the Approval text. Run `/home/claude/work/ds10/consumer_push_restore.js` (idempotent). It sets them back to their Kind's example, and replaces old "Codex finished/stopped" and short "Refund rules" texts with the Claude, full-title versions.
- Untouched Approval banners: no change.

## 3. One title for AJR-147

The title is now "Refund rules for partial cancellations" / «قواعد الاسترداد للإلغاء الجزئي» everywhere:

- Machine Details `496:1764`: "…partial cancellation" → "…cancellations".
- iOS/Action Sheet `535:3064` and `535:3079`: "AJR-147 · Refund rules" → the full title in EN and AR.
- iOS/Compact Row `735:8130`: the defaults `Title#735:14` and `Title AR#735:21` were "Refund rules" / «قواعد الاسترداد».
- The bodies of Notification Item and Push Notification (§1, §2).

The rescan found only the full title: 139 + 139 bare titles, 5 + 5 with the key, 3 + 2 in the palette, 20 + 20 notification bodies, and 2 + 2 push bodies on page instances.

**Screenshots:**
- The Compact Row fits on one line in LTR and RTL.
- The Action Sheet header fits.
- The Push body wraps to 2 lines.

**Consumers:** untouched instances update by themselves. A hand-typed "Refund rules" (for example a Compact Row Title override) stays and must be changed by hand. The two scripts above handle the notification bodies.

## 4. Key Value Row `137:2146` (set key `8a3800e8b8b471498456db310f864d97ce296b19`)

- **Why not a boolean:** a BOOLEAN property can only show or hide a layer, and cannot invert or set text truncation. Figma also has no middle ellipsis.
- **What I added:** a VARIANT axis **`Truncate label`** with options `false` and `true`. The default is `false`, today's wrapping look. Figma shows it as a toggle.
  - The 12 variants were renamed "…, Truncate label=false". Their ids and keys are unchanged.
  - 12 new "…, Truncate label=true" variants: `907:90201`, `90208`, `90215`, `90222`, `90229`, `90238`, `90247`, `90256`, `90265`, `90272`, `90279`, `90286`. Their Label is one line (`textTruncation` ENDING, `maxLines` 1).
  - Stacked layout is included too, so the matrix has no missing combinations.
  - `clone()` had dropped 52 property links. I re-applied them and checked that the links are identical in all 12 pairs.
- **Test at 310 wide**, label "apps/server/AGENTS.md":

| Variant | Size | Label |
|---|---|---|
| false, LTR | 310×60 | wraps to 2 lines |
| false, RTL | 310×64 | wraps |
| true, LTR | 310×44 | 110×18, "apps/server/AG…" |
| true, RTL | 310×46 | one line |

  - Setting the toggle on an existing Link instance switches it to the true variant and keeps its texts.
  - I looked at a screenshot.
  - An override on the instance (`textTruncation` on the Label layer) also works.
- The description was updated.

**Consumers:** existing instances map to `Truncate label=false`, so nothing changes. Turn it on where a path label should stay on one line.

## 5. Assistant Avatar guard and scaled instances

- **Structure is intact.**
  - Assistant Avatar `48:73`: each of the 10 variants nests the matching Assistant Character size at scale 1.
  - Assistant Character `895:3966` is CURRENT, which shows that round 8 was published.
  - Every Avatar nested in a component is at scale 1:

| Part | Avatar |
|---|---|
| Ask Assistant Button | XS ×4 (24) |
| Dynamic Island | 2XS Thinking ×2 (22), SM ×2 |
| Assistant Header | SM ×6 |
| Chat Bubble | SM ×4 |
| iOS/Tab Bar | MD ×8 |
| iPad/Sidebar | SM ×12 |

- **Sweep:** 1,249 instances placed directly in mains (83 different main components) have a scale other than 1.
  - 1,238 belong to mains whose layers are all SCALE-constrained: Icon/*, Logo/Symbol, Logo/App Icon · iOS, Brand/*, Window Backdrop.
  - 11 do not:
    - Project Icon `550:370/373/376/379/382/385` in Project Item (16 → 18, scale 1.125).
    - The 5 Notch Character layers inside Assistant Character. These are by design and documented in round 8.
- **Swap tests** on throwaway instances:

| Instance | Action | Result |
|---|---|---|
| Status Badge icon (scale 0.6) | swap to Icon/Clock | box 12, glyph 10×10 |
| Status Badge icon (scale 0.6) | swap to Logo/Symbol | box 12, glyph 12×12 |
| Project Icon (scale 1.125) | swap within its set | box 18, scale kept |
| Project Icon (scale 1.125) | Colour property change | box 18, scale kept |
| Project Icon (scale 1.125) | swap to Icon/Folder | box 18, scale kept |

- None of them broke, so I added no size variants.
- The only known exception is still the innermost Notch layer. The fix belongs in the Notch file (round 8 §2).

## Checks

- **Invalid-asset scan of all 886 owners:** 0 unused properties and 0 clashing names. The only hidden name is `.Chart/Plot` `135:1106`.
- **Property-link sweep** of the touched sets (Push Notification, Notification Item, Key Value Row, Task Card, Command Palette, Terminal, Machine Details, Compact Row, Live Activity, Assistant Avatar, Assistant Character):
  - 0 unused properties and 0 duplicate variant names.
  - The only gap is intended: Notification Item Info Meta is not linked.
- **Not CURRENT:**
  - CHANGED (11): Task Card, Notification Item, Notifications Panel, Side Workspace, Machine Details, Command Palette, Terminal, Key Value Row, iOS/Compact Row, iOS/Push Notification, iOS/Action Sheet.
  - UNPUBLISHED: `.Chart/Plot` only.
- **Not run:** the two consumer scripts in any consumer file (I only checked their syntax).

## Found, not fixed

- AJR-142's title differs from place to place:
  - Task Card: "Add booking cancellation endpoint with refund rules".
  - Command Palette: "Booking cancellation with refund rules" and "Add booking cancellation endpoint".
  - AR: «إضافة واجهة…» on Task Card preview `18:675`, against «إضافة نقطة نهاية…» elsewhere.
- Task Card Running/Handoff mains show Progress 50 for 3/5.

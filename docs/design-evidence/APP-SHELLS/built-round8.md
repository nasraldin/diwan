# Design System — round 8 defect fixes (19 Nov 2026)

File `JxR18l6GTSHFpcfXbFd2I2`. I did not publish. Session `2b561aca-53f4-402c-b9a3-c471c655fb04`, scripts in `/home/claude/work/ds9/`, log `/home/claude/work/ds/round8-log.md`. The Notch file `95jc4vO80BbLmGU7KTux93` was only read. All test frames were removed. No set was deleted; no existing variant key changed.

## 1. iOS/Status Bar `392:1340`

- **On dark fill removed.** The 6 `Style=On dark` variants (`392:1318`, `392:1329` iPhone; `788:16800`, `788:16812` iPhone SE; `402:5505`, `402:5516` iPad) had an opaque `ink/900` fill (`VariableID:2:15`). Their fills are now empty, like Default. Only the colours differ: white Time and indicators in On dark, `text/primary` in Default. The Dynamic Island pill keeps `material/hardware`.
- **Also found and fixed: iPad RTL height.**
  - `402:5494` and `402:5516` hugged to 28 px, because the Time line height is 28 in the Arabic mode. LTR is 24. Both are now fixed at 1032×24.
  - iPad Shell `732:10771` had height overrides of 28 on the RTL Landscape and Split View status bars (`732:9173`, `732:9605`, `732:10473`, `732:10759`, `788:16108`, `788:16657`). They are now 24, like LTR.
  - The Time glyph is not clipped (the frame does not clip).
- **What nests it:** iPhone Shell, iPad Shell, iOS/Dynamic Island and 4 loose previews. All of them use `Style=Default`, so none changed. No lock-screen part nests the status bar.
- **Verified:** a test frame held every On dark variant and two Default ones on `bg/system-dark` and on `bg/canvas`. On dark has no strip on the dark backdrop. On the light backdrop its white content is invisible, as expected. Default is unchanged. I also took before/after screenshots of the iPad RTL bar.
- **Consumers after update:**
  - Nothing to set.
  - Screens that relied on the dark strip as a background now show the wallpaper behind the time.
  - iPad RTL status-bar instances with their own height override of 28: reset the size to 24.

## 2. Assistant Avatar and Assistant Character

**Evidence (before the change):**

- Assistant Avatar `48:73` had 6 variants. Each nested the local **Assistant Character** `667:4574` (key `409e4294998f1dfdd5f1ab70e1fda4995e75a0dc`, CURRENT). It was shrunk by an **instance scale** (scaleFactor 0.083 / 0.117 / 0.283, so 20 / 28 / 68 px in 26 / 38 / 94 frames). No wrapper or constraints were involved.
- Assistant Character held the remote Notch **Notch Character `Character=Robot v2, Colour=Graphite`** (DS node `777:1617`, key `c6fb588f4973bd9b173d5ad1b1d880d92aadaf25`, set key `db340150…`) at 240×220, scale 1, Glow off.
- In the Notch file that key is the current variant of set `111:870` (CURRENT). The layer fingerprint is identical: 7 layers with the same sizes, positions and path lengths. **The library does not embed an older character.**
- Parts that nest the avatar:

| Part | Avatar used | Scaled? |
|---|---|---|
| Chat Bubble `70:1237` | SM ×4 | no |
| iOS/Tab Bar `92:1167` | MD ×8 | no |
| iOS/Dynamic Island `93:1249` | SM Thinking ×2 in Expanded | no |
| iOS/Dynamic Island `93:1249` | SM Thinking ×2 in Compact | **yes, 0.79 (22 px)** |
| iPad/Sidebar `555:11249` | SM ×12 | no |
| Ask Assistant Button `83:1070` | SM ×4 | **yes, 0.857 (24 px)** |
| Assistant Header `87:1003` | SM ×6 | no |

- The iOS/Nav Bar Assistant style reaches the avatar only through these parts.
- **Root cause (reproduced):**
  - Five of the six Notch art layers use MIN constraints, so the character can only be shrunk by scaling.
  - Swapping a scaled instance keeps the small box but not the scale. I measured a 28×25.67 box with the body vector at 240×160 → an empty ring. That is the consumer symptom.
  - Changing the Character or Colour **property** keeps the scale correctly.

**Rebuild:**

- **Assistant Character** is now a set, `895:3966` (key `39d8335a6815a314c429077234429a2ae4991054`, UNPUBLISHED as a set). Prop `Size`:

| Variant | Node | Size | Character scale |
|---|---|---|---|
| Full | `667:4574` (**key unchanged**) | 240×220 | 1 |
| LG | `895:3926` | 68×62.33 | 0.283 |
| MD | `895:3934` | 28×25.67 | 0.117 |
| SM | `895:3942` | 20×18.33 | 0.083 |
| XS | `895:3950` | 17.14×15.71 | 0.071 |
| 2XS | `895:3958` | 15.71×14.40 | 0.065 |

- Each variant holds the Notch Robot v2 Graphite (Glow off), scaled inside the component itself, as an **exposed** nested instance named `Character`.
- **Assistant Avatar `48:73`:**
  - The 6 variants keep their ids and keys. Each now nests the matching Assistant Character size at **scale 1, with no override**, exposed: SM `895:8650`/`8658`, MD `895:8666`/`8674`, LG `895:8682`/`8690`.
  - New variants:
    - `Size=XS` (24): Idle `895:8716`, Thinking `895:8698`.
    - `Size=2XS` (22): Idle `895:8752`, Thinking `895:8734`.
  - The ring and padding match SM. Size options are SM, MD, LG, XS, 2XS. The default is still SM / Idle.
- **Scaled avatars removed:**
  - Dynamic Island Compact: `93:1211` → `895:15453` and `391:1356` → `895:15463`, both 2XS Thinking.
  - Ask Assistant Button: `83:1049`, `83:1060`, `594:3828`, `594:3860` → `895:42913`, `895:42923`, `895:42933`, `895:42943`, all XS Idle.
  - Rendered sizes are unchanged.
- The descriptions of both sets explain this, including: change Character / Colour, do not swap, do not scale an avatar.

**Verified:**
- I made test instances of all 10 avatar variants. For each I tried the default, a Character/Colour property change, an inner swap, a swap of Assistant Character plus the inner Character, and a reset.
- Measured sizes were correct in every case. The screenshot shows the face in every case except the inner swap of the scaled Notch layer, and a reset brings the face back.
- Screenshots of the Dynamic Island, Ask Assistant Button, Assistant Header and Tab Bar all show faces.

**Limit:**
- From this library alone, a swap of the innermost Notch layer cannot be made safe, because the art cannot scale by constraints. Full fix, in the **Notch file**: either give Notch Character small native sizes, or set SCALE constraints on all its layers. The library would then nest it unscaled.

**Consumers after update** (expected; I could not run a consumer update from here):
- The nested character node in every avatar is new. Old nested overrides, including the broken swaps, no longer apply, so empty rings return to the face.
- Where a consumer meant to show another character, set Character / Colour on the nested Character again.
- Replace any scaled Assistant Avatar instance with the XS or 2XS variant.
- Direct instances of the old standalone Assistant Character are now `Size=Full`, at the same key.

## 3. iOS/Live Activity `93:1209` (key `cfa7c245c15ce4ff3587561da3ce21c57ff675b1`)

- New properties:
  - `Activity#897:0` (TEXT, "Claude · writing tests…"), linked to `93:1105` (Running LTR).
  - `Activity AR#897:9` (TEXT, «‏Claude · يكتب الاختبارات…», with a leading U+200F), linked to `391:1254` (Running RTL).
  - `Provider#897:18` (INSTANCE_SWAP). Default is Brand/Claude `Appearance=Light` `258:55`. Preferred values: Brand/Claude, Codex, Gemini, OpenCode, Antigravity. This is the same pattern as Answered By `Provider#524:31`.
- The old Brand/Codex marks (`637:35627`, `637:35727`) were 20 px scaled to 14, so swapping them would break. They are replaced by `Provider` instances `897:8600` (LTR) and `897:8603` (RTL). These are resized to 14×14 (Brand layers are SCALE-constrained), not scaled, and their Appearance is bound to `brand/appearance` `637:67578`.
- The Needs you, Done and Failed variants keep their own typed message.
  - A set has one default per text property, so linking them would overwrite those messages. I checked this on a throwaway set.
  - The description is updated.
- **Verified:**
  - Instances created before the change, with a hand-typed Activity text in EN and AR, kept it after linking.
  - Untouched instances show the new default.
  - `Provider` = Codex shows the 14 px Codex mark.
  - Dark mode shows dark marks.
- **Consumers after update:**
  - Running instances show the Claude mark. Any old mark swap is dropped (new node), so set `Provider` where it should not be Claude.
  - Untouched Activity lines read "Claude · writing tests…". Typed Activity text is kept.

## 4. Notification Item `11:122` (key `2721fb0555e1e814ff0fdbe33b3a1a515e74e933`)

- New TEXT properties. The defaults are the default variant's (Critical) text:

| Property | Default |
|---|---|
| `Title#899:0` | "Budget exceeded on Ajrly" |
| `Title AR#899:21` | «تجاوز الميزانية في أجرلي» |
| `Body#899:42` | "Claude paused after $25.00 today. 3 tasks are waiting." |
| `Body AR#899:63` | «توقّف Claude بعد إنفاق $25.00 اليوم، و3 مهام في الانتظار.» |
| `Meta#899:84` | "Ajrly · 2m" |
| `Meta AR#899:105` | «أجرلي · قبل 2 د» |

- They are linked to the `title`, `body` and `meta` layers in the **16 non-Info variants** (48 layers): English in LTR, Arabic in RTL.
- **Severity=Info is not linked.** It carries the hand-off story, which awaits the user's decision, and its meta is the product name plus the time.
- **Effect:**
  - With one default per set, the Needs you and Update main variants now show the Critical example.
  - I restored every library instance by setting property values to its previous text (19 of 32 direct instances needed it). The only intended change: the AJR-147 Update body is now "Claude finished “Refund rules” in 14 min." / «أنهى Claude «قواعد الاسترداد» في 14 دقيقة.».
  - **Verified:** all 102 Notification Item instances in the file, including 70 nested ones, show their previous text except that body (36 texts). I looked at a screenshot of the Notifications Panel `614:7711`.
- **Consumers, what they will see after "update all":**
  - Text typed by hand on these layers is kept. I tested this on Live Activity, with the same mechanism.
  - Critical items with untouched text: no change.
  - **Needs you and Update items with untouched text will show the Critical example**, so they must be re-set.
  - Run `/home/claude/work/ds9/consumer_notification_restore.js` after the update, with `__PAGES__` set to page ids. It is idempotent. It sets each untouched Needs you or Update item back to its old example and replaces the old AJR-147 "Codex finished" body with Claude.
  - Info items: unchanged.

## 5. Example data: AJR-147 runs on Claude

Fixed:
- iOS/Push Notification `92:1582`, Failure: `92:1452` and `92:1484` now read "Tests failed (1 of 43). Claude stopped."; `92:1468` and `92:1505` read «…فتوقّف Claude.».
- Mobile/Run Card `537:4840`:
  - Texts: "Builder · Claude" (`537:4776`, `537:4793`) and «المنفّذ · Claude» (`537:4810`, `537:4827`).
  - Avatars `537:4774`, `537:4791`, `537:4808`, `537:4825`: Provider is now Claude.
- Machine Details `496:1908`: the AJR-147 "Running now" avatars `496:1755` and `496:1866` are now Claude. The AJR-151 row was already Claude.
- Live Activity (§3) and Notification Item (§4).
- The Dynamic Island `Key` was already "AJR-147 · Claude".

**Hand-off story texts, left unchanged:**
- Notification Item Info: `11:73`/`11:75`, `11:115`/`11:116` (EN) and `15:457`/`15:459`, `15:499`/`15:500` (AR): "Claude limit reached, Codex took over / Resumes on Claude at 14:00…". The same texts appear in Notifications Panel instances `614:7442` and `614:7579`.
- Task Card `10:186` State=Handoff: `90:977` "Handoff · Claude → Codex at 14:02" and `90:1064` (both AJR-142).
- Answered By `87:1134` Switched=true: `87:1126` "Answered by Codex — Claude is cooling until 15:00" and `87:1132`.

**Consumers:** text that was not typed by hand updates by itself. Hand-typed "Codex stopped" or "Builder · Codex" text, and avatar Provider overrides on these parts, must be changed by hand.

## 6. Checks

- **Invalid-asset scan of all 886 component owners** (sets and standalone components, all pages):
  - 0 unused properties.
  - 0 conflicting property names (case-insensitive, any type).
  - Hidden names: only `.Chart/Plot` `135:1106`, which is private by design.
- **Property-link sweep** of the sets I touched:
  - Status Bar, Live Activity, Notification Item, Assistant Avatar, Assistant Character, Dynamic Island, Ask Assistant Button, Mobile/Run Card, Push Notification, iPad Shell and iPhone Shell.
  - 0 unused properties.
  - Remaining gaps, all intentional or from earlier rounds:
    - Live Activity Activity / Provider: Running only.
    - Notification Item: Info unlinked.
    - Dynamic Island Compact: no key, meta or action.
    - Ask Assistant Button Icon only: no shortcut.
    - iPad Shell Show search / Show action, and iPhone Shell Scroll edge: earlier rounds.
- **Not CURRENT** (23 of 886):
  - UNPUBLISHED: Assistant Character `895:3966` (new set; its Full variant is CHANGED) and `.Chart/Plot` `135:1106`.
  - CHANGED: Notification Item, Notifications Panel, Machine Details, Ask Assistant Button, Side Panel Shell, App Shell, Web Shell, Assistant Header, Assistant Avatar, Chat Bubble, iOS/Status Bar, iPhone Shell, iPad Shell, iPad/Assistant Panel, iOS/Tab Bar, iOS/Push Notification, iOS/Live Activity, iOS/Dynamic Island, iOS/Nav Bar, iPad/Sidebar, Mobile/Run Card.
  - All 606 icon-page components are CURRENT.

## 7. Found, not fixed (out of this round's scope)

- **iOS/Push Notification `92:1582`** has no text properties (16 variants, typed text per Kind). It has the same consumer problem as Notification Item was reported with.
- **Machine Details LTR** reads "Refund rules for partial cancellation" (singular). Everywhere else it is "cancellations".
- **Notch file:** give Notch Character native small sizes, or SCALE constraints on its layers, so that a swap of the innermost character layer cannot break (§2).

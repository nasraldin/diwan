# Design System — parts built for the Desktop and Web gaps

File `JxR18l6GTSHFpcfXbFd2I2`. Not published. Every part: Light/Dark by tokens, LTR/RTL variants set the Language mode (English `13:2`, Arabic `13:3`), library text and effect styles.

**Slots:** the Plugin API supports native component slots here (`component.createSlot()`, tested, also nested and merged across variants). All shells use a real SLOT named `Content area` (property key given per part). Two ways to use it: append content inside the slot (surface grows / content is clipped by the shell), or keep the old pattern (shell instance underneath, own content on top at the position listed).

**Variant properties added to existing sets** (Menu, Section Header, Approval Card Compact, Budget Meter, Skeleton, Command Palette): existing variants keep their keys and their old values; they only gained the new property with a value that equals the old look (`Items=5`, `Style=Overline`, `Layout=Inline`, `Layout=Stacked`, `State=Results`). New booleans default to the old look.

## Page 22 Feedback & Overlays — new section `732:1064` "Feedback & Overlays · Shells, menus & hints"
(Light section widened to 2833 × 6246, Dark section moved to x 3033.)

| Part | Node | Key | Variants | Properties (exact keys) |
|---|---|---|---|---|
| **Modal Shell** (new) | `733:1935` | `4cbec483a40bf3d4a9d316405f362d86843494eb` | Size 520 · 568 · 880 · 1040 · 1120 · Full page × Direction LTR · RTL (12) | `Content area#733:12` (SLOT), `Title#733:13`, `Title AR#733:26`, `Subtitle#733:39`, `Subtitle AR#733:52`, `Show subtitle#733:65` (false), `Show close#733:78` (true), `Show header divider#733:91` (false), `Show footer#733:104` (true), `Show secondary action#733:117` (true), `Show scrim#733:130` (true). Exposed: `Close` (Glass Icon Button), `Secondary action`, `Primary action` (Capsule Button) |
| **Side Sheet Shell** (new) | `734:1809` | `34e505f653bbba0d6512ee509964613f22975463` | Width 600 · 640 × Direction (4) | `Content area#734:4` (SLOT). Exposed: `Header` (Side Sheet Header) |
| **Side Panel Shell** (new) | `734:2231` | `4efeae3545d8a84de9b42644fe255eb0d2f7cc16` | Panel Assistant · Inbox × Layout Docked · Full page × Direction (8) | `Content area#734:13` (SLOT), `Show assistant header#734:14`, `Show composer#734:23`, `Show keyboard hints#734:32` (all true). Exposed: `Tabs` (Panel Tabs), `Assistant header`, `Composer`, `Keyboard Hint Row` |
| **Keyboard Hint Row** (new) | `732:1109` | `b13887c28616a21ce76ff544ea571e712f2de6e3` | Direction (2) | `Label 1#732:0`, `Label 1 AR#732:3`, `Label 2#732:6`, `Label 2 AR#732:9`, `Label 3#732:12`, `Label 3 AR#732:15`, `Label 4#732:18`, `Label 4 AR#732:21`, `Label 5#732:24`, `Label 5 AR#732:27`, `Show hint 2#732:30` (true), `Show hint 3#732:33` (true), `Show hint 4#732:36` (false), `Show hint 5#732:39` (false). Exposed: `Key 1`–`Key 5` (Kbd, `Key#7:9`) |
| **Menu Separator** (new) | `732:1065` | `7b569ea286673ddc354e3288bf2c1d8b02f9077c` | — (236 × 9, symmetric) | — |
| **Menu** (changed) | `80:1365` | `d3656ed191e818e96a417b1650c2d78cd94c11e5` | Items 1–9 × Direction (18); old two variants = Items=5 | `Separator after 1#732:42`, `2#732:61`, `3#732:80`, `4#732:99`, `5#732:118`, `6#732:137`, `7#732:156`, `8#732:175` (3 and 4 true = old look, others false). Exposed: `Item 1`–`Item 9` (Menu Item: `Label#80:0`, `Label AR#280:399`, `Shortcut#80:25`, `Show shortcut#80:50`, `Show icon#80:75`, `Icon#80:100`, Type, State) |
| **Skeleton** (changed) | `79:1065` | `75843729c7315f759c9aceac381fc54dad5a7c5f` | added Shape=Graph node × Direction (150 × 92) | — |

Content area (position inside the instance, size):
- Modal Shell (root is the screen, 1440 × 900; surface centred; slot padding 8/24, gap 12, surface grows with content): 520 → surface 460,285 520×330, slot 461,346 518×200 · 568 → surface 436,305 568×290, slot 437,366 566×160 · 880 → surface 280,145 880×610, slot 281,206 878×480 · 1040 → surface 200,185 1040×530, slot 201,246 1038×400 · 1120 → surface 160,165 1120×570, slot 161,226 1118×440 · Full page (390 × 844) → slot 0,56 390×720.
- Side Sheet Shell (832 high): slot 1,54 598×777 (600) / 638×777 (640); padding 16/24/24/24, gap 16.
- Side Panel Shell: Assistant Docked (400 × 832) 1,97 398×670 · Assistant Full page (390 × 844) 0,96 390×684 · Inbox Docked 1,41 398×743 (RTL 1,43 398×741) · Inbox Full page 0,40 390×757 (RTL 0,42 390×755).

Replaces: Menu → the 68 hand-built glass menu containers in Desktop (`312:59345`, account menu `226:9467` = Items=9 with Separator after 4 and 7) and Web `13:56313` (its `Divider` rectangle = separator boolean). Modal Shell → Desktop `120:7899` (568), `235:18509` (520), `100:93137` (1120), `325:18281` (880), Web `15:2094` (1040), `15:8273` (Full page). Side Sheet Shell → Web `13:21308` (600), Desktop `100:67633` (640). Side Panel Shell → Desktop `77:283`, `103:93208`, Web `29:80692`. Keyboard Hint Row → Desktop `119:41433`, `103:93303`. Skeleton Graph node → Desktop `120:154219`.

## Page 20 Cards — new section `737:10400` "Cards · Shells & parts"

| Part | Node | Key | Variants | Properties |
|---|---|---|---|---|
| **Icon Tile** (new) | `737:10414` | `988e1d78d13fd0844361c7e2d70ce2ade28d5758` | Size 48 · 32 × Tone Accent · Warning (4) | `Icon#737:0` (swap) |
| **Auth Card** (new) | `737:10425` | `41ff8efe054135f76107fdd8514fc4bd53d7c253` | Direction (2) | `Content area#737:7` (SLOT), `Title#737:8`, `Title AR#737:11`, `Subtitle#737:14`, `Subtitle AR#737:17`, `Show heading#737:20`, `Show subtitle#737:23` |
| **Group Card** (new) | `737:10426` | `4ac2b75b3e214a836f5a4b4ea54ebda8f47771c7` | — (symmetric) | `Content area#737:26` (SLOT) |
| **Divider** (new) | `737:10401` | `8dca91ec5262e30ac087667f688ea3b20dc61648` | — | — |
| **Digest Card** (new) | `737:10504` | `3c25eb02325dccd3183965d5315f7db1a11a30a9` | Direction (2) | `Summary#737:27`, `Summary AR#737:30`, `Byline#737:33`, `Byline AR#737:36`, `Show row 2#737:39` (true), `Show row 3#737:42` (false), `Show byline#737:45`, `Show action#737:48`. Exposed: `Row 1`–`Row 3` (Task Card Compact), `Action` (Capsule Button) |
| **Approval Card Compact** (changed) | `91:1356` | `f23043d900b2cbaf0771f5049d3dd110057a0260` | Layout Inline · Stacked × Direction (4); Stacked is 358 wide | existing `Title#91:18`, `Context#91:21`, `Title AR#280:252`, `Context AR#296:13`. Exposed in Stacked: `Risk tile` (Icon Tile), `Deny`, `Approve` (Button SM) |
| **Task Card** (changed) | `10:186` | `a11d2267d9623fd7257099d0500c51ffa9280f93` | unchanged (20) | new `Show tags#737:59` (true = old look) |

Content area: Auth Card (440 wide, padding 28) slot at 28, under the heading, 384 wide, min height 240, grows · Group Card (560 × 102 default) slot 16,1, width − 32, min height 96, grows.

Replaces: Icon Tile → Web `20:3848`, `12:5613` · Auth Card → Web `20:542` · Group Card + Divider → Desktop `113:775`, `235:18516` · Digest Card → Web `12:1434` · Approval Card Compact Stacked → Web `12:5631`.

## Page 28 Work — new section `738:10709` "Work · Table & diff parts"

| Part | Node | Key | Variants | Properties |
|---|---|---|---|---|
| **Table Cell** (new) | `738:10742` | `1b7231db67487268c4091e7e103544e3aba23f28` | Content Primary · Secondary · Mono · Slot × Align Start · End × Direction (16) | `Text#738:17`, `Text AR#738:34`, `Content area#738:4` (SLOT, Content=Slot only) |
| **Table Row Generic** (new) | `738:11079` | `ceeeb12ea84f72e30e9d9e5e824d8775bd740d98` | Columns 2–8 × State Default · Selected × Direction (28) | `Show separator#738:51` (true). Exposed: `Cell 1`–`Cell 8` (Table Cell) |
| **Diff Container** (new) | `738:11084` | `9eb63496439b61bb5e9708d8310276229d687303` | Kind Files · Lines (always LTR) | `Content area#738:82` (SLOT) |
| **Column Rail** (changed) | `403:4865` | `26242729d32cf6dfebd765d68f8681f282f65b45` | unchanged (4) | new `Show status dot#738:83` (false = old look); layer `Status dot` fill is rebindable to `status/*` |

Content area: Diff Container (538 wide) Files slot 5,5 528 wide · Lines slot 1,5 536 wide; both grow. Column Rail: rotated name checked by screenshot, starts at the top and reads downward in English and Arabic.

Replaces: Table Row Generic + Table Cell → Desktop `106:10065` · Diff Container → Web `15:2039`, `15:2091`, Desktop `100:93227`, `100:93270`.

## Page 26 Parts — inside section `463:6209` (resized to 2360 × 6028)

| Part | Node | Key | Variants | Properties |
|---|---|---|---|---|
| **Colour Row** (new) | `741:587` | `c05be04196e131c84c95a7348d5fef25116bfa38` | Direction (2) | `Label#741:0`, `Label AR#741:3`, `Value#741:6`. Layer `Swatch`: fill is user data, override it |
| **Colour Picker** (new) | `741:618` | `3dc82ac55bfb1fac0df6b3e03a4adcd801a042c8` | Direction (2) | `Contrast note#741:9`, `Contrast note AR#741:12`, `Show contrast note#741:15`. Exposed: `Hex field` (Text Field). User data to override: first fill of `Saturation and brightness`, fills of `Picked` and `Hue picked` |
| **Inline Field** (new) | `741:627` | `089e2085909713de66ec47a372ac600e3c7b7be8` | State Default · Focus × Direction (4) | `Value#741:18`, `Value AR#741:23` |
| **Filter Row** (new) | `741:644` | `bee62804da32b26c00fb535f330a36dfe97264f5` | State Default · Selected × Direction (4) | `Label#741:28`, `Label AR#741:33`, `Show count#741:38`. Exposed: `Count` (Count Badge) |

Replaces: Colour Picker → Desktop `319:66191` · Colour Row → `259:45547` · Inline Field → `165:1334` · Filter Row → `165:1215`.
Intentional raw colour: the white and black fades and the hue spectrum of the Colour Picker (fixed by nature; stated in its description). Everything else is bound.

## Other pages

| Part | Page | Node | Key | Variants | Properties |
|---|---|---|---|---|---|
| **Section Header** (changed) | 32 Flows | `70:1328` | `a1c801be9e48252d4775c4e032a2a3d7bdb05379` | Style Overline · Title × Direction (4) | existing `Label#70:41`, `Label AR#280:836`, `Action#70:44`, `Action AR#280:833`, `Show action#70:47`; new `Caption#741:53`, `Caption AR#741:58`, `Show count#741:63` (true), `Show caption#741:68` (false), `Show button#741:73` (true). Exposed in Title: `Count` (Count Badge), `Button` (Capsule Button Plain) |
| **Command Palette** (changed: now a set) | 24 App Shell | `742:29346` | `3b52f676af7aee05fa8ce63d259c252098a770c9` (old component `83:1438`, key `08b59cd5f4aa6b8f82ed069c48882ab446c60096`, is the variant State=Results, Direction=LTR) | State Results · Empty · No results × Direction (6) | `Query#742:0`, `Query AR#742:7`, `Placeholder#742:14`, `Placeholder AR#742:21`, `Group 1#742:28`, `Group 1 AR#742:35`, `Group 2#742:42`, `Group 2 AR#742:49`, `Group 3#742:56`, `Group 3 AR#742:63`, `No results title#742:70`, `No results title AR#742:77`, `No results description#742:84`, `No results description AR#742:91`, `Show preview#742:98` (true), `Show result 6#742:105`, `7#742:112`, `8#742:119`, `9#742:126` (false), `Show hints#742:133` (false). Exposed: `Result 1`–`Result 9` (Command Result), `Preview`, `Keyboard Hint Row` |
| **Wizard Steps Rail** (new) | 19 Navigation, section `743:20271` | `743:20364` | `1801d4901793ff41c16fff1fde4704fc9f337e5f` | Direction (2), 260 × 820 | `Title#743:63`, `Title AR#743:66`, `Subtitle#743:69`, `Subtitle AR#743:72`, `Show subtitle#743:75`, `Show step 4#743:78`, `5#743:81`, `6#743:84`, `7#743:87`. Exposed: `Step 1`–`Step 7` (Step Item) |
| **Day Popover** (new) | 31 Analytics, section `743:11818` | `743:11845` | `baff0a4d00241685b8a5a2ea4655cb0273da099e` | Direction (2), 300 wide | `Date#743:0`, `Date AR#743:3`, `Summary#743:6`, `Summary AR#743:9`, `Entry 1 title#743:12`, `AR#743:15`, `Entry 1 meta#743:18`, `AR#743:21`, `Entry 2 title#743:24`, `AR#743:27`, `Entry 2 meta#743:30`, `AR#743:33`, `Entry 3 title#743:36`, `AR#743:39`, `Entry 3 meta#743:42`, `AR#743:45`, `More#743:48`, `More AR#743:51`, `Show entry 2#743:54`, `Show entry 3#743:57`, `Show more#743:60` |
| **Budget Meter** (changed) | 25 Product Patterns | `116:225` | `c0c385f0891ba3d467b95657f57ffc0697c4ad93` | Layout Stacked · Compact × Direction (4); Compact is 396 wide | existing `Context#116:247`, `Consumed and limit#116:250`, `Remaining label#116:253`, `Remaining#116:256`, `Policy#116:259`, `Context AR#116:262`, `Remaining label AR#116:265`, `Policy AR#280:1027`. Exposed in Compact: `Budget progress` (Progress) |
| **Cover** (new) | 0 Cover (x 2120) | `744:207` | `21eaaa0b4a3b2f4e71a61747d1082b857343e71d` | Direction (2), 1920 × 1080 | `Title#744:0`, `Title AR#744:3`, `Subtitle#744:6`, `Subtitle AR#744:9`, `Meta 1 label#744:12`, `AR#744:15`, `Meta 1 value#744:18`, `AR#744:21`, `Meta 2 label#744:24`, `AR#744:27`, `Meta 2 value#744:30`, `AR#744:33`, `Meta 3 label#744:36`, `AR#744:39`, `Meta 3 value#744:42`, `AR#744:45`, `Meta 4 label#744:48`, `AR#744:51`, `Meta 4 value#744:54`, `AR#744:57`, `Show subtitle#744:60`, `Show meta 3#744:63`, `Show meta 4#744:66`. Exposed: `Logo` (Logo/Lockup; set Theme=Dark on a dark cover) |

New text styles: `Cover/Title` (144 SemiBold, key `e1a3609dfd9d150adedf9186c7328f25b52ad70e`), `Cover/Subtitle` (28 Regular, `4b1dfbd347eba1cd4994f9e84349bf89d1193125`), `Cover/Meta` (20 Medium, `182dec3c70beb024981efc355aba1f1f1f36bf17`); font family bound to `font/sans`.

Replaces: Section Header Title → Web `12:1302` · Command Palette → Desktop `119:41328` (Empty state with `Show hints` on) · Wizard Steps Rail → Desktop `73:161` · Day Popover → Desktop `341:25702` · Budget Meter Compact → Desktop `110:8213` · Cover → Web `2:2` and every other file's cover.

## Already in the library — not built
- **Settings Modal** (`338:42660`, key `e304fbc4a457d979ea5cd4b938d20eff1308adaa`, page 26) covers Desktop `210:16754` (1040 × 780, section list, close, content swap `Section content#338:6`). It has no scrim layer; put it over a rectangle filled with `overlay/scrim`, or ask for a `Show scrim` layer to be added.
- **Locale Row** (`477:33200`, page 30) covers the language row `163:282` (native name, name, Built-in/Added tag, more menu). It has no inline "Edit text / Export" buttons; those sit in its More menu.
- **Sheet** (`337:42470`) remains for the 520 dialog with a swapped content component; Modal Shell 520 is the slot version.

## Charts (item 17) — not built, what is missing
`Chart Frame` (`136:728`) covers the card of Desktop `340:25441` and `340:25533`: `Title#136:0`, `Value Ready#136:29`, legend, tooltip, plot swap `Plot#136:87`. The plot itself cannot show the real data:
1. `.Chart/Plot` (`135:1106`) is one fixed fixture: 7 daily bars / 7 points, y ticks 0 · 2.5 · 5, x labels Oct 1 · Oct 4 · Oct 7. Desktop needs 12 weekly bars with ticks 0 · 20 · 40 and a cumulative line with ticks 0 · 150 · 300 and month labels.
2. The three y-tick labels and the three x labels are plain text, not text properties, and the plot instance is not built from exposed parts, so a consumer cannot change them without overriding text inside a nested instance.
3. There is no way to set values: bar heights and the line path are drawn geometry. Needed: either new `.Chart/Plot` data variants for these two datasets (for example Kind=BarSingle, Data=Runs per week and Kind=LineSingle, Data=Runs so far), or a plot built from a `Chart Bar` part (height by variant or by resize) plus text properties `Y tick 1–3` and `X label 1–n`.

## Decisions
- Native slots for all shells (see top).
- Modal Shell is a full-screen component (scrim + centred surface); the scrim is bound to `overlay/scrim` (it existed when I started).
- Unified surfaces: modal radius 22, `material/group`, Shadow/LG (as Dialog, Sheet, Settings Modal); side sheet radius 20, `bg/surface`; docked side panel radius 18, `material/group`. Examples varied between 18/20/22 and `bg/surface`/`material/group`.
- Pages 24 (Command Palette) and 32 (Section Header) were outside my page list but hold the existing sets the task named; I changed only those two sets there. On page 24 the Light section grew (4190 × 3428) and the Dark section moved to x 4390.
- Stacked Approval Card Compact uses the legacy `Button` SM, because Capsule Button has no SM size.

## Verified
Screenshot of every new or changed set; Dark mode by temporary instances in a Dark frame on every touched page (all removed; no temporary node left). Structural check on all new sections and changed sets: no raw fill or stroke, no unstyled text, no raw effect, no overlap, nothing outside its section — except the six Colour Picker gradients listed above.
Not verified: behaviour after publishing in the consumer files (nothing was published), and slot use from the Desktop/Web files.
